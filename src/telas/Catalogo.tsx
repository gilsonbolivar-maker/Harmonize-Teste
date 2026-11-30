import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Campo, Formulario, Modal, Titulo, Vazio, numero, valor } from '../componentes/Interface'
import { AVISO_MIGRACAO, chamar, erroTexto, gravar, linhas, opcional } from '../lib/api'
import { complemento } from '../lib/clinico'
import { useClinica } from '../lib/contexto'
import { busca, reais } from '../lib/util'
import type { Area, Complemento, Servico } from '../tipos'

const sugestoes: Record<Area, string[]> = {
  'Estética': ['Toxina botulínica — terço superior','Toxina botulínica — full face','Toxina botulínica — bruxismo/masseter','Toxina botulínica — hiperidrose',
    'Preenchimento labial','Preenchimento de olheiras','Preenchimento malar','Preenchimento de mandíbula/mento','Rinomodelação','Bioestimulador de colágeno','Skinbooster','Fios de PDO','Hialuronidase','Limpeza de pele / peeling'],
  'Odontologia': ['Avaliação odontológica','Limpeza / profilaxia','Restauração','Clareamento','Extração','Tratamento de canal','Prótese','Lentes / facetas','Placa de bruxismo']
}
export default function Catalogo() {
  const { dados, atualizar, online, avisar } = useClinica()
  const [extras, setExtras] = useState<Complemento[] | null>(null)
  const [area, setArea] = useState<Area>('Estética')
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState('')
  const [editor, setEditor] = useState<{ servico?: Servico; nome?: string }>()
  async function carregar(viva = () => true) {
    if (!online) return
    try { const c = await opcional(linhas<Complemento>('clinica_catalogo')); if (viva()) { setExtras(c); setErro('') } }
    catch (e) { if (viva()) setErro(erroTexto(e)) }
  }
  useEffect(() => { let viva = true; void carregar(() => viva); return () => { viva = false } }, [online])
  const lista = dados.servicos.filter(s => s.area === area && busca(s.nome).includes(busca(texto)))
  const nomes = sugestoes[area].filter(n => !dados.servicos.some(s => busca(s.nome) === busca(n)))
  return <>
    <Titulo titulo="Catálogo de procedimentos" texto="Duração, preço, retornos e modelos de termos."><button className="primario" disabled={!online} onClick={() => setEditor({})}><Plus size={18}/> Novo procedimento</button></Titulo>
    {erro && <p className="aviso">{erro}</p>}
    {extras === null && online && <p className="ajuda mb-2">Preço, retornos e modelos · {AVISO_MIGRACAO}</p>}
    <div className="barra-filtro mb-3"><div className="abas">{(['Estética','Odontologia'] as const).map(a => <button key={a} className={area === a ? 'ativa' : ''} onClick={() => setArea(a)}>{a}</button>)}</div>
      <input className="filtro" type="search" aria-label="Buscar procedimento" placeholder="Buscar procedimento" value={texto} onChange={e => setTexto(e.target.value)}/></div>
    <div className="pilha">{lista.map(i => {
      const c = complemento(i, extras || [])!
      return <div className="cartao linha entre" key={i.id}><div><h2>{i.nome}</h2><p className="ajuda">{i.duracao_min} min{extras && ' · ' + reais(Number(c.preco))}
        {extras && c.revisao > 0 && ' · revisão ' + c.revisao + ' dias'}{extras && c.manutencao > 0 && ' · manutenção ' + c.manutencao + ' dias'}</p></div>
        <div className="linha"><span className={`selo ${i.ativo ? 'confirmado' : ''}`}>{i.ativo ? 'Ativo' : 'Inativo'}</span><button disabled={!online} onClick={() => setEditor({ servico: i })}>Editar</button></div>
      </div>
    })}{!lista.length && <Vazio>Nenhum procedimento nesta seleção.</Vazio>}</div>
    {!!nomes.length && <details className="cartao mt-3"><summary>Sugestões para {area}</summary><div className="linha mt-2">
      {nomes.map(nome => <button disabled={!online} key={nome} onClick={() => setEditor({ nome })}>{nome}</button>)}
    </div></details>}
    {editor && <Editar servico={editor.servico} sugestao={editor.nome} areaPadrao={area} extras={extras}
      fechar={() => setEditor(undefined)} concluir={async () => { setEditor(undefined); await atualizar(); await carregar(); avisar('Procedimento salvo.') }}/>}
  </>
}
function Editar({ servico, sugestao, areaPadrao, extras, fechar, concluir }: { servico?: Servico; sugestao?: string; areaPadrao: Area; extras: Complemento[] | null; fechar: () => void; concluir: () => Promise<void> }) {
  const base = servico || { id: 0, nome: sugestao || '', area: areaPadrao, duracao_min: 30, ativo: true }
  const extra = complemento(base, extras || [])!
  return <Modal titulo={servico ? 'Editar procedimento' : 'Novo procedimento'} fechar={fechar}><Formulario salvar={async f => {
    const nome = valor(f,'nome')
    if (!nome) throw new Error('Informe o nome do procedimento.')
    const dados = { nome, area: valor(f,'area'), duracao_min: numero(f,'duracao'), ativo: f.has('ativo') }
    if (extras) await chamar('harmonize_catalogo', { p_id: servico?.id || null, p_servico: dados, p_extra: {
      preco: numero(f,'preco'), revisao: numero(f,'revisao'), manutencao: numero(f,'manutencao'), termo: valor(f,'termo'), orientacoes: valor(f,'orientacoes')
    } })
    else await gravar('clinica_servicos', dados, servico?.id)
    await concluir()
  }}>
    <div className="grade"><Campo nome="Nome"><input name="nome" defaultValue={base.nome} required/></Campo>
      <Campo nome="Área"><select name="area" defaultValue={base.area}><option>Estética</option><option>Odontologia</option></select></Campo>
      <Campo nome="Duração (min)"><input name="duracao" type="number" min="5" max="600" defaultValue={base.duracao_min} required/></Campo>
      {extras && <>
        <Campo nome="Preço sugerido (R$)"><input name="preco" type="number" min="0" step=".01" defaultValue={extra.preco} required/></Campo>
        <Campo nome="Dias até revisão"><input type="number" name="revisao" min="0" defaultValue={extra.revisao} required/></Campo>
        <Campo nome="Dias até retoque / manutenção"><input type="number" name="manutencao" min="0" defaultValue={extra.manutencao} required/></Campo>
      </>}
    </div>
    <label className="linha"><input type="checkbox" name="ativo" defaultChecked={base.ativo}/> Disponível para marcação</label>
    {extras && <>
      <p className="ajuda">Use {'{nome}'} e {'{cpf}'} para preencher os dados do paciente no termo. Use zero quando não houver retorno previsto.</p>
      <Campo nome="Modelo de termo de consentimento"><textarea rows={6} name="termo" defaultValue={extra.termo}/></Campo>
      <Campo nome="Orientações pós-procedimento"><textarea name="orientacoes" defaultValue={extra.orientacoes}/></Campo>
    </>}
  </Formulario></Modal>
}
