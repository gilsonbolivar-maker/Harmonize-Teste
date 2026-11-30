import { useEffect, useState } from 'react'
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, LockKeyhole, MessageCircle, Plus, StickyNote } from 'lucide-react'
import { Campo, Formulario, Modal, Titulo, Vazio, valor } from '../componentes/Interface'
import { alertasAgenda, AVISO_MIGRACAO, erroTexto, linhas, opcional } from '../lib/api'
import WhatsApp from '../componentes/WhatsApp'
import SolicitacoesPendentes from '../componentes/SolicitacoesPendentes'
import { conflito, horariosLivres, proximosLivres } from '../lib/agenda'
import { alertas, complemento } from '../lib/clinico'
import { STATUS } from '../lib/config'
import { useClinica } from '../lib/contexto'
import { dataCurta, gradeDoMes, hhmm, hojeISO, instante, local, minutos, nomeMes, partesDaData, somaDias } from '../lib/datas'
import { alertaLote, saldos } from '../lib/operacao'
import { busca, digitos, mensagem, telefone } from '../lib/util'
import type { Area, Bloqueio, Complemento, Estoque, Financeiro, Marcacao, Paciente, Retorno, Status } from '../tipos'

type Editor = { marcacao?: Marcacao; original?: Marcacao; retorno?: Retorno; data: string }
const ativas = (m: Marcacao) => m.status !== 'cancelado'
const fimDia = (dia: string) => instante(somaDias(dia, 1), '00:00')
const diaLabel = (dia: string) => dia === hojeISO() ? 'Hoje' : dia === somaDias(hojeISO(), 1) ? 'Amanhã' :
  new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'America/Bahia' }).format(new Date(dia + 'T12:00:00-03:00')) + ', ' + dataCurta(dia).slice(0, 5)

