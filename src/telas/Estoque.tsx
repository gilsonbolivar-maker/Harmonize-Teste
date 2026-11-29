import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Campo, Formulario, Modal, Titulo, Vazio, numero, valor } from '../componentes/Interface'
import { AVISO_MIGRACAO, chamar, erroTexto, gravar, linhas, opcional } from '../lib/api'
import { useClinica } from '../lib/contexto'
import { dataCurta, hojeISO, local } from '../lib/datas'
import { alertaLote, categoriasEstoque, formas, saldos } from '../lib/operacao'
import { busca, linkWhatsApp, reais } from '../lib/util'
import type { Estoque as Item, Evolucao, Movimento } from '../tipos'

const unidades = ['frascos','seringas','ampolas','fios','unidades','caixas','tubetes']
export default function Estoque() {
  const { destino, online, avisar, dados } = useClinica()
  const [itens, setItens] = useState<Item[]>([])
  const [movimentos, setMovimentos] = useState<Movimento[] | null>(null)
  const [evolucoes, setEvolucoes] = useState<Evolucao[]>([])
  const [filtro, setFiltro] = useState(destino.aba || '')
  const [pesquisa, setPesquisa] = useState('')
  const [erro, setErro] = useState('')
  const [editar, setEditar] = useState<Item | 'novo'>()
  const [movimentar, setMovimentar] = useState<{ item: Item; tipo: 'entrada' | 'saida' }>()
  const [historico, setHistorico] = useState<{ item: Item; uso: boolean }>()
  async function carregar(viva = () => true) {
    if (!online) return
    try {
      const [e,m,v] = await Promise.all([linhas<Item>('clinica_estoque', { ordem: 'nome' }), opcional(linhas<Movimento>('clinica_lotes_uso', { ordem: 'criado_em', desc: true })),
        opcional(linhas<Evolucao>('clinica_evolucoes', { campos: 'id,paciente_id,data' }))])
      if (viva()) { setItens(e); setMovimentos(m); setEvolucoes(v || []); setErro('') }
    } catch (e) { if (viva()) setErro(erroTexto(e)) }
  }
  useEffect(() => { let viva = true; void carregar(() => viva); return () => { viva = false } }, [online])
  const grupos = saldos(itens)
  const compras = grupos.filter(g => g.saldo < g.item.minimo)
  const chave = (i: Item) => JSON.stringify([i.nome, i.marca, i.categoria, i.unidade])
  const baixos = new Set(compras.map(g => chave(g.item)))
  const listaCompras = compras.map(g => `• ${g.item.nome}${g.item.marca ? ' (' + g.item.marca + ')' : ''} — repor ${g.item.minimo - g.saldo} ${g.item.unidade}`).join('\n')
  const lista = itens.filter(i => busca([i.nome,i.marca,i.lote,i.categoria].join(' ')).includes(busca(pesquisa)) && (filtro !== 'alertas' || baixos.has(chave(i)) || alertaLote(i)))
  return <>
    <Titulo titulo="Estoque" texto={`${grupos.length} produto(s) · ${itens.length} registro(s) de lote`}><button className="primario" disabled={!online} onClick={() => setEditar('novo')}><Plus size={18}/> Novo item</button></Titulo>
    {!online && <p className="aviso">Conecte-se para consultar e movimentar o estoque.</p>}
    {erro && <p className="aviso">{erro}</p>}
    {online && movimentos === null && <p className="ajuda mb-3">Movimentações e rastreabilidade · {AVISO_MIGRACAO}</p>}
    <div className="grade mb-3"><Campo nome="Buscar item ou lote"><input type="search" value={pesquisa} onChange={e => setPesquisa(e.target.value)}/></Campo>
      <Campo nome="Exibir"><select value={filtro} onChange={e => setFiltro(e.target.value)}><option value="">Todo o estoque</option><option value="alertas">Alertas de estoque e validade</option></select></Campo></div>
    {!!compras.length && <details className="cartao mb-3"><summary>Lista de compras · {compras.length} produto(s)</summary>
      <p className="whitespace-pre-wrap my-2">{listaCompras}</p><div className="linha">
        <button onClick={async () => { try { await navigator.clipboard.writeText(listaCompras); avisar('Lista copiada.') } catch { avisar('Selecione o texto para copiar a lista.') } }}>Copiar lista</button>
        <a className="botao" href={linkWhatsApp('', listaCompras)} target="_blank" rel="noreferrer">Compartilhar no WhatsApp</a></div>
    </details>}
    <section className="grade">{lista.map(i => <div className="cartao pilha" key={i.id}>
      <div><h2>{i.nome}</h2><p className="ajuda">{[i.marca, categoriasEstoque[i.categoria as keyof typeof categoriasEstoque] || i.categoria].filter(Boolean).join(' · ')}</p></div>
      <p><strong>{i.estoque}</strong> {i.unidade} neste lote</p>
      <p className="ajuda">Lote {i.lote || '—'} · {i.validade ? dataCurta(i.validade) : 'Validade não informada'}<br/>Custo {reais(Number(i.custo || 0))} · Mínimo {i.minimo}{i.registro_anvisa && ' · ANVISA ' + i.registro_anvisa}</p>
      <div className="linha">{baixos.has(chave(i)) && <span className="selo marcado">Abaixo do mínimo</span>}{alertaLote(i) && <span className={`selo ${alertaLote(i) === 'Vencido' ? 'cancelado' : 'marcado'}`}>{alertaLote(i)}</span>}</div>
      <div className="linha">
        <button disabled={!online} onClick={() => setEditar(i)}>Editar</button>
        <button disabled={!online || !movimentos} onClick={() => setMovimentar({ item: i, tipo: 'entrada' })}>Entrada</button>
        <button disabled={!online || !movimentos || i.estoque <= 0} onClick={() => setMovimentar({ item: i, tipo: 'saida' })}>Saída</button>
        <button disabled={!movimentos} onClick={() => setHistorico({ item: i, uso: false })}>Histórico</button>
        <button disabled={!movimentos} onClick={() => setHistorico({ item: i, uso: true })}>Onde foi usado?</button>
      </div>
    </div>)}</section>
    {!lista.length && <Vazio>Nenhum item para exibir.</Vazio>}
    {editar && <EditarItem item={editar === 'novo' ? undefined : editar} migracao={!!movimentos} fechar={() => setEditar(undefined)} concluir={async () => { setEditar(undefined); await carregar(); avisar('Item salvo.') }}/>}
    {movimentar && <Mover item={movimentar.item} tipo={movimentar.tipo} fechar={() => setMovimentar(undefined)} concluir={async () => { setMovimentar(undefined); await carregar(); avisar('Movimentação registrada.') }}/>}
    {historico && <Modal titulo={historico.uso ? 'Onde foi usado este lote?' : 'Histórico do produto'} fechar={() => setHistorico(undefined)}>
      <p className="mb-3">{historico.item.nome} · {historico.item.lote}</p>
      <div className="pilha">{(() => {
        const registros = movimentos?.filter(m => historico.uso ? m.lote === historico.item.lote && m.produto === historico.item.nome && m.evolucao_id :
          itens.some(i => chave(i) === chave(historico.item) && i.id === m.estoque_id)) || []
        return registros.length ? registros.map(m => {
          const ev = evolucoes.find(e => e.id === m.evolucao_id)
          return <div className="cartao" key={m.id}><strong>{ev ? dataCurta(ev.data) : dataCurta(local(m.criado_em).data)} · {m.motivo}</strong>
            <p>{m.quantidade > 0 ? '+' : ''}{m.quantidade} · lote {m.lote}{m.fornecedor && ' · ' + m.fornecedor}</p>
            {ev && <p>{dados.pacientes.find(p => p.id === ev.paciente_id)?.nome || 'Paciente anonimizado'}</p>}</div>
        }) : <Vazio>Sem registros.</Vazio>
      })()}</div>
    </Modal>}
  </>
}
function EditarItem({ item, migracao, fechar, concluir }: { item?: Item; migracao: boolean; fechar: () => void; concluir: () => Promise<void> }) {
  const [id] = useState(() => crypto.randomUUID())
  return <Modal titulo={item ? 'Editar item' : 'Novo item de estoque'} fechar={fechar}><Formulario salvar={async f => {
    const dados = { nome: valor(f,'nome'), marca: valor(f,'marca'), categoria: valor(f,'categoria'), unidade: valor(f,'unidade'),
      minimo: numero(f,'minimo'), custo: numero(f,'custo'), registro_anvisa: valor(f,'registro_anvisa') || null, lote: valor(f,'lote') || item?.lote || '',
      validade: valor(f,'validade') || item?.validade || null, estoque: item ? item.estoque : numero(f,'estoque') }
    if (!dados.nome) throw new Error('Informe o nome do item.')
    if (migracao && !item) await chamar('harmonize_novo_estoque', { p_id: id, p_dados: dados })
    else if (item) {
      const { estoque, ...editar } = dados
      await gravar('clinica_estoque', editar, item.id)
    } else await gravar('clinica_estoque', { id, ...dados })
    await concluir()
  }}>
    <div className="grade">
      <Campo nome="Nome"><input name="nome" defaultValue={item?.nome} required/></Campo>
      <Campo nome="Marca"><input name="marca" defaultValue={item?.marca}/></Campo>
      <Campo nome="Categoria"><select name="categoria" defaultValue={item?.categoria || 'toxina'}>
        {item && !(item.categoria in categoriasEstoque) && <option>{item.categoria}</option>}{Object.entries(categoriasEstoque).map(([v,n]) => <option key={v} value={v}>{n}</option>)}</select></Campo>
      <Campo nome="Unidade"><select name="unidade" defaultValue={item?.unidade || 'unidades'}>{[...new Set([...(item ? [item.unidade] : []), ...unidades])].map(u => <option key={u}>{u}</option>)}</select></Campo>
      <Campo nome="Mínimo"><input name="minimo" type="number" min="0" step="any" defaultValue={item?.minimo ?? 0} required/></Campo>
      <Campo nome="Custo unitário (R$)"><input name="custo" type="number" min="0" step=".01" defaultValue={item?.custo ?? 0} required/></Campo>
      <Campo nome="Registro ANVISA"><input name="registro_anvisa" defaultValue={item?.registro_anvisa || ''}/></Campo>
      <Campo nome="Lote"><input name="lote" required={!item} readOnly={!!(migracao && item?.lote)} defaultValue={item?.lote}/></Campo>
      <Campo nome="Validade"><input name="validade" type="date" readOnly={!!(migracao && item?.validade)} defaultValue={item?.validade || ''}/></Campo>
      {!item && <Campo nome="Saldo inicial"><input name="estoque" type="number" min="0" step="any" defaultValue="0" required/></Campo>}
    </div>
  </Formulario></Modal>
}
function Mover({ item, tipo, fechar, concluir }: { item: Item; tipo: 'entrada' | 'saida'; fechar: () => void; concluir: () => Promise<void> }) {
  const [id] = useState(() => crypto.randomUUID())
  const [despesa, setDespesa] = useState(false)
  const entrada = tipo === 'entrada'
  return <Modal titulo={entrada ? 'Entrada de mercadoria' : 'Saída manual'} fechar={fechar}><Formulario salvar={async f => {
    await chamar('harmonize_mover_estoque', { p_id: id, p_item: item.id, p_dados: {
      tipo, lote: entrada ? valor(f,'lote') : item.lote, validade: entrada ? valor(f,'validade') : item.validade,
      quantidade: numero(f,'quantidade'), custo: numero(f,'custo'), fornecedor: valor(f,'fornecedor'), motivo: entrada ? 'Compra' : valor(f,'motivo'),
      despesa, forma: valor(f,'forma')
    } })
    await concluir()
  }}>
    <p><strong>{item.nome}</strong>{!entrada && ' · ' + item.lote}</p>
    <div className="grade">
      {entrada && <><Campo nome="Lote"><input name="lote" required defaultValue={item.lote}/></Campo>
        <Campo nome="Validade"><input type="date" name="validade" required defaultValue={item.validade || ''}/></Campo>
        <Campo nome="Custo unitário (R$)"><input type="number" name="custo" min="0" step=".01" defaultValue={item.custo || 0} required/></Campo>
        <Campo nome="Fornecedor"><input name="fornecedor" required/></Campo></>}
      <Campo nome="Quantidade"><input name="quantidade" type="number" min=".01" step="any" max={entrada ? undefined : item.estoque} required/></Campo>
      {!entrada && <Campo nome="Motivo"><select name="motivo"><option>Perda</option><option>Vencimento</option><option>Uso interno</option></select></Campo>}
    </div>
    {entrada && <label className="linha"><input type="checkbox" checked={despesa} onChange={e => setDespesa(e.target.checked)}/> Lançar despesa no financeiro</label>}
    {despesa && <Campo nome="Forma de pagamento"><select name="forma">{Object.entries(formas).map(([v,n]) => <option value={v} key={v}>{n}</option>)}</select></Campo>}
    {entrada && <p className="ajuda">Data da movimentação · {dataCurta(hojeISO())}</p>}
  </Formulario></Modal>
}
