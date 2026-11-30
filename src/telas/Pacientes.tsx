import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Campo, Documento, Formulario, Modal, Titulo, Vazio, valor } from '../componentes/Interface'
import Evolucoes from '../componentes/Evolucoes'
import Fotos from '../componentes/Fotos'
import Termos from '../componentes/Termos'
import { Rosto, TotaisMapa } from '../componentes/MapaFacial'
import { anonimizar, chamar, cpfsPacientes, erroTexto, gravar, linhas, listarFotos, opcional, prontuarios, salvarProntuario, substituir } from '../lib/api'
import { alertas, anamneseDe, perguntas, pontosLegados } from '../lib/clinico'
import { useClinica } from '../lib/contexto'
import { dataCurta, hojeISO, local } from '../lib/datas'
import { baixar, busca, digitos, idade, telefone } from '../lib/util'
import type { Complemento, Evolucao, Foto, Marcacao, Paciente, Prontuario, ResumoAnamnese, Retorno, Termo } from '../tipos'

export default function Pacientes() {
  const { dados, destino, navegar, online, hora, atualizar } = useClinica()
  const [texto, setTexto] = useState('')
  const [filtro, setFiltro] = useState('')
  const [ordem, setOrdem] = useState('nome')
  const [novo, setNovo] = useState(false)
  const [cpfs, setCpfs] = useState<Record<string, string | null>>({})
  const [retornos, setRetornos] = useState<Retorno[]>([])
  const [visitas, setVisitas] = useState<Record<string, string>>({})
  const [erro, setErro] = useState('')
  useEffect(() => {
    if (!online || destino.paciente) return
    let viva = true
    Promise.all([
      cpfsPacientes(), opcional(linhas<Retorno>('clinica_retornos')),
      linhas<Marcacao>('clinica_marcacoes', { campos: 'paciente_id,inicio', por: ['status', 'atendido'], ordem: 'inicio' })
    ]).then(([p,r,v]) => {
      if (!viva) return
      setCpfs(Object.fromEntries(p.map(f => [f.paciente_id, f.cpf])))
      setRetornos(r || [])
      setVisitas(Object.fromEntries(v.map(m => [m.paciente_id, m.inicio])))
    }).catch(e => { if (viva) setErro(erroTexto(e)) })
    return () => { viva = false }
  }, [online, destino.paciente, dados.pacientes])
  const selecionado = dados.pacientes.find(p => p.id === destino.paciente)
  if (destino.paciente) return selecionado ? <Ficha key={selecionado.id} paciente={selecionado}/> :
    <div className="pilha"><button onClick={() => navegar({ tela: 'Pacientes' })}>Voltar aos pacientes</button><Vazio>Carregando paciente ou cadastro indisponível.</Vazio></div>
  const lista = dados.pacientes.filter(p => {
    const q = busca(texto), d = digitos(texto)
    const pesquisa = !q || busca(p.nome).includes(q) || (!!d && [p.telefone, online ? cpfs[p.id] : ''].some(v => digitos(v || '').includes(d)))
    return pesquisa && (filtro === 'tratamento' ? p.em_tratamento :
      filtro === 'retorno' ? retornos.some(r => r.paciente_id === p.id && ['pendente','contatado'].includes(r.status)) :
      filtro === 'aniversario' ? p.nascimento?.slice(5,7) === hojeISO().slice(5,7) : true)
  }).sort((a,b) => ordem === 'visita' ? (visitas[b.id] || '').localeCompare(visitas[a.id] || '') || a.nome.localeCompare(b.nome) : a.nome.localeCompare(b.nome))
  return <>
    <Titulo titulo="Pacientes" texto={`${lista.length} cadastro(s)`}><button className="primario" disabled={!online} onClick={() => setNovo(true)}><Plus size={18}/> Novo paciente</button></Titulo>
    {!online && <p className="aviso mb-3">Sem conexão — dados de {hora ? local(hora).hora : 'horário indisponível'}. Cadastro básico disponível.</p>}
    {erro && <p className="aviso mb-3">{erro}</p>}
    <div className="grade mb-3">
      <Campo nome="Buscar paciente"><input type="search" placeholder={online ? 'Nome, telefone ou CPF' : 'Nome ou telefone'} value={texto} onChange={e => setTexto(e.target.value)}/></Campo>
      <Campo nome="Filtrar"><select value={filtro} onChange={e => setFiltro(e.target.value)}><option value="">Todos os pacientes</option><option value="tratamento" disabled={!online}>Em tratamento</option><option value="retorno" disabled={!online}>Com retorno pendente</option><option value="aniversario">Aniversariantes do mês</option></select></Campo>
      <Campo nome="Ordenar"><select value={ordem} onChange={e => setOrdem(e.target.value)}><option value="nome">Nome</option><option value="visita" disabled={!online}>Última visita</option></select></Campo>
    </div>
    <div className="pilha">{lista.map(p => <div className="linha entre" key={p.id}>
      <button className="linha entre text-left flex-1" onClick={() => navegar({ tela: 'Pacientes', paciente: p.id })}>
        <span>{p.nome} {p.em_tratamento && <span className="selo confirmado">Em tratamento</span>}</span>
        <span className="ajuda">{p.telefone || 'Sem telefone'}{online && visitas[p.id] && ' · ' + dataCurta(local(visitas[p.id]).data)}</span>
      </button>
      {online && <button type="button" onClick={() => navegar({ tela: 'Pacientes', paciente: p.id, aba: 'Mapa facial' })}>Mapa facial</button>}
    </div>)}{!lista.length && <Vazio>Nenhum paciente encontrado.</Vazio>}</div>
    {novo && <Modal titulo="Novo paciente" fechar={() => setNovo(false)}><DadosPaciente ficha={{}} salvar={async (basico, clinico) => {
      const id = crypto.randomUUID()
      if (dados.migracao) await chamar('harmonize_salvar_paciente', { p_paciente: { id, ...basico }, p_dados: clinico, p_novo: true })
      else { await substituir('clinica_pacientes', { id, ...basico }); await salvarProntuario(id, clinico) }
      setNovo(false); await atualizar(); navegar({ tela: "Pacientes", paciente: id })
    }}/></Modal>}
  </>
}

