import { useEffect, useState } from 'react'
import { AVISO_MIGRACAO, chamar, erroTexto, linhas, opcional } from '../lib/api'
import { useClinica } from '../lib/contexto'
import { dataCurta, hojeISO, local } from '../lib/datas'
import type { Estoque, Evolucao, Foto, Marcacao, Paciente, Pacote, Ponto, Uso } from '../tipos'
import { Campo, Formulario, Modal, Vazio, valor } from './Interface'
import MapaFacial, { Rosto, TotaisMapa, NovoUso, lotesValidos } from './MapaFacial'

export default function Evolucoes({ paciente, marcacao, itens, fotos, recarregar, mapa }: {
  paciente: Paciente; marcacao?: Marcacao; itens: Evolucao[] | null; fotos: Foto[]; recarregar: () => Promise<void>; mapa: boolean
}) {
  const [editando, setEditando] = useState(false)
  const { dados } = useClinica()
  const existente = itens?.find(e => e.marcacao_id === marcacao?.id)
  return <div className="pilha">
    <div className="linha entre"><h2>{mapa ? 'Mapas por atendimento' : 'Linha do tempo'}</h2>
      <button className="primario" disabled={!itens || !!existente} onClick={() => setEditando(true)}>{mapa ? 'Registrar atendimento com mapa' : 'Registrar atendimento'}</button></div>
    {itens === null && <p className="aviso">{AVISO_MIGRACAO}</p>}
    {existente && <p className="ajuda">Esta marcação já tem um atendimento registrado.</p>}
    {itens?.filter(e => !mapa || e.pontos?.length).map(e => <details key={e.id} className="cartao">
      <summary className="cursor-pointer"><strong>{dataCurta(e.data)} · {e.servicos.map(id => dados.servicos.find(s => s.id === id)?.nome || 'Procedimento').join(', ')}</strong></summary>
      <div className="pilha mt-3">
        {Object.entries({ Região: e.regiao, Técnica: e.tecnica, Anestesia: e.anestesia, Intercorrências: e.intercorrencias, Orientações: e.orientacoes, Evolução: e.notas }).map(([chave, texto]) => texto && <p key={chave}><strong>{chave}</strong> · {texto}</p>)}
        {[...(e.usos || []), ...(e.pontos || []).map(p => p.uso)].map((u,i) => <p key={i}>{u.produto} · lote {u.lote} · validade {dataCurta(u.validade)} · {u.consumo} {u.unidade}</p>)}
        {!!e.pontos?.length && <><Rosto pontos={e.pontos}/><TotaisMapa pontos={e.pontos}/>
          {e.pontos.map((p,i) => <p className="ajuda" key={i}>{i+1} · {p.tipo} · {p.regiao} · {[p.tecnica,p.plano,p.diluicao].filter(Boolean).join(' · ')}</p>)}</>}
      </div>
    </details>)}
    {itens && !itens.some(e => !mapa || e.pontos?.length) && <Vazio>{mapa ? 'Nenhum mapa de atendimento.' : 'Nenhum atendimento registrado.'}</Vazio>}
    {editando && <Editar EvolucaoId={crypto.randomUUID()} paciente={paciente} marcacao={marcacao} anteriores={itens?.find(e => e.pontos?.length)?.pontos || []} foto={fotos.find(f => f.angulo === 'frontal')?.url} mapa={mapa}
      fechar={() => setEditando(false)} concluir={async () => { setEditando(false); await recarregar() }}/>}
  </div>
}
function Editar({ EvolucaoId, paciente, marcacao, anteriores, foto, mapa, fechar, concluir }: {
  EvolucaoId: string; paciente: Paciente; marcacao?: Marcacao; anteriores: Ponto[]; foto?: string; mapa: boolean; fechar: () => void; concluir: () => Promise<void>
}) {
  const [id] = useState(EvolucaoId)
  const { dados, avisar, online } = useClinica()
  const [estoque, setEstoque] = useState<Estoque[]>([])
  const [pacotes, setPacotes] = useState<Pacote[]>([])
  const [erro, setErro] = useState('')
  const [servicos, setServicos] = useState<number[]>(marcacao?.servico_id ? [marcacao.servico_id] : [])
  const [usos, setUsos] = useState<Uso[]>([])
  const [pontos, setPontos] = useState<Ponto[]>([])
  const [mostrarMapa, setMostrarMapa] = useState(mapa)
  useEffect(() => {
    if (!online) return
    let vivo = true
    Promise.all([linhas<Estoque>('clinica_estoque'), opcional(linhas<Pacote>('clinica_pacotes', { por: ['paciente_id', paciente.id] }))])
      .then(([e,p]) => { if (vivo) { setEstoque(e); setPacotes(p || []) } })
      .catch(f => { if (vivo) setErro(erroTexto(f)) })
    return () => { vivo = false }
  }, [online, paciente.id])
  const lotes = lotesValidos(estoque)
  return <Modal titulo="Registrar atendimento" fechar={fechar}><Formulario salvar={async f => {
    if (!online) throw new Error('Conecte-se para salvar o atendimento.')
    if (!servicos.length) throw new Error('Selecione ao menos um procedimento.')
    if (mapa && !pontos.length) throw new Error('Adicione ao menos um ponto ao mapa.')
    const data = valor(f, 'data')
    const totais = new Map<string, number>()
    for (const uso of [...usos, ...pontos.map(p => p.uso)]) {
      const lote = lotes.find(e => e.id === uso.estoque_id)
      if (!lote || !lote.validade || lote.validade < data) throw new Error('Há um lote vencido ou indisponível.')
      const total = (totais.get(lote.id) || 0) + uso.quantidade
      if (total > lote.estoque) throw new Error('Saldo insuficiente para o lote ' + lote.lote + '.')
      totais.set(lote.id, total)
    }
    await chamar('harmonize_salvar_evolucao', { p_dados: {
      id, paciente_id: paciente.id, marcacao_id: marcacao?.id || null, data, servicos, usos, pontos,
      regiao: valor(f, 'regiao'), tecnica: valor(f, 'tecnica'), anestesia: valor(f, 'anestesia'),
      intercorrencias: valor(f, 'intercorrencias'), orientacoes: valor(f, 'orientacoes'), notas: valor(f, 'notas'),
      pacote_id: valor(f, 'pacote') || null
    } satisfies Evolucao })
    avisar('Atendimento registrado.')
    await concluir()
  }}>
    {erro && <p className="aviso">{erro}</p>}
    <Campo nome="Data"><input type="date" name="data" max={hojeISO()} defaultValue={marcacao ? local(marcacao.inicio).data : hojeISO()} required/></Campo>
    <Campo nome="Adicionar procedimento"><select value="" onChange={e => setServicos([...new Set([...servicos, Number(e.target.value)])])}>
      <option value="">Selecionar procedimento</option>{dados.servicos.filter(s => s.ativo && !servicos.includes(s.id)).map(s => <option value={s.id} key={s.id}>{s.nome}</option>)}
    </select></Campo>
    {servicos.map(id => <div className="linha entre" key={id}><span>{dados.servicos.find(s => s.id === id)?.nome || id}</span><button type="button" disabled={id === marcacao?.servico_id} onClick={() => setServicos(servicos.filter(s => s !== id))}>Remover</button></div>)}
    <Campo nome="Sessão de pacote"><select name="pacote"><option value="">Sem pacote</option>
      {pacotes.filter(p => p.usadas < p.sessoes && servicos.includes(p.servico_id)).map(p => <option value={p.id} key={p.id}>{dados.servicos.find(s => s.id === p.servico_id)?.nome} · {p.sessoes - p.usadas} restantes</option>)}</select></Campo>
    <div className="grade">
      <Campo nome="Região"><input name="regiao"/></Campo><Campo nome="Técnica (agulha/cânula, calibre, profundidade)"><input name="tecnica"/></Campo>
      <Campo nome="Anestesia"><input name="anestesia"/></Campo><Campo nome="Intercorrências"><input name="intercorrencias"/></Campo>
      <Campo nome="Orientações dadas"><textarea name="orientacoes"/></Campo><Campo nome="Evolução e observações"><textarea name="notas"/></Campo>
    </div>
    <details className="cartao"><summary>Produtos usados</summary><NovoUso lotes={lotes} adicionar={u => setUsos([...usos, u])}/></details>
    {usos.map((u,i) => <div className="linha entre" key={i}><span>{u.produto} · {u.lote} · {u.consumo} {u.unidade}</span><button type="button" onClick={() => setUsos(usos.filter((_,n) => n !== i))}>Remover</button></div>)}
    <label className="linha"><input type="checkbox" checked={mostrarMapa} onChange={e => setMostrarMapa(e.target.checked)}/> Editar mapa facial</label>
    {mostrarMapa && <MapaFacial pontos={pontos} setPontos={setPontos} lotes={lotes} anteriores={anteriores} foto={foto}/>}
  </Formulario></Modal>
}