export default function Agenda() {
  const { dados, dentista, online, destino, navegar, carregando, periodo, erroAgenda, atualizar } = useClinica()
  const [dia, setDia] = useState(destino.data || hojeISO())
  const [mes, setMes] = useState(dia.slice(0, 7) + '-01')
  const [umDia, setUmDia] = useState(false)
  const [expandido, setExpandido] = useState(false)
  const [filtro, setFiltro] = useState('')
  const [detalhe, setDetalhe] = useState<string>()
  const [editor, setEditor] = useState<Editor>()
  const [bloqueio, setBloqueio] = useState(false)
  const [retorno, setRetorno] = useState<Retorno>()
  const [clinica, setClinica] = useState<{ alertas: Record<string, string[]>; catalogo: Complemento[]; retornos: number; estoque: number; receber: number }>({ alertas: {}, catalogo: [], retornos: 0, estoque: 0, receber: 0 })
  const [erroClinico, setErroClinico] = useState('')
  useEffect(() => {
    if (!dentista || !online) return
    setErroClinico('')
    let vivo = true
    Promise.all([
      alertasAgenda(), opcional(linhas<Complemento>('clinica_catalogo')),
      opcional(linhas<Retorno>('clinica_retornos')), linhas<Estoque>('clinica_estoque'),
      linhas<Financeiro>('clinica_financeiro', { por: ['status', 'pendente'] })
    ]).then(([fichas, catalogo, retornos, estoque, financeiro]) => {
      if (vivo) setClinica({
        alertas: Object.fromEntries(fichas.map(ficha => [ficha.paciente_id, alertas(ficha)])),
        catalogo: catalogo || [],
        retornos: (retornos || []).filter(r => ['pendente', 'contatado'].includes(r.status) && r.data <= somaDias(hojeISO(), 15)).length,
        estoque: estoque.filter(e => alertaLote(e)).length + saldos(estoque).filter(g => g.saldo < g.item.minimo).length,
        receber: financeiro.filter(f => f.tipo === 'receita').length
      })
    }).catch(erro => { if (vivo) setErroClinico(erroTexto(erro)) })
    return () => { vivo = false }
  }, [dentista, online, dados.migracao, dados.marcacoes])
  useEffect(() => {
    if (!dentista || !online || !destino.retorno) return
    let vivo = true
    if (destino.retorno) linhas<Retorno>('clinica_retornos', { por: ['id', destino.retorno] }).then(([r]) => {
      if (vivo && r) { setRetorno(r); setEditor({ retorno: r, data: r.data < hojeISO() ? hojeISO() : r.data }) }
    }).catch(erro => { if (vivo) setErroClinico(erroTexto(erro)) })
    return () => { vivo = false }
  }, [dentista, online, destino.retorno])
  useEffect(() => { periodo(mes) }, [mes])
  const diasOcupados = new Set(dados.marcacoes.filter(ativas).map(m => local(m.inicio).data))
  const { ano, mes: indiceMes } = partesDaData(mes)
  const marcacoesDia = dados.marcacoes.filter(m => local(m.inicio).data === dia && ativas(m))
  const destaque = dados.marcacoes.find(m => m.id === detalhe)
  const diasVisiveis = umDia ? [dia] : Array.from({length: 8}, (_, i) => somaDias(dia, i))
  function escolher(data: string, unico: boolean) {
    setDia(data); setMes(data.slice(0, 7) + '-01'); setUmDia(unico); periodo(data)
  }
  function andarMes(delta: number) {
    setMes(new Date(Date.UTC(ano, indiceMes - 1 + delta, 1)).toISOString().slice(0, 10))
  }
  return <>
    <Titulo titulo="Agenda" texto={dataCurta(dia)}><div className="linha">
      <button className="primario" onClick={() => setEditor({ data: dia < hojeISO() ? hojeISO() : dia, retorno })}><Plus size={20}/> Marcar</button>
      <button onClick={() => setBloqueio(true)}><LockKeyhole size={17}/> Bloquear</button>
    </div></Titulo>
    {erroAgenda && <div className="aviso linha entre">{erroAgenda}<button onClick={() => void atualizar()}>Tentar novamente</button></div>}
    {erroClinico && <p className="aviso">{erroClinico}</p>}
    {!dados.migracao && !carregando && <p className="ajuda mb-3">Modo compatível. Recursos novos dependem da migração do banco.</p>}
    {dentista && <div className="indicadores">
      <button onClick={() => { escolher(hojeISO(), true); setFiltro('') }}><strong>{dados.marcacoes.filter(m => ativas(m) && local(m.inicio).data === hojeISO()).length}</strong><span>Hoje</span></button>
      <button onClick={() => { escolher(hojeISO(), true); setFiltro('marcado') }}><strong>{dados.marcacoes.filter(m => m.status === 'marcado' && local(m.inicio).data === hojeISO()).length}</strong><span>A confirmar hoje</span></button>
      <button onClick={() => navegar({ tela: 'Retornos' })}><strong>{clinica.retornos}</strong><span>Retornos a contatar</span></button>
      <button onClick={() => navegar({ tela: 'Estoque', aba: 'alertas' })}><strong>{clinica.estoque}</strong><span>Alertas de estoque</span></button>
      <button onClick={() => navegar({ tela: 'Financeiro', aba: 'pendentes' })}><strong>{clinica.receber}</strong><span>Contas a receber</span></button>
    </div>}
    <SolicitacoesPendentes aoMudar={() => void atualizar()} />
    <div className="agenda-layout">
      <aside className="calendario cartao">
        <button className="calendario-toggle" aria-expanded={expandido} onClick={() => setExpandido(!expandido)}><CalendarDays size={18}/> Calendário · {nomeMes(ano, indiceMes)}</button>
        <div className={`calendario-corpo ${expandido ? 'aberto' : ''}`}>
          <div className="linha entre"><button className="icone" aria-label="Mês anterior" onClick={() => andarMes(-1)}><ChevronLeft size={19}/></button>
            <strong>{nomeMes(ano, indiceMes)}</strong><button className="icone" aria-label="Próximo mês" onClick={() => andarMes(1)}><ChevronRight size={19}/></button></div>
          <div className="grade-calendario">
            {['D','S','T','Q','Q','S','S'].map((s, i) => <span key={i}>{s}</span>)}
            {gradeDoMes(ano, indiceMes).map((d, i) => d ? <button key={d} aria-label={dataCurta(d)} aria-pressed={d === dia}
              aria-current={d === hojeISO() ? 'date' : undefined}
              onClick={() => escolher(d, true)}>{Number(d.slice(-2))}{diasOcupados.has(d) && <span className="ponto-calendario" aria-label="Dia com marcações"/>}</button> : <span key={i}/>)}
          </div>
          <button className="w-full" onClick={() => escolher(hojeISO(), false)}>Hoje</button>
        </div>
      </aside>
      <section className="pilha min-w-0">
        <div className="cartao linha entre">
          <div><h2>{diaLabel(dia)}</h2><p className="ajuda">{marcacoesDia.length} marcações · {marcacoesDia.filter(m => m.status === 'confirmado').length} confirmadas · {marcacoesDia.filter(m => m.status === 'marcado').length} a confirmar</p></div>
          <select aria-label="Filtrar por status" className="filtro" value={filtro} onChange={e => setFiltro(e.target.value)}>
            <option value="">Todos os status</option>{Object.entries(STATUS).map(([v, rotulo]) => <option key={v} value={v}>{rotulo}</option>)}
          </select>
        </div>
        {carregando && <Vazio>Carregando agenda…</Vazio>}
        {!carregando && diasVisiveis.map((data, i) => {
          const itens = dados.marcacoes.filter(m => local(m.inicio).data === data && (!filtro || filtro === m.status))
          const bloqueios = dados.bloqueios.filter(b => Date.parse(b.inicio) < Date.parse(fimDia(data)) && Date.parse(b.fim) > Date.parse(instante(data, '00:00')))
          if (i && !itens.length && !bloqueios.length) return null
          return <section key={data} className="pilha">
            {i > 0 && <h2 className="mt-2 capitalize">{diaLabel(data)}</h2>}
            {!itens.length && !bloqueios.length && <Vazio>Nenhum horário para exibir neste dia.</Vazio>}
            {[...itens, ...bloqueios].sort((a,b) => Date.parse(a.inicio) - Date.parse(b.inicio)).map(item => {
              if (!('status' in item)) return <BloqueioCard key={item.id} item={item}/>
              const paciente = dados.pacientes.find(p => p.id === item.paciente_id)
              const servico = dados.servicos.find(s => s.id === item.servico_id)
              const avisos = dentista ? clinica.alertas[item.paciente_id] || [] : []
              const temRetorno = dados.vinculos.some(v => v.id === item.id && (v.original_id || v.retorno_id))
              return <button key={item.id} className="marcacao" onClick={() => setDetalhe(item.id)}>
                <div className="hora"><strong>{local(item.inicio).hora}</strong><small>{local(item.fim).hora}</small></div>
                <div className="resumo"><strong>{paciente?.nome || 'Paciente'}</strong><span>{servico?.nome || 'Procedimento'}</span>
                  <div className="linha">{servico && <span className={`selo ${servico.area === 'Estética' ? 'estetica' : 'odonto'}`}>{servico.area}</span>}{temRetorno && <span className="selo">Retorno</span>}</div>
                </div>
                <div className="marcacao-status"><span className={`selo ${item.status}`}>{STATUS[item.status]}</span>
                  <div className="linha">{item.observacao && <StickyNote size={16} aria-label="Com observação"/>}{avisos.length > 0 && <AlertTriangle size={18} aria-label="Alerta clínico"/>}</div>
                </div>
              </button>
            })}
          </section>
        })}
      </section>
    </div>
    {destaque && <Detalhes key={destaque.id} item={destaque} fechar={() => setDetalhe(undefined)} alertas={clinica.alertas[destaque.paciente_id] || []} catalogo={clinica.catalogo}
      editar={op => { setDetalhe(undefined); setEditor(op) }}/>}
    {editor && <EditarMarcacao editor={editor} fechar={() => { setEditor(undefined); setRetorno(undefined) }} concluir={data => { escolher(data, true); setEditor(undefined); setRetorno(undefined) }}/>}
    {bloqueio && <EditarBloqueio dia={dia} fechar={() => setBloqueio(false)}/>}
  </>
}