const abas = ['Dados', 'Mapa facial', 'Evolução', 'Anamnese', 'Termos', 'Fotos']
function Ficha({ paciente }: { paciente: Paciente }) {
  const { destino, dados, navegar, avisar, online, atualizar } = useClinica()
  const [aba, setAba] = useState(destino.aba || 'Dados')
  const [ficha, setFicha] = useState<Prontuario>({})
  const [termosTabela, setTermos] = useState<Termo[] | null>(null)
  const [evolucoesTabela, setEvolucoes] = useState<Evolucao[] | null>(null)
  const [fotos, setFotos] = useState<Foto[]>([])
  const [catalogo, setCatalogo] = useState<Complemento[]>([])
  const [legado, setLegado] = useState<unknown>()
  const [erro, setErro] = useState('')
  const [pronto, setPronto] = useState(false)
  const [imprimir, setImprimir] = useState(false)
  const marcacao = dados.marcacoes.find(m => m.id === destino.marcacao)
  const carregar = useCallback(async (viva: () => boolean = () => true) => {
    if (!navigator.onLine) return
    try {
      const por: [string, string] = ['paciente_id', paciente.id]
      const [f, t, ev, fo, c, mapa] = await Promise.all([
        prontuarios(paciente.id), opcional(linhas<Termo>('clinica_termos', { por, ordem: 'criado_em', desc: true })),
        opcional(linhas<Evolucao>('clinica_evolucoes', { por, ordem: 'data', desc: true })),
        listarFotos(paciente.id), opcional(linhas<Complemento>('clinica_catalogo')),
        opcional(linhas<{ pontos: unknown }>('clinica_mapas_faciais', { por, campos: 'pontos' }))
      ])
      if (!viva()) return
      setFicha(f[0]?.dados || {}); setTermos(t); setEvolucoes(ev); setFotos(fo); setCatalogo(c || []); setLegado(mapa?.[0]?.pontos); setPronto(true); setErro('')
    } catch (e) { if (viva()) setErro(erroTexto(e)) }
  }, [online, paciente.id])
  useEffect(() => { let viva = true; void carregar(() => viva); return () => { viva = false } }, [carregar])
  const termos = [...(termosTabela || []), ...(ficha.termos_compat || [])].sort((a,b) => b.criado_em.localeCompare(a.criado_em))
  const evolucoes = [...(evolucoesTabela || []), ...(ficha.evolucoes_compat || [])].sort((a,b) => b.data.localeCompare(a.data))
  const riscos = online ? alertas(ficha) : []
  const anamnese = anamneseDe(ficha)
  const pontosDoLegado = pontosLegados(legado)
  async function exportar() {
    try {
      if (!navigator.onLine) throw new Error('Conecte-se para exportar os dados.')
      const registros = await Promise.all(['clinica_marcacoes','clinica_financeiro','clinica_retornos','clinica_pacotes','clinica_mapas_faciais'].map(async tabela =>
        [tabela, await opcional(linhas(tabela, { por: ['paciente_id', paciente.id] }))] as const))
      baixar('dados-paciente.json', JSON.stringify({ paciente, ficha, termos, evolucoes, fotos: fotos.map(({url, ...resto}) => resto), ...Object.fromEntries(registros) }, null, 2), 'application/json')
    } catch (e) { avisar(erroTexto(e)) }
  }
  return <>
    <button className="mb-3" onClick={() => navegar({ tela: 'Pacientes' })}>Voltar aos pacientes</button>
    <Titulo titulo={paciente.nome} texto={[paciente.telefone, paciente.nascimento ? `${idade(paciente.nascimento)} anos` : ''].filter(Boolean).join(' · ')}>
      {online && pronto && <div className="linha"><button className={aba === 'Mapa facial' ? 'primario' : ''} onClick={() => setAba('Mapa facial')}>Mapa facial</button><button onClick={() => setImprimir(true)}>Imprimir prontuário</button><button onClick={() => void exportar()}>Exportar dados</button></div>}
    </Titulo>
    {erro && <div className="aviso linha entre">{erro}<button onClick={() => void carregar()}>Tentar novamente</button></div>}
    {!online && <p className="aviso">Conecte-se para abrir e editar o prontuário.</p>}
    {online && !pronto && !erro && <Vazio>Carregando prontuário…</Vazio>}
    {pronto && <>
      {!!riscos.length && <div className="aviso mb-3"><strong>Alertas clínicos</strong><ul className="list-disc pl-5">{riscos.map(r => <li key={r}>{r}</li>)}</ul></div>}
      <nav aria-label="Abas da ficha" className="abas mb-2">{abas.map(a => <button key={a} className={aba === a ? 'ativa' : ''} aria-pressed={aba === a} onClick={() => setAba(a)}>{a}</button>)}</nav>
      <div className="cartao">
        {aba === 'Dados' && <DadosPaciente key={paciente.id + 'dados'} paciente={paciente} ficha={ficha} salvar={async (p, f) => {
          if (dados.migracao) await chamar('harmonize_salvar_paciente', { p_paciente: { id: paciente.id, ...p }, p_dados: f, p_novo: false })
          else { await gravar('clinica_pacientes', p, paciente.id); await salvarProntuario(paciente.id, f) }
          setFicha(f); await atualizar(); avisar('Cadastro salvo.')
        }}/>}
        {aba === 'Anamnese' && <Anamnese ficha={ficha} salvar={async a => {
          const anterior = ficha.anamnese || (ficha.anamnesis ? anamnese : undefined)
          const f = { ...ficha, anamnese: a, historico: anterior ? [anterior, ...(ficha.historico || [])] : ficha.historico }
          await salvarProntuario(paciente.id, f); setFicha(f); avisar('Anamnese atualizada.')
        }}/>}
        {aba === 'Termos' && <Termos paciente={paciente} ficha={ficha} itens={termos} migrado={termosTabela !== null} catalogo={catalogo} recarregar={carregar}/>}
        {(aba === 'Evolução' || aba === 'Mapa facial') && <Evolucoes key={aba} paciente={paciente} marcacao={marcacao?.status === 'atendido' ? marcacao : undefined} itens={evolucoes} migrado={evolucoesTabela !== null && dados.migracao} fotos={fotos} mapa={aba === 'Mapa facial'} recarregar={carregar}/>}
        {aba === 'Mapa facial' && pontosDoLegado.length > 0 && <details className="mt-4"><summary>Mapa anterior · Harmonize 003</summary>
          <div className="pilha mt-2"><Rosto pontos={pontosDoLegado}/><TotaisMapa pontos={pontosDoLegado}/>
            {pontosDoLegado.map((p,i) => <p key={i}>{i + 1} · {[p.regiao,p.uso.produto,p.uso.lote,p.tecnica,p.plano].filter(Boolean).join(' · ')}</p>)}
          </div>
        </details>}
        {aba === 'Fotos' && <Fotos paciente={paciente} marcacao={marcacao} fotos={fotos} termos={termos} recarregar={carregar} colher={() => setAba('Termos')}/>}
      </div>
      {aba === 'Dados' && <details className="cartao mt-3"><summary>Privacidade e anonimização</summary>
        <p className="ajuda my-2">A anonimização remove identificação, prontuário, fotos e assinaturas. Horários e registros financeiros ficam desvinculados dos dados pessoais.</p>
        <button className="perigo" disabled={!online} onClick={async () => {
          if (!confirm('Anonimizar os dados de ' + paciente.nome + '? Esta ação é definitiva.')) return
          if (prompt('Digite ANONIMIZAR para confirmar.') !== 'ANONIMIZAR') return
          try { await anonimizar(paciente.id); await atualizar(); navegar({ tela: 'Pacientes' }); avisar('Paciente anonimizado.') }
          catch (e) { avisar(erroTexto(e)) }
        }}>Anonimizar paciente</button>
      </details>}
    </>}
    {imprimir && <Modal titulo="Versão para imprimir" fechar={() => setImprimir(false)}>
      <Documento>
        <h1>{paciente.nome}</h1><p>{dados.configuracao.nome} · {dados.configuracao.registro}</p>
        <p>CPF {ficha.cpf || '—'} · {paciente.telefone || '—'} · {paciente.nascimento ? dataCurta(paciente.nascimento) : '—'}</p>
        <p>{ficha.email} · {ficha.address}</p><p>{ficha.generalNotes || paciente.observacoes}</p>
        <h2>Anamnese</h2><p>{anamnese.queixa} · {anamnese.expectativas}</p>
        {perguntas.map(([k,n]) => anamnese.respostas[k] && <p key={k}>{n} · {anamnese.respostas[k].sim ? 'Sim' : 'Não'} {anamnese.respostas[k].detalhe}</p>)}
        <h2>Atendimentos</h2>{evolucoes?.map(ev => <div key={ev.id}>
          <strong>{dataCurta(ev.data)} · {ev.servicos.map(id => dados.servicos.find(s => s.id === id)?.nome || id).join(', ')}</strong>
          <p>{[ev.regiao,ev.tecnica,ev.anestesia,ev.intercorrencias,ev.orientacoes,ev.notas].filter(Boolean).join(' · ')}</p>
          {[...ev.usos, ...ev.pontos.map(p => p.uso)].map((u,i) => <p key={i}>{u.produto} · {u.lote} · {dataCurta(u.validade)} · {u.consumo} {u.unidade}</p>)}
        </div>)}
        <h2>Termos assinados</h2>{termos?.map(t => <p key={t.id}>{dataCurta(local(t.criado_em).data)} · {dados.servicos.find(s => s.id === t.servico_id)?.nome || t.tipo}</p>)}
      </Documento>
    </Modal>}
  </>
}

