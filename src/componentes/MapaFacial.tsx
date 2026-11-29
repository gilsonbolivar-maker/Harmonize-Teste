import { useState } from 'react'
import { Campo } from './Interface'
import type { Estoque, Ponto, Uso } from '../tipos'
import { hojeISO } from '../lib/datas'

export const lotesValidos = (estoque: Estoque[]) => estoque.filter(e => e.estoque > 0 && e.lote && e.validade && e.validade >= hojeISO()).sort((a,b) => a.validade!.localeCompare(b.validade!))
const tipos = ['Toxina botulínica', 'Preenchedor (ácido hialurônico)', 'Bioestimulador', 'Fios']
const regioes = ['Frontal', 'Glabela / prócero-corrugadores', 'Orbicular dos olhos', 'Nasal', 'Mentual', 'Masseter', 'Platisma', 'DAO', 'Lábios', 'Sulco nasogeniano', 'Malar', 'Mandíbula', 'Mento', 'Olheira', 'Outra']
const cores: Record<string, string> = {
  [tipos[0]]: '#4A5D3A', [tipos[1]]: '#A54E30', [tipos[2]]: '#8E602D', [tipos[3]]: '#5C4033',
}

function sugerirRegiao(x: number, y: number, tipo: string) {
  const centro = Math.abs(x - 150)
  if (y >= 290) return 'Platisma'
  if (y < 93) return 'Frontal'
  if (y < 120 && centro < 24) return 'Glabela / prócero-corrugadores'
  if (y < 149 && centro >= 24) return tipo === tipos[0] ? 'Orbicular dos olhos' : 'Olheira'
  if (y < 190) return centro < 22 ? 'Nasal' : 'Malar'
  if (y < 235) return centro < 34 ? 'Lábios' : tipo === tipos[0] ? 'Masseter' : 'Sulco nasogeniano'
  return centro < 38 ? 'Mento' : 'Mandíbula'
}