function BloqueioCard({ item }: { item: Bloqueio }) {
  const { agir, avisar } = useClinica()
  const inteiro = local(item.inicio).hora === '00:00' && local(item.fim).hora === '00:00'
  return <div className="cartao bloqueio linha entre"><div><strong>{inteiro ? 'Dia inteiro' : local(item.inicio).hora + '–' + local(item.fim).hora}</strong><p>{item.motivo || 'Horário bloqueado'}</p></div>
    <button onClick={async () => {
      if (!confirm('Remover este bloqueio?')) return
      try { await agir({ tipo: 'desbloquear', id: item.id }, 'Bloqueio removido.') } catch (erro) { avisar(erroTexto(erro)) }
    }}>Desbloquear</button></div>
}

function EditarBloqueio({ dia, fechar }: { dia: string; fechar: () => void }) {
  const [inteiro, setInteiro] = useState(false)
  const { dados, agir } = useClinica()
  return <Modal titulo="Bloquear horário" fechar={fechar}><Formulario salvar={async f => {
    const data = valor(f, 'data')
    const inicio = instante(data, inteiro ? '00:00' : valor(f, 'inicio'))
    const fim = inteiro ? fimDia(data) : instante(data, valor(f, 'fim'))
    if (Date.parse(fim) <= Date.parse(inicio)) throw new Error('O fim deve ser depois do início.')
    const problema = conflito(inicio, fim, dados)
    if (problema) throw new Error(problema)
    await agir({ tipo: 'bloqueio', dados: { id: crypto.randomUUID(), inicio, fim, motivo: valor(f, 'motivo') } }, 'Horário bloqueado.')
    fechar()
  }}>
    <Campo nome="Dia"><input name="data" type="date" defaultValue={dia} required/></Campo>
    <label className="linha"><input type="checkbox" checked={inteiro} onChange={e => setInteiro(e.target.checked)}/> Dia inteiro</label>
    {!inteiro && <div className="grade"><Campo nome="De"><input type="time" name="inicio" required defaultValue="12:00"/></Campo><Campo nome="Até"><input type="time" name="fim" required defaultValue="13:00"/></Campo></div>}
    <Campo nome="Motivo"><input name="motivo" required placeholder="Almoço, folga, curso…"/></Campo>
  </Formulario></Modal>
}