function DadosPaciente({ paciente, ficha, salvar }: { paciente?: Paciente; ficha: Prontuario; salvar: (p: Omit<Paciente, 'id'>, f: Prontuario) => Promise<void> }) {
  const [tel, setTel] = useState(paciente?.telefone || '')
  return <Formulario salvar={async f => {
    const nome = valor(f, 'nome')
    if (!nome) throw new Error('Informe o nome do paciente.')
    if (tel && digitos(tel).length < 10) throw new Error('Informe o telefone com DDD.')
    const consentimento = f.has('consentimento')
    const observacoes = valor(f, 'observacoes')
    await salvar({ nome, telefone: tel || null, nascimento: valor(f, 'nascimento') || null, em_tratamento: f.has('tratamento'), observacoes }, {
      ...ficha, cpf: valor(f, 'cpf'), email: valor(f, 'email'), gender: valor(f, 'sexo'), address: valor(f, 'endereco'),
      origem: valor(f, 'origem'), generalNotes: observacoes, consentSigned: consentimento,
      consentimento_em: consentimento ? ficha.consentimento_em || new Date().toISOString() : undefined
    })
  }}>
    <div className="grade">
      <Campo nome="Nome"><input name="nome" required defaultValue={paciente?.nome}/></Campo>
      <Campo nome="CPF"><input name="cpf" inputMode="numeric" defaultValue={ficha.cpf}/></Campo>
      <Campo nome="WhatsApp"><input type="tel" value={tel} onChange={e => setTel(telefone(e.target.value))}/></Campo>
      <Campo nome="E-mail"><input name="email" type="email" defaultValue={ficha.email}/></Campo>
      <Campo nome="Nascimento"><input name="nascimento" type="date" max={hojeISO()} defaultValue={paciente?.nascimento || ''}/></Campo>
      <Campo nome="Sexo"><select name="sexo" defaultValue={ficha.gender || ''}><option value="">Não informado</option>{['Feminino','Masculino','Outro'].map(g => <option key={g}>{g}</option>)}</select></Campo>
      <Campo nome="Endereço"><input name="endereco" defaultValue={ficha.address}/></Campo>
      <Campo nome="Como conheceu a clínica"><input name="origem" defaultValue={ficha.origem}/></Campo>
    </div>
    <Campo nome="Observações clínicas"><textarea name="observacoes" defaultValue={ficha.generalNotes || paciente?.observacoes}/></Campo>
    <label className="linha"><input name="tratamento" type="checkbox" defaultChecked={paciente?.em_tratamento}/> Em tratamento</label>
    <label className="linha"><input name="consentimento" type="checkbox" required={!paciente} defaultChecked={ficha.consentSigned}/> Consentimento para tratamento de dados registrado</label>
    {ficha.consentimento_em && <p className="ajuda">Consentimento registrado em {dataCurta(local(ficha.consentimento_em).data)}</p>}
  </Formulario>
}