const unidades = ['U', 'ml', 'frascos', 'fios']
export function NovoUso({ lotes, adicionar, unidade, anterior }: { lotes: Estoque[]; adicionar: (uso: Uso) => void; unidade?: string; anterior?: Uso }) {
  const [lote, setLote] = useState(() => lotes.find(e => e.nome === anterior?.produto)?.id || '')
  const [consumo, setConsumo] = useState(anterior ? String(anterior.consumo) : '')
  const [baixa, setBaixa] = useState(anterior ? String(anterior.quantidade) : '1')
  const [un, setUn] = useState('un')
  const selecionado = lotes.find(item => item.id === lote)
  return <div className="pilha">
    <Campo nome="Produto e lote"><select value={lote} onChange={e => setLote(e.target.value)}>
      <option value="">Selecionar lote disponível</option>
      {lotes.map(e => <option key={e.id} value={e.id}>{e.nome} · {e.lote} · vence {e.validade?.split('-').reverse().join('/')}</option>)}
    </select></Campo>
    {!lotes.length && <p className="ajuda">Cadastre um lote com saldo e validade vigente no Estoque.</p>}
    <div className="grade">
      <Campo nome="Quantidade aplicada"><input aria-label="Quantidade aplicada" type="number" min=".01" step="any" value={consumo} onChange={e => setConsumo(e.target.value)}/></Campo>
      <Campo nome="Unidade aplicada"><select disabled={!!unidade} value={unidade || un} onChange={e => setUn(e.target.value)}>{['un', ...unidades].map(u => <option key={u}>{u}</option>)}</select></Campo>
      <Campo nome={`Baixa no estoque (${selecionado?.unidade || 'unidade'})`}><input type="number" min="0" step="any" value={baixa} onChange={e => setBaixa(e.target.value)}/></Campo>
    </div>
    <p className="ajuda">Registre a baixa na abertura do frasco. Use zero nos demais pontos do mesmo frasco.</p>
    <button type="button" disabled={!selecionado || Number(consumo) <= 0 || baixa === '' || Number(baixa) < 0 || Number(baixa) > (selecionado?.estoque ?? 0)} onClick={() => {
      if (!selecionado) return
      adicionar({ estoque_id: selecionado.id, produto: selecionado.nome, lote: selecionado.lote, validade: selecionado.validade || '',
        quantidade: Number(baixa), consumo: Number(consumo), unidade: unidade || un })
      setConsumo('')
    }}>Adicionar produto e quantidade</button>
  </div>
}
export function TotaisMapa({ pontos }: { pontos: Ponto[] }) {
  const totais = new Map<string, number>(), regioes = new Map<string, number>()
  for (const p of pontos) {
    totais.set(p.uso.unidade, (totais.get(p.uso.unidade) || 0) + p.uso.consumo)
    const chave = p.regiao + ' · ' + p.uso.unidade
    regioes.set(chave, (regioes.get(chave) || 0) + p.uso.consumo)
  }
  const num = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 3 })
  return <div className="pilha">
    <p><strong>Total da sessão</strong> {Array.from(totais, ([u,n]) => num(n) + ' ' + u).join(' · ') || '0'}</p>
    {Array.from(regioes, ([r,n]) => <p className="ajuda" key={r}>{r} — {num(n)}</p>)}
  </div>
}
export function Rosto({ pontos, foto, marcar }: { pontos: Ponto[]; foto?: string; marcar?: (p: {x: number; y: number}) => void }) {
  return <svg className="rosto" viewBox="0 0 300 360" role={marcar ? 'button' : 'img'} tabIndex={marcar ? 0 : undefined} aria-label="Rosto frontal. Toque para adicionar um ponto."
    onKeyDown={e => { if (marcar && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); marcar({ x: 150, y: 180 }) } }}
    onClick={e => {
      if (!marcar) return
      const m = e.currentTarget.getScreenCTM()
      if (!m) return
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
      marcar({ x: Math.round(p.x), y: Math.round(p.y) })
    }}>
    {foto ? <image href={foto} width="300" height="360" preserveAspectRatio="xMidYMid slice"/> :
      <g fill="none" stroke="#76604f" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M150 27C92 25 60 61 58 116l5 65c3 45 22 81 61 107 15 10 38 10 53 0 39-26 58-62 61-107l5-65C240 61 208 25 150 27Z"/>
        <path d="M58 131c-25-10-22 25-12 42l17 12m179-54c25-10 22 25 12 42l-17 12M106 277l-5 43-45 28m138-71 5 43 45 28"/>
        <path d="M78 109q24-12 48 0m48 0q24-12 48 0M81 125q22-14 43 1-23 13-43-1Zm95 1q21-15 43-1-20 14-43 1ZM144 131l-11 49q17 12 34 0l-11-49m-36 88q30-19 60 0-30 23-60 0Zm4 0h52m-41 34q15 5 30 0"/>
        <path strokeDasharray="3 6" opacity=".55" d="M69 87h162M67 149h166M70 193h160M92 239h116M150 44v238"/>
      </g>}
    {pontos.map((p,i) => <g key={i}><circle cx={p.x} cy={p.y} r="8" fill={cores[p.tipo] || '#5C4033'}/><text x={p.x} y={p.y + 3} fill="white" textAnchor="middle" fontSize="9">{i + 1}</text></g>)}
  </svg>
}
export default function MapaFacial({ pontos, setPontos, lotes, anteriores, foto }: { pontos: Ponto[]; setPontos: (p: Ponto[]) => void; lotes: Estoque[]; anteriores: Ponto[]; foto?: string }) {
  const [pendente, setPendente] = useState<{x: number; y: number}>()
  const [tipo, setTipo] = useState(tipos[0])
  const [regiao, setRegiao] = useState(regioes[0])
  const [tecnica, setTecnica] = useState('')
  const [plano, setPlano] = useState('')
  const [diluicao, setDiluicao] = useState('')
  const [usarFoto, setUsarFoto] = useState(false)
  const [copiados, setCopiados] = useState<Ponto[]>([])
  function copiar() {
    if (anteriores.length) { setCopiados(anteriores); editarPonto(anteriores[0]) }
  }
  function editarPonto(ponto: Ponto) {
    setPendente({ x: ponto.x, y: ponto.y }); setTipo(ponto.tipo); setRegiao(ponto.regiao); setTecnica(ponto.tecnica); setPlano(ponto.plano); setDiluicao(ponto.diluicao)
  }
  return <div className="pilha">
    <div className="linha">{anteriores.length > 0 && <button type="button" onClick={copiar}>Copiar pontos do último atendimento</button>}
      {foto && <label className="linha"><input type="checkbox" checked={usarFoto} onChange={e => setUsarFoto(e.target.checked)}/> Usar foto frontal</label>}</div>
    <div className="grade mapa-editor">
      <div className="pilha">
        <Rosto pontos={pontos} foto={usarFoto ? foto : undefined} marcar={p => {
          setCopiados([]); setRegiao(sugerirRegiao(p.x, p.y, tipo)); setPendente(p)
        }}/>
        {!!pontos.length && <div className="linha">{tipos.filter(t => pontos.some(p => p.tipo === t)).map(t =>
          <span className="selo" style={{ backgroundColor: cores[t], color: 'white' }} key={t}>{t}</span>)}</div>}
      </div>
      <div className="pilha">
        {!pendente && <p className="ajuda">Toque no rosto para marcar um ponto.</p>}
        {pendente && <>
          {!!copiados.length && <p className="ajuda">Ponto copiado · escolha o lote atual ({copiados.length} a revisar).</p>}
          <Campo nome="Tipo"><select value={tipo} onChange={e => { setTipo(e.target.value); setRegiao(sugerirRegiao(pendente.x, pendente.y, e.target.value)) }}>{tipos.map(t => <option key={t}>{t}</option>)}</select></Campo>
          <Campo nome="Músculo / região"><select value={regiao} onChange={e => setRegiao(e.target.value)}>{regioes.map(r => <option key={r}>{r}</option>)}</select></Campo>
          <Campo nome="Cânula / agulha e calibre"><input value={tecnica} onChange={e => setTecnica(e.target.value)}/></Campo>
          <Campo nome="Plano / profundidade"><input value={plano} onChange={e => setPlano(e.target.value)}/></Campo>
          {tipo === tipos[0] && <Campo nome="Diluição"><input value={diluicao} onChange={e => setDiluicao(e.target.value)}/></Campo>}
          <NovoUso key={copiados.length} lotes={lotes} anterior={copiados[0]?.uso} unidade={unidades[tipos.indexOf(tipo)]} adicionar={uso => {
            setPontos([...pontos, {...pendente, tipo, regiao, tecnica, plano, diluicao: tipo === tipos[0] ? diluicao : '', uso }])
            const proximos = copiados.slice(1)
            setCopiados(proximos)
            if (proximos.length) editarPonto(proximos[0]); else setPendente(undefined)
          }}/>
          <button type="button" onClick={() => { setPendente(undefined); setCopiados([]) }}>Fechar edição do ponto</button>
        </>}
      </div>
    </div>
    <TotaisMapa pontos={pontos}/>
    {pontos.map((p, i) => <div className="linha entre" key={i}><span>{i + 1} · {p.regiao} · {p.uso.produto} · {p.uso.consumo} {p.uso.unidade}</span><button type="button"
      onClick={() => { if (confirm('Remover este ponto?')) setPontos(pontos.filter((_,n) => i !== n)) }}>Remover</button></div>)}
  </div>
}