function EditarMarcacao({ editor, fechar, concluir }: { editor: Editor; fechar: () => void; concluir: (dia: string) => void }) {
  const { dados, agir, periodo, carregando } = useClinica()
  const anterior = editor.marcacao || editor.original
  const [paciente, setPaciente] = useState(editor.retorno?.paciente_id || anterior?.paciente_id || '')
  const [pesquisa, setPesquisa] = useState('')
  const [novo, setNovo] = useState(false)
  const [tel, setTel] = useState('')
  const [servico, setServico] = useState(editor.retorno?.servico_id || anterior?.servico_id || 0)
  const [area, setArea] = useState<Area>(dados.servicos.find(s => s.id === servico)?.area || 'Estética')
  const [dia, setDia] = useState(editor.data)
  const [hora, setHora] = useState(editor.marcacao ? local(editor.marcacao.inicio).hora : '')
  useEffect(() => { periodo(dia) }, [dia])
  const vinculado = Boolean(editor.original || editor.retorno || dados.vinculos.some(v => v.id === editor.marcacao?.id && (v.original_id || v.retorno_id)))
  const selecionado = dados.servicos.find(s => s.id === servico)
  const duracao = selecionado?.duracao_min || 30
  const livres = carregando ? [] : horariosLivres(dia, duracao, dados, editor.marcacao?.id)
  const proximos = carregando || livres.length ? [] : proximosLivres(dia, duracao, dados, editor.marcacao?.id)
  const nome = dados.pacientes.find(p => p.id === paciente)?.nome
  const titulo = editor.marcacao ? 'Remarcar horário' : editor.original || editor.retorno ? 'Marcar retorno' : 'Nova marcação'
  const motivos = dados.bloqueios.filter(b => Date.parse(b.inicio) < Date.parse(fimDia(dia)) && Date.parse(b.fim) > Date.parse(instante(dia, '00:00'))).map(b => b.motivo).filter(Boolean)
  return <Modal titulo={titulo} fechar={fechar}><Formulario rotulo={editor.marcacao ? 'Salvar remarcação' : 'Marcar horário'} salvar={async f => {
    if (!selecionado || !hora || !livres.includes(hora)) throw new Error('Escolha um procedimento e um horário livre.')
    if (novo && digitos(tel).length < 10) throw new Error('Informe o telefone com DDD.')
    const cadastro: Paciente | undefined = novo ? { id: crypto.randomUUID(), nome: valor(f, 'nome'), telefone: tel, nascimento: valor(f, 'nascimento') || null } : undefined
    if (!cadastro && !paciente) throw new Error('Escolha ou cadastre um paciente.')
    if (cadastro && !cadastro.nome) throw new Error('Informe o nome do paciente.')
    if ((editor.original || editor.retorno) && !dados.migracao) throw new Error(AVISO_MIGRACAO)
    const id = editor.marcacao?.id || crypto.randomUUID()
    const marcacao: Marcacao = {
      id, paciente_id: cadastro?.id || paciente, servico_id: servico, inicio: instante(dia, hora),
      fim: instante(dia, hhmm(minutos(hora) + duracao)), observacao: valor(f, 'observacao') || null,
      status: 'marcado'
    }
    const problema = conflito(marcacao.inicio, marcacao.fim, dados, editor.marcacao?.id)
    if (problema) throw new Error(problema)
    await agir({ tipo: 'marcacao', dados: marcacao, novo: !editor.marcacao, paciente: cadastro,
      consentimento: cadastro && f.has('consentimento') ? new Date().toISOString() : undefined,
      vinculo: editor.original || editor.retorno ? {
        id, original_id: editor.original?.id || editor.retorno?.marcacao_id || undefined, retorno_id: editor.retorno?.id
      } : undefined }, editor.marcacao ? 'Horário remarcado.' : 'Horário marcado.')
    concluir(dia)
  }}>
    {!novo && (nome ? <div className="linha entre"><strong>{nome}</strong>{!vinculado && <button type="button" onClick={() => { setPaciente(''); setPesquisa('') }}>Trocar</button>}</div> :
      <div className="pilha"><Campo nome="Buscar paciente"><input value={pesquisa} onChange={e => setPesquisa(e.target.value)} placeholder="Nome ou telefone"/></Campo>
        {pesquisa.trim() && dados.pacientes.filter(p => busca(p.nome).includes(busca(pesquisa)) || (digitos(pesquisa) && digitos(p.telefone || '').includes(digitos(pesquisa)))).slice(0, 8).map(p =>
          <button type="button" key={p.id} onClick={() => setPaciente(p.id)}>{p.nome} {p.telefone && '· ' + p.telefone}</button>)}
        <button type="button" onClick={() => setNovo(true)}><Plus size={17}/> Cadastrar paciente</button></div>)}
    {novo && <div className="cartao pilha"><div className="linha entre"><h3>Cadastro rápido</h3><button type="button" onClick={() => setNovo(false)}>Buscar cadastro</button></div>
      <Campo nome="Nome"><input name="nome" required defaultValue={/\D/.test(pesquisa) ? pesquisa : ''}/></Campo>
      <div className="grade"><Campo nome="Telefone / WhatsApp"><input type="tel" value={tel} onChange={e => setTel(telefone(e.target.value))} required/></Campo>
        <Campo nome="Nascimento"><input type="date" name="nascimento" max={hojeISO()}/></Campo></div>
      {dados.migracao && <label className="linha"><input name="consentimento" type="checkbox" required/> Consentimento para tratamento de dados registrado</label>}
    </div>}
    <div className="grade"><Campo nome="Área"><select disabled={vinculado} value={area} onChange={e => { setArea(e.target.value as Area); setServico(0); setHora('') }}><option>Estética</option><option>Odontologia</option></select></Campo>
      <Campo nome="Procedimento"><select required disabled={vinculado} value={servico || ''} onChange={e => { setServico(Number(e.target.value)); setHora('') }}>
        <option value="">Selecione</option>{dados.servicos.filter(s => s.area === area && (s.ativo || s.id === servico)).map(s => <option value={s.id} key={s.id}>{s.nome} · {s.duracao_min} min</option>)}
      </select></Campo></div>
    <div className="grade"><Campo nome="Dia"><input type="date" required min={hojeISO()} value={dia} onChange={e => { if (e.target.value) setDia(e.target.value); setHora('') }}/></Campo>
      <Campo nome="Horário livre"><select required value={livres.includes(hora) ? hora : ''} onChange={e => setHora(e.target.value)}><option value="">Selecione</option>{livres.map(h => <option key={h}>{h}</option>)}</select></Campo></div>
    {carregando && <p className="ajuda">Consultando disponibilidade…</p>}
    {!carregando && !livres.length && <div className="aviso">Sem horários livres neste dia.{motivos.length ? ' Bloqueios: ' + motivos.join(', ') + '.' : ''}
      {!!proximos.length && <div className="linha mt-2">{proximos.map(p => <button type="button" key={p.dia + p.hora} onClick={() => { setDia(p.dia); setHora(p.hora) }}>{dataCurta(p.dia).slice(0, 5)} · {p.hora}</button>)}</div>}</div>}
    <Campo nome="Observação de agenda"><textarea name="observacao" defaultValue={editor.marcacao?.observacao || ''} placeholder="Informações de organização do horário"/></Campo>
  </Formulario></Modal>
}

