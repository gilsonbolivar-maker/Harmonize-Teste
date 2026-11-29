import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Campo, Formulario, Modal, Titulo, Vazio, numero, valor } from '../componentes/Interface'
import { AVISO_MIGRACAO, chamar, erroTexto, gravar, linhas, opcional, substituir } from '../lib/api'
import { complemento } from '../lib/clinico'
import { useClinica } from '../lib/contexto'
import { dataCurta, hojeISO, local } from '../lib/datas'
import { categoriasFinanceiro, formas, resumoFinanceiro } from '../lib/operacao'
import { reais } from '../lib/util'
import type { Complemento, Financeiro as Lancamento, Marcacao, Pacote } from '../tipos'

type Detalhe = { id: string; parcelas: number; desconto: number; marcacao_id: string | null }
export default function Financeiro() {
  const { dados, destino, avisar, online } = useClinica()
  const [itens, setItens] = useState<Lancamento[]>([])
  const [detalhes, setDetalhes] = useState<Detalhe[] | null>(null)
  const [pacotes, setPacotes] = useState<Pacote[] | null>(null)
  const [catalogo, setCatalogo] = useState<Complemento[]>([])
  const [mes, setMes] = useState(hojeISO().slice(0,7))
  const [aba, setAba] = useState(destino.aba || 'mes')
  const [erro, setErro] = useState('')
  const [editor, setEditor] = useState<Lancamento | 'novo'>()
  const [vender, setVender] = useState(false)
  const [origem, setOrigem] = useState<Marcacao>()
  const marcacao = dados.marcacoes.find(m => m.id === destino.marcacao)
  async function carregar(viva = () => true, abrirOrigem = false) {
    if (!online) return
    try {
      const [f,d,p,c] = await Promise.all([linhas<Lancamento>('clinica_financeiro', { ordem: 'data', desc: true }),
        opcional(linhas<Detalhe>('clinica_pagamentos')), opcional(linhas<Pacote>('clinica_pacotes', { ordem: 'criado_em', desc: true })),
        opcional(linhas<Complemento>('clinica_catalogo'))])
      if (viva()) {
        setItens(f); setDetalhes(d); setPacotes(p); setCatalogo(c || []); setErro('')
        if (abrirOrigem && marcacao && !d?.some(x => x.marcacao_id === marcacao.id)) { setOrigem(marcacao); setEditor('novo') }
      }
    } catch (e) { if (viva()) setErro(erroTexto(e)) }
  }
  useEffect(() => { let viva = true; void carregar(() => viva, true); return () => { viva = false } }, [online, marcacao?.id])
  const mensais = itens.filter(i => i.data.slice(0,7) === mes)
  const pendentes = itens.filter(i => i.status === 'pendente' && i.tipo === 'receita')
  const resumo = resumoFinanceiro(mensais)
  const porForma = Object.entries(formas).map(([v,n]) => [n, resumoFinanceiro(mensais.filter(i => i.forma === v))] as const)
  const filtrar = aba === 'pendentes' ? pendentes : mensais
  return <>
    <Titulo titulo="Financeiro" texto="Entradas, saídas e contas a receber."><div className="linha">
      <button className="primario" disabled={!online} onClick={() => { setOrigem(undefined); setEditor('novo') }}><Plus size={18}/> Lançamento</button>
      <button disabled={!online || !pacotes} onClick={() => setVender(true)}>Vender pacote</button>
    </div></Titulo>
    {!online && <p className="aviso">Conecte-se para consultar e gravar lançamentos.</p>}
    {erro && <p className="aviso">{erro}</p>}
    {online && detalhes === null && <p className="ajuda mb-2">Parcelas, desconto e pacotes · {AVISO_MIGRACAO}</p>}
    <div className="linha mb-3">
      <Campo nome="Mês"><input type="month" value={mes} onChange={e => { if (e.target.value) setMes(e.target.value) }}/></Campo>
      <div className="abas self-end">{[['mes','Resumo do mês'],['pendentes','A receber'],['pacotes','Pacotes']].map(([v,n]) => <button key={v} className={aba === v ? 'ativa' : ''} onClick={() => setAba(v)}>{n}</button>)}</div>
    </div>
    <div className="grade mb-3">{Object.entries({ Entradas: resumo.entradas, Saídas: resumo.saidas, Saldo: resumo.saldo, 'A receber': resumoFinanceiro(pendentes).receber }).map(([n,v]) =>
      <div className="cartao" key={n}><h3>{n}</h3><strong className="text-xl">{reais(v)}</strong></div>)}</div>
    {aba === 'mes' && <details className="cartao mb-3"><summary>Resumo por forma de pagamento</summary><div className="rolagem"><table>
      <thead><tr><th>Forma</th><th>Entradas</th><th>Saídas</th><th>A receber</th></tr></thead><tbody>
        {porForma.map(([nome, v]) => <tr key={nome}><td>{nome}</td><td>{reais(v.entradas)}</td><td>{reais(v.saidas)}</td><td>{reais(v.receber)}</td></tr>)}
      </tbody></table></div></details>}
    {aba === 'pacotes' ? <div className="pilha">{pacotes?.map(p => <div className="cartao linha entre" key={p.id}>
      <div><h2>{dados.pacientes.find(i => i.id === p.paciente_id)?.nome || 'Paciente'}</h2>
        <p>{dados.servicos.find(s => s.id === p.servico_id)?.nome || 'Procedimento'} · {reais(Number(p.valor))}</p></div>
      <span className="selo confirmado">{p.usadas} usadas · {p.sessoes - p.usadas} restantes</span></div>)}
      {!pacotes?.length && <Vazio>{pacotes ? 'Nenhum pacote registrado.' : AVISO_MIGRACAO}</Vazio>}</div> :
      <div className="pilha">{filtrar.map(i => {
        const meta = detalhes?.find(d => d.id === i.id)
        return <div className="cartao linha entre" key={i.id}>
          <div><h2>{i.descricao}</h2><p className="ajuda">{dataCurta(i.data)} · {formas[i.forma as keyof typeof formas] || i.forma}{meta && meta.parcelas > 1 && ' · ' + meta.parcelas + ' parcelas'}
            {i.paciente_id && ' · ' + (dados.pacientes.find(p => p.id === i.paciente_id)?.nome || 'Paciente')}</p></div>
          <div className="linha"><strong>{i.tipo === 'despesa' ? '−' : '+'}{reais(Number(i.valor))}</strong><span className={`selo ${i.status === 'pendente' ? 'marcado' : 'confirmado'}`}>{i.status === 'pendente' ? 'Pendente' : 'Pago'}</span>
            <button disabled={!online} onClick={() => { setOrigem(undefined); setEditor(i) }}>Editar</button></div>
        </div>
      })}{!filtrar.length && <Vazio>Nenhum lançamento nesta seleção.</Vazio>}</div>}
    {editor && <Editar lancamento={editor === 'novo' ? undefined : editor} marcacao={origem}
      meta={editor !== 'novo' ? detalhes?.find(d => d.id === editor.id) : undefined} catalogo={catalogo} migracao={!!detalhes}
      fechar={() => setEditor(undefined)} concluir={async () => { setEditor(undefined); await carregar(); avisar('Lançamento salvo.') }}/>}
    {vender && <Vender fechar={() => setVender(false)} concluir={async () => { setVender(false); setAba('pacotes'); await carregar(); avisar('Pacote vendido.') }}/>}
  </>
}
function Formas({ padrao, alterar }: { padrao?: string; alterar?: (forma: string) => void }) {
  return <Campo nome="Forma de pagamento"><select name="forma" defaultValue={padrao || 'pix'} onChange={e => alterar?.(e.target.value)}>
    {Object.entries(formas).map(([v,n]) => <option key={v} value={v}>{n}</option>)}
  </select></Campo>
}
function PacienteSelect({ padrao, obrigatorio }: { padrao?: string | null; obrigatorio?: boolean }) {
  const { dados } = useClinica()
  return <Campo nome="Paciente"><select name="paciente" required={obrigatorio} defaultValue={padrao || ''}><option value="">Selecionar paciente</option>
    {dados.pacientes.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></Campo>
}
function Editar({ lancamento, marcacao, meta, catalogo, migracao, fechar, concluir }: {
  lancamento?: Lancamento; marcacao?: Marcacao; meta?: Detalhe; catalogo: Complemento[]; migracao: boolean; fechar: () => void; concluir: () => Promise<void>
}) {
  const { dados } = useClinica()
  const [id] = useState(() => lancamento?.id || crypto.randomUUID())
  const [forma, setForma] = useState(lancamento?.forma || 'pix')
  const servico = dados.servicos.find(s => s.id === marcacao?.servico_id)
  const preco = Number(lancamento?.valor || 0) + Number(meta?.desconto || 0)
  return <Modal titulo={lancamento ? 'Editar lançamento' : marcacao ? 'Registrar pagamento' : 'Novo lançamento'} fechar={fechar}><Formulario salvar={async f => {
    const bruto = numero(f, 'valor'), desconto = numero(f, 'desconto')
    if (bruto <= 0 || desconto >= bruto) throw new Error('O valor final deve ser maior que zero.')
    if (!valor(f, 'descricao')) throw new Error('Informe a descrição.')
    const registro = { id, tipo: valor(f,'tipo'), categoria: valor(f,'categoria'), descricao: valor(f,'descricao'), valor: Math.round((bruto - desconto) * 100) / 100,
      data: valor(f,'data'), forma, status: valor(f,'status'), paciente_id: valor(f,'paciente') || null }
    if (migracao) await chamar('harmonize_pagamento', { p_lancamento: registro, p_detalhes: {
      parcelas: forma === 'cartao_credito' ? numero(f,'parcelas') || 1 : 1, desconto, marcacao_id: marcacao?.id || meta?.marcacao_id || null
    } })
    else await substituir('clinica_financeiro', registro)
    await concluir()
  }}>
    <div className="grade">
      <Campo nome="Tipo"><select name="tipo" defaultValue={lancamento?.tipo || 'receita'}><option value="receita">Entrada</option><option value="despesa">Saída</option></select></Campo>
      <Campo nome="Data"><input type="date" name="data" defaultValue={lancamento?.data || (marcacao ? local(marcacao.inicio).data : hojeISO())} required/></Campo>
      <Campo nome="Categoria"><select name="categoria" defaultValue={lancamento?.categoria || (marcacao ? 'procedimento' : 'outros')}>
        {lancamento && !(lancamento.categoria in categoriasFinanceiro) && <option>{lancamento.categoria}</option>}
        {Object.entries(categoriasFinanceiro).map(([v,n]) => <option value={v} key={v}>{n}</option>)}</select></Campo>
      <PacienteSelect padrao={lancamento?.paciente_id || marcacao?.paciente_id}/>
      <Campo nome="Descrição"><input name="descricao" defaultValue={lancamento?.descricao || servico?.nome} required/></Campo>
      <Campo nome="Valor (R$)"><input name="valor" type="number" min=".01" step=".01" defaultValue={lancamento ? preco : complemento(servico, catalogo)?.preco || undefined} required/></Campo>
      {migracao && <Campo nome="Desconto (R$)"><input name="desconto" type="number" min="0" step=".01" defaultValue={meta?.desconto || 0}/></Campo>}
      <Formas padrao={forma} alterar={setForma}/>
      {migracao && forma === 'cartao_credito' && <Campo nome="Parcelas"><input type="number" name="parcelas" min="1" max="24" defaultValue={meta?.parcelas || 1} required/></Campo>}
      <Campo nome="Status"><select name="status" defaultValue={lancamento?.status || 'pago'}><option value="pago">Pago</option><option value="pendente">Pendente</option></select></Campo>
    </div>
  </Formulario></Modal>
}
function Vender({ fechar, concluir }: { fechar: () => void; concluir: () => Promise<void> }) {
  const { dados } = useClinica()
  const [id] = useState(() => crypto.randomUUID())
  const [forma, setForma] = useState('pix')
  return <Modal titulo="Vender pacote" fechar={fechar}><Formulario salvar={async f => {
    await chamar('harmonize_vender_pacote', { p_dados: { id, paciente_id: valor(f,'paciente'), servico_id: numero(f,'servico'),
      sessoes: numero(f,'sessoes'), valor: numero(f,'valor'), forma, parcelas: forma === 'cartao_credito' ? numero(f,'parcelas') || 1 : 1, status: valor(f,'status'), data: valor(f,'data') } })
    await concluir()
  }}>
    <div className="grade"><PacienteSelect obrigatorio/><Campo nome="Procedimento"><select name="servico" required defaultValue=""><option value="">Selecionar</option>
      {dados.servicos.filter(s => s.ativo).map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></Campo>
      <Campo nome="Sessões"><input type="number" name="sessoes" min="1" defaultValue="3" required/></Campo>
      <Campo nome="Valor total (R$)"><input type="number" name="valor" min=".01" step=".01" required/></Campo>
      <Formas alterar={setForma}/>{forma === 'cartao_credito' && <Campo nome="Parcelas"><input type="number" name="parcelas" min="1" max="24" defaultValue="1" required/></Campo>}<Campo nome="Status"><select name="status"><option value="pago">Pago</option><option value="pendente">Pendente</option></select></Campo>
      <Campo nome="Data"><input name="data" type="date" defaultValue={hojeISO()} required/></Campo></div>
  </Formulario></Modal>
}