function Anamnese({ ficha, salvar }: { ficha: Prontuario; salvar: (dados: ResumoAnamnese) => Promise<void> }) {
  const anterior = anamneseDe(ficha)
  const [respostas, setRespostas] = useState(anterior.respostas)
  const [editar, setEditar] = useState(!ficha.anamnese && !ficha.anamnesis)
  return <div className="pilha">
    <div className="linha entre"><h2>Anamnese {anterior.data ? '· ' + dataCurta(anterior.data) : ''}</h2>{!editar && <button onClick={() => { setRespostas(anterior.respostas); setEditar(true) }}>Revisar / atualizar</button>}</div>
    {!editar && <div className="pilha">
      {perguntas.filter(([k]) => anterior.respostas[k]?.sim).map(([k,n]) => <p key={k}><strong>{n}</strong> · {anterior.respostas[k].detalhe || 'Sim'}</p>)}
      <p>{[anterior.fitzpatrick && 'Fototipo ' + anterior.fitzpatrick, anterior.sol, anterior.queixa, anterior.expectativas, anterior.evitar].filter(Boolean).join(' · ')}</p>
    </div>}
    {editar && <Formulario salvar={async f => {
      await salvar({ data: valor(f, 'data'), respostas, fitzpatrick: valor(f, 'fototipo'), sol: valor(f, 'sol'), queixa: valor(f, 'queixa'), expectativas: valor(f, 'expectativas'), evitar: valor(f, 'evitar') })
      setEditar(false)
    }}>
      <Campo nome="Data da revisão"><input name="data" type="date" required defaultValue={hojeISO()} max={hojeISO()}/></Campo>
      {perguntas.map(([k,n]) => <div className="cartao pilha" key={k}>
        <Campo nome={n}><select value={respostas[k]?.sim ? 'sim' : respostas[k] ? 'nao' : ''} required onChange={e => {
          const sim = e.target.value === 'sim'
          setRespostas({ ...respostas, [k]: { sim, detalhe: sim ? respostas[k]?.detalhe || '' : '' } })
        }}><option value="" disabled>Responder</option><option value="nao">Não</option><option value="sim">Sim</option></select></Campo>
        {respostas[k]?.sim && <Campo nome="Detalhes"><input value={respostas[k].detalhe} onChange={e => setRespostas({ ...respostas, [k]: { sim: true, detalhe: e.target.value } })}/></Campo>}
      </div>)}
      <div className="grade">
        <Campo nome="Fototipo Fitzpatrick"><select name="fototipo" defaultValue={anterior.fitzpatrick}><option value="">Não informado</option>{['I','II','III','IV','V','VI'].map(f => <option key={f}>{f}</option>)}</select></Campo>
        <Campo nome="Exposição solar"><input name="sol" defaultValue={anterior.sol}/></Campo>
        <Campo nome="Queixa principal"><textarea name="queixa" defaultValue={anterior.queixa}/></Campo>
        <Campo nome="Expectativas"><textarea name="expectativas" defaultValue={anterior.expectativas}/></Campo>
        <Campo nome="O que não deseja"><textarea name="evitar" defaultValue={anterior.evitar}/></Campo>
      </div>
    </Formulario>}
    {!!ficha.historico?.length && <div className="pilha"><h3>Versões anteriores</h3>
      {ficha.historico.map((a,i) => <details key={i}><summary>{a.data ? dataCurta(a.data) : 'Registro anterior'}</summary>
        {perguntas.map(([k,n]) => a.respostas[k] && <p key={k}>{n} · {a.respostas[k].sim ? 'Sim' : 'Não'} {a.respostas[k].detalhe}</p>)}
        <p>{[a.fitzpatrick,a.sol,a.queixa,a.expectativas,a.evitar].filter(Boolean).join(' · ')}</p>
      </details>)}</div>}
  </div>
}