function Detalhes({ item, fechar, editar, alertas: avisos, catalogo }: { item: Marcacao; fechar: () => void; editar: (editor: Editor) => void; alertas: string[]; catalogo: Complemento[] }) {
  const { dados, dentista, agir, navegar, avisar } = useClinica()
  const [modo, setModo] = useState('')
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const paciente = dados.pacientes.find(p => p.id === item.paciente_id)
  const servico = dados.servicos.find(s => s.id === item.servico_id)
  const horario = local(item.inicio)
  const extra = complemento(servico, catalogo)
  const prazo = extra?.revisao || extra?.manutencao
  const vinculo = dados.vinculos.find(v => v.id === item.id)
  const retornoMarcado = dados.marcacoes.some(m => ativas(m) && dados.vinculos.some(v => v.id === m.id && v.original_id === item.id))
  const ativa = item.status === 'marcado' || item.status === 'confirmado'
  async function mudar(status: Status, motivo?: string) {
    setOcupado(true)
    try { await agir({ tipo: 'status', id: item.id, status, motivo }, 'Status atualizado.'); setModo('') }
    catch (erro) { avisar(erroTexto(erro)) }
    finally { setOcupado(false) }
  }
  function whatsapp(tipo = 'confirmacao') {
    setTexto(tipo === 'orientacoes' ? extra?.orientacoes || '' :
      mensagem(tipo === 'lembrete' ? dados.configuracao.lembrete : dados.configuracao.confirmacao, paciente, dados.configuracao, item, servico))
    setModo('whatsapp')
  }
  return <><Modal titulo={paciente?.nome || 'Marcação'} fechar={fechar}><div className="pilha">
    <div className="linha entre"><div><strong>{servico?.nome || 'Procedimento'}</strong><p>{dataCurta(horario.data)} · {horario.hora}–{local(item.fim).hora}</p></div><span className={`selo ${item.status}`}>{STATUS[item.status]}</span></div>
    {item.observacao && <p className="cartao">{item.observacao}</p>}
    {vinculo?.motivo_cancelamento && <p className="ajuda">Motivo do cancelamento — {vinculo.motivo_cancelamento}</p>}
    {dentista && avisos.length > 0 && <p className="aviso">{avisos.join(' · ')}</p>}
    <div className="linha">
      {item.status === 'marcado' && <button className="secundario" disabled={ocupado} onClick={() => void mudar('confirmado')}>Confirmar</button>}
      {paciente?.telefone && <button onClick={() => whatsapp()}><MessageCircle size={17}/> Enviar WhatsApp</button>}
      {ativa && <><button onClick={() => editar({ marcacao: item, data: horario.data })}>Remarcar</button>
        <button disabled={ocupado} onClick={() => void mudar('atendido')}>Realizado</button>
        <button disabled={ocupado} onClick={() => void mudar('faltou')}>Faltou</button>
        <button className="perigo" onClick={() => setModo('cancelar')}>Cancelar</button></>}
      <button onClick={() => setModo('nota')}>Editar observação</button>
      {dentista && <button onClick={() => navegar({ tela: 'Pacientes', paciente: item.paciente_id, marcacao: item.id, aba: item.status === 'atendido' ? 'Evolução' : 'Dados' })}>Abrir prontuário</button>}
      {item.status === 'atendido' && dentista && <button onClick={() => navegar({ tela: 'Financeiro', paciente: item.paciente_id, marcacao: item.id })}>Registrar pagamento</button>}
      {item.status === 'atendido' && dentista && extra?.orientacoes && paciente?.telefone && <button onClick={() => whatsapp('orientacoes')}>Orientações pós-procedimento</button>}
      {(vinculo?.original_id || vinculo?.retorno_id) && paciente?.telefone && <button onClick={() => whatsapp('lembrete')}>Lembrete de retorno</button>}
      {item.status === 'atendido' && prazo && !retornoMarcado && <button className="secundario" onClick={() => {
        const data = somaDias(horario.data, prazo)
        editar({ original: item, data: data < hojeISO() ? hojeISO() : data })
      }}>Marcar retorno</button>}
    </div>
    {modo === 'cancelar' && <Formulario rotulo="Confirmar cancelamento" salvar={f => mudar('cancelado', valor(f, 'motivo'))}>
      <Campo nome="Motivo do cancelamento (opcional)"><input name="motivo"/></Campo>
    </Formulario>}
    {modo === 'nota' && <Formulario salvar={async f => { await agir({ tipo: 'nota', id: item.id, observacao: valor(f, 'nota') }, 'Observação salva.'); setModo('') }}>
      <Campo nome="Observação de agenda"><textarea name="nota" defaultValue={item.observacao || ''}/></Campo>
    </Formulario>}
  </div></Modal>
  {modo === 'whatsapp' && paciente?.telefone && <WhatsApp nome={paciente.nome} telefone={paciente.telefone} mensagem={texto} fechar={() => setModo('')}/>}
  </>
}
