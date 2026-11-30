import { useId, useState } from 'react'
import { Campo } from './Interface'
import { AnatomicalOverlay, type LandmarkDot } from './face-models/AnatomicalOverlay'
import type { Estoque, Ponto, Uso } from '../tipos'
import { hojeISO } from '../lib/datas'

export const lotesValidos = (estoque: Estoque[]) => estoque.filter(e => e.estoque > 0 && e.lote && e.validade && e.validade >= hojeISO()).sort((a,b) => a.validade!.localeCompare(b.validade!))

export const tipos = ['Toxina botulínica', 'Preenchedor (ácido hialurônico)', 'Bioestimulador', 'Fios', 'Enzima']
const regioesBase = [
  'Músculo Frontal', 'Glabela / Prócero', 'Orbicular (Pés de Galinha)', 'Malar / Zigomático',
  'Rinomodelação / Sulco', 'Lábios / Vermelhão', 'Mento / Queixo', 'Masseter / Ângulo Mandibular',
  'Submento / Platisma', 'Frontal', 'Glabela / prócero-corrugadores', 'Orbicular dos olhos',
  'Nasal', 'Mentual', 'Masseter', 'Platisma', 'DAO', 'Lábios', 'Sulco nasogeniano', 'Malar',
  'Mandíbula', 'Mento', 'Olheira', 'Outra'
]
const cores: Record<string, string> = {
  [tipos[0]]: '#7c3aed', [tipos[1]]: '#e11d48', [tipos[2]]: '#059669', [tipos[3]]: '#d97706', [tipos[4]]: '#0891b2',
}
const unidadesTipo = ['U', 'ml', 'ml', 'fios', 'mg']
const unidades = ['U', 'ml', 'frascos', 'fios', 'mg']

const tipos003: Record<string, string> = {
  botox: tipos[0], acido_hialuronico: tipos[1], bioestimulador: tipos[2], fios_pdo: tipos[3], enzima: tipos[4],
}

export function tipoDeProduto(codigo: string) {
  return tipos003[codigo] || (tipos.includes(codigo) ? codigo : tipos[0])
}

/** Normaliza coordenadas do mapa para 0–100 (padrão da Harmonize 003). O editor antigo usava 300×360. */
export function noMapa(p: { x: number; y: number }) {
  if (p.x > 100 || p.y > 100) return { x: (p.x / 300) * 100, y: (p.y / 360) * 100 }
  return { x: p.x, y: p.y }
}

// Contorno da face do modelo (face-feminina.jpg), em % da imagem: [y, x esquerdo, x direito].
const CONTORNO_ROSTO: [number, number, number][] = [
  [15, 21.4, 78.6], [16, 20.6, 79.4], [17, 20.0, 80.0], [18, 19.4, 80.5], [19, 19.0, 81.0], [20, 18.5, 81.4], [21, 18.1, 81.8], [22, 17.8, 82.1], [23, 17.6, 82.4], [24, 17.4, 82.6], [25, 17.2, 82.8], [26, 17.0, 82.9], [27, 16.9, 83.0], [28, 16.9, 83.1], [29, 16.8, 83.2], [30, 16.8, 83.2], [31, 16.8, 83.2], [32, 16.8, 83.1], [33, 16.9, 83.1], [34, 16.9, 83.0], [35, 17.0, 83.0], [36, 17.1, 82.9], [37, 17.3, 82.7], [38, 17.5, 82.5], [39, 15.1, 84.9], [40, 14.7, 85.3], [41, 14.6, 85.4], [42, 14.6, 85.4], [43, 14.7, 85.3], [44, 14.9, 85.1], [45, 15.2, 84.8], [46, 15.6, 84.4], [47, 15.8, 84.1], [48, 16.1, 83.9], [49, 16.4, 83.6], [50, 16.7, 83.3], [51, 17.1, 82.9], [52, 17.6, 82.3], [53, 18.2, 81.8], [54, 18.8, 81.2], [55, 19.4, 80.6], [56, 20.1, 79.9], [57, 21.5, 78.5], [58, 23.5, 76.5], [59, 23.8, 76.2], [60, 24.1, 75.9], [61, 24.3, 75.7], [62, 24.6, 75.4], [63, 24.9, 75.2], [64, 25.2, 74.8], [65, 25.6, 74.3], [66, 26.3, 73.7], [67, 27.1, 72.9], [68, 28.1, 71.9], [69, 29.0, 70.9], [70, 29.2, 70.8], [71, 29.4, 70.6], [72, 29.5, 70.5], [73, 29.6, 70.4], [74, 29.7, 70.3], [75, 29.7, 70.3], [76, 29.7, 70.3], [77, 29.7, 70.3], [78, 29.6, 70.4], [79, 30, 70], [80, 30, 70], [81, 30, 70], [82, 30, 70], [83, 30, 70], [84, 30, 70], [85, 30, 70], [86, 30, 70], [87, 30, 70], [88, 30, 70]
]
function dentroDoRosto(x: number, y: number) {
  const linha = CONTORNO_ROSTO.find(([yy]) => yy === Math.round(y))
  if (!linha) return false
  return x >= linha[1] - 2 && x <= linha[2] + 2
}

export function sugerirRegiao(x: number, y: number) {
  if (y < 32) return 'Músculo Frontal'
  if (y < 40 && x > 38 && x < 62) return 'Glabela / Prócero'
  if (y >= 35 && y < 48 && (x < 32 || x > 68)) return 'Orbicular (Pés de Galinha)'
  if (y >= 44 && y < 58 && (x < 38 || x > 62)) return 'Malar / Zigomático'
  if (y >= 44 && y < 59 && x >= 38 && x <= 62) return 'Rinomodelação / Sulco'
  if (y >= 59 && y <= 67 && x >= 37 && x <= 63) return 'Lábios / Vermelhão'
  if (y > 67 && y <= 78 && x >= 39 && x <= 61) return 'Mento / Queixo'
  if (y >= 58 && y <= 76 && (x < 37 || x > 63)) return 'Masseter / Ângulo Mandibular'
  if (y > 78) return 'Submento / Platisma'
  return 'Ponto Facial'
}

const fotoModelo = `${import.meta.env.BASE_URL}face-feminina.jpg`

export function NovoUso({ lotes, adicionar, unidade, anterior, livre }: { lotes: Estoque[]; adicionar: (uso: Uso) => void; unidade?: string; anterior?: Uso; livre?: boolean }) {
  const [lote, setLote] = useState(() => lotes.find(e => e.nome === anterior?.produto)?.id || '')
  const [produto, setProduto] = useState(anterior?.produto || '')
  const [consumo, setConsumo] = useState(anterior ? String(anterior.consumo) : '')
  const [baixa, setBaixa] = useState(anterior ? String(anterior.quantidade) : '1')
  const [un, setUn] = useState(anterior?.unidade || 'un')
  const selecionado = lotes.find(item => item.id === lote)
  const manual = livre || !lotes.length
  return <div className="pilha">
    {manual ? <Campo nome="Produto"><input value={produto} onChange={e => setProduto(e.target.value)} placeholder="Nome do produto"/></Campo> : <>
      <Campo nome="Produto e lote"><select value={lote} onChange={e => setLote(e.target.value)}>
        <option value="">Selecionar lote disponível</option>
        {lotes.map(e => <option key={e.id} value={e.id}>{e.nome} · {e.lote} · vence {e.validade?.split('-').reverse().join('/')}</option>)}
      </select></Campo>
      {!lotes.length && <p className="ajuda">Cadastre um lote com saldo e validade vigente no Estoque.</p>}
    </>}
    <div className="grade">
      <Campo nome="Quantidade aplicada"><input aria-label="Quantidade aplicada" type="number" min=".01" step="any" value={consumo} onChange={e => setConsumo(e.target.value)}/></Campo>
      <Campo nome="Unidade aplicada"><select disabled={!!unidade} value={unidade || un} onChange={e => setUn(e.target.value)}>{['un', ...unidades].map(u => <option key={u}>{u}</option>)}</select></Campo>
      {!manual && <Campo nome={`Baixa no estoque (${selecionado?.unidade || 'unidade'})`}><input type="number" min="0" step="any" value={baixa} onChange={e => setBaixa(e.target.value)}/></Campo>}
    </div>
    {!manual && <p className="ajuda">Registre a baixa na abertura do frasco. Use zero nos demais pontos do mesmo frasco.</p>}
    <button type="button" disabled={manual ? !produto.trim() || Number(consumo) <= 0 : !selecionado || Number(consumo) <= 0 || baixa === '' || Number(baixa) < 0 || Number(baixa) > (selecionado?.estoque ?? 0)} onClick={() => {
      if (manual) {
        adicionar({ estoque_id: '', produto: produto.trim(), lote: anterior?.lote || '', validade: anterior?.validade || '', quantidade: 0, consumo: Number(consumo), unidade: unidade || un })
      } else {
        if (!selecionado) return
        adicionar({ estoque_id: selecionado.id, produto: selecionado.nome, lote: selecionado.lote, validade: selecionado.validade || '',
          quantidade: Number(baixa), consumo: Number(consumo), unidade: unidade || un })
      }
      setConsumo('')
    }}>{manual ? 'Adicionar produto e quantidade' : 'Adicionar produto e quantidade'}</button>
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

export function Rosto({ pontos, foto, marcar, aviso, escolher, escolhido }: {
  pontos: Ponto[]; foto?: string; marcar?: (p: { x: number; y: number }, origem?: { regiao?: string; tipo?: string }) => void
  aviso?: (texto: string) => void; escolher?: (indice: number) => void; escolhido?: number
}) {
  const [guias, setGuias] = useState(true)
  const [marcas, setMarcas] = useState(true)
  const [opacidade, setOpacidade] = useState(100)
  const [sobre, setSobre] = useState<string | null>(null)
  const brilho = useId().replace(/:/g, '')
  function posicao(evento: { clientX: number; clientY: number }, svg: SVGSVGElement) {
    const r = svg.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(100, ((evento.clientX - r.left) / r.width) * 100)),
      y: Math.max(0, Math.min(100, ((evento.clientY - r.top) / r.height) * 100)),
    }
  }
  function tocar(evento: { clientX: number; clientY: number }, svg: SVGSVGElement) {
    if (!marcar) return
    const p = posicao(evento, svg)
    if (!foto && !dentroDoRosto(p.x, p.y)) {
      aviso?.('Toque dentro do rosto para marcar o ponto.')
      return
    }
    marcar({ x: Math.round(p.x), y: Math.round(p.y) }, { regiao: sugerirRegiao(p.x, p.y) })
  }
  function marcarReferencia(marca: LandmarkDot) {
    if (!marcar) return
    marcar({ x: marca.x, y: marca.y }, { regiao: marca.name, tipo: tipoDeProduto(marca.recommendedProduct) })
  }
  return <div className="pilha">
    <div className="linha">
      <label className="linha"><input type="checkbox" checked={guias} onChange={e => setGuias(e.target.checked)}/> Linhas guia</label>
      <label className="linha"><input type="checkbox" checked={marcas} onChange={e => setMarcas(e.target.checked)}/> Pontos de referência</label>
    </div>
    <label className="linha">Opacidade do modelo
      <input type="range" min={foto ? 0 : 20} max={100} value={opacidade} onChange={e => setOpacidade(Number(e.target.value))}/>
      <span className="ajuda">{opacidade}%</span>
    </label>
    <div className="rosto-quadro">
      {foto && <img src={foto} alt="" draggable={false} className="rosto-foto"/>}
      <img src={fotoModelo} alt="Face para marcação dos pontos" draggable={false} className="rosto-modelo"
        style={{ opacity: opacidade / 100, mixBlendMode: foto ? 'multiply' : undefined }}/>
      <svg className="rosto-mapa" viewBox="0 0 400 533" preserveAspectRatio="none" role={marcar ? 'button' : 'img'}
        tabIndex={marcar ? 0 : undefined} aria-label="Rosto frontal. Toque para adicionar um ponto."
        onKeyDown={e => { if (marcar && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); marcar({ x: 50, y: 50 }, { regiao: sugerirRegiao(50, 50) }) } }}
        onClick={e => tocar(e, e.currentTarget)}>
        <defs>
          <filter id={brilho} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#000000" floodOpacity="0.25"/>
          </filter>
        </defs>
        <g opacity="0.14" stroke="#94a3b8" strokeWidth="0.5">
          <line x1="20" y1="60" x2="380" y2="60" strokeDasharray="3 3"/>
          <line x1="20" y1="160" x2="380" y2="160" strokeDasharray="3 3"/>
          <line x1="20" y1="266" x2="380" y2="266" strokeDasharray="3 3"/>
          <line x1="20" y1="370" x2="380" y2="370" strokeDasharray="3 3"/>
          <line x1="20" y1="470" x2="380" y2="470" strokeDasharray="3 3"/>
        </g>
        <AnatomicalOverlay showGuidelines={guias} showLandmarks={marcas}
          onSelectLandmark={marcar ? marcarReferencia : undefined}
          hoveredLandmarkId={sobre} setHoveredLandmarkId={setSobre}/>
        {pontos.map((ponto, i) => {
          const { x, y } = noMapa(ponto)
          const cx = (x / 100) * 400, cy = (y / 100) * 533
          const cor = cores[ponto.tipo] || '#5C4033'
          const ativo = escolhido === i
          return <g key={i} className={escolher ? 'cursor-pointer' : undefined} onClick={e => { if (!escolher) return; e.stopPropagation(); escolher(i) }}>
            {ativo && <circle cx={cx} cy={cy} r="16" fill={cor} fillOpacity="0.25" stroke={cor} strokeWidth="1.5"/>}
            <circle cx={cx} cy={cy} r={ativo ? 11 : 9} fill={cor} stroke="#ffffff" strokeWidth="2" filter={`url(#${brilho})`}/>
            <text x={cx} y={cy + 3.5} textAnchor="middle" fill="white" fontSize={ativo ? 9 : 8} fontWeight="bold">{ponto.uso.consumo || i + 1}</text>
          </g>
        })}
      </svg>
    </div>
  </div>
}

export default function MapaFacial({ pontos, setPontos, lotes, anteriores, foto, livre }: {
  pontos: Ponto[]; setPontos: (p: Ponto[]) => void; lotes: Estoque[]; anteriores: Ponto[]; foto?: string; livre?: boolean
}) {
  const [pendente, setPendente] = useState<{ x: number; y: number }>()
  const [indice, setIndice] = useState<number>()
  const [tipo, setTipo] = useState(tipos[0])
  const [regiao, setRegiao] = useState(regioesBase[0])
  const [tecnica, setTecnica] = useState('')
  const [plano, setPlano] = useState('')
  const [diluicao, setDiluicao] = useState('')
  const [usarFoto, setUsarFoto] = useState(false)
  const [copiados, setCopiados] = useState<Ponto[]>([])
  const [aviso, setAviso] = useState('')
  const regioes = [...regioesBase, ...[...pontos, ...anteriores].map(p => p.regiao)].filter((r, i, a) => r && a.indexOf(r) === i)
  function editarPonto(ponto: Ponto, i?: number) {
    const { x, y } = noMapa(ponto)
    setPendente({ x, y }); setTipo(tipos.includes(ponto.tipo) ? ponto.tipo : tipoDeProduto(ponto.tipo) || tipos[0])
    setRegiao(ponto.regiao); setTecnica(ponto.tecnica); setPlano(ponto.plano); setDiluicao(ponto.diluicao)
    setIndice(i)
  }
  function gravarUso(uso: Uso) {
    const ponto: Ponto = { ...pendente!, tipo, regiao, tecnica, plano, diluicao: tipo === tipos[0] ? diluicao : '', uso }
    const lista = [...pontos]
    if (indice != null) lista[indice] = ponto
    else lista.push(ponto)
    setPontos(lista)
    const proximos = copiados.slice(1)
    setCopiados(proximos)
    setIndice(undefined)
    if (proximos.length) editarPonto(proximos[0])
    else setPendente(undefined)
  }
  return <div className="pilha">
    <div className="linha">{anteriores.length > 0 && <button type="button" onClick={() => { if (anteriores.length) { setCopiados(anteriores); editarPonto(anteriores[0]) } }}>Copiar pontos do último atendimento</button>}
      {foto && <label className="linha"><input type="checkbox" checked={usarFoto} onChange={e => setUsarFoto(e.target.checked)}/> Usar foto frontal</label>}</div>
    {aviso && <p className="ajuda">{aviso}</p>}
    <div className="grade mapa-editor">
      <div className="pilha">
        <Rosto pontos={pontos} foto={usarFoto ? foto : undefined} aviso={setAviso} escolhido={indice} escolher={i => { setCopiados([]); setAviso(''); editarPonto(pontos[i], i) }}
          marcar={(p, origem) => {
            setCopiados([]); setAviso(''); setIndice(undefined)
            setRegiao(origem?.regiao || sugerirRegiao(p.x, p.y))
            if (origem?.tipo) setTipo(origem.tipo)
            setPendente(p)
          }}/>
        {!!pontos.length && <div className="linha">{tipos.filter(t => pontos.some(p => p.tipo === t)).map(t =>
          <span className="selo" style={{ backgroundColor: cores[t], color: 'white' }} key={t}>{t}</span>)}</div>}
      </div>
      <div className="pilha">
        {!pendente && <p className="ajuda">Toque no rosto ou num ponto de referência para marcar. Toque num ponto já marcado para corrigir.</p>}
        {pendente && <>
          {!!copiados.length && <p className="ajuda">Ponto copiado · confira o produto ({copiados.length} a revisar).</p>}
          {indice != null && <p className="ajuda">Corrigindo o ponto {indice + 1}.</p>}
          <Campo nome="Tipo"><select value={tipo} onChange={e => setTipo(e.target.value)}>{tipos.map(t => <option key={t}>{t}</option>)}</select></Campo>
          <Campo nome="Músculo / região"><select value={regiao} onChange={e => setRegiao(e.target.value)}>{regioes.map(r => <option key={r}>{r}</option>)}</select></Campo>
          <Campo nome="Cânula / agulha e calibre"><input value={tecnica} onChange={e => setTecnica(e.target.value)}/></Campo>
          <Campo nome="Plano / profundidade"><input value={plano} onChange={e => setPlano(e.target.value)}/></Campo>
          {tipo === tipos[0] && <Campo nome="Diluição"><input value={diluicao} onChange={e => setDiluicao(e.target.value)}/></Campo>}
          <NovoUso key={`${indice ?? 'n'}-${copiados.length}`} lotes={lotes} anterior={indice != null ? pontos[indice]?.uso : copiados[0]?.uso}
            unidade={unidadesTipo[tipos.indexOf(tipo)]} livre={livre} adicionar={gravarUso}/>
          <button type="button" onClick={() => { setPendente(undefined); setCopiados([]); setIndice(undefined) }}>Fechar edição do ponto</button>
        </>}
      </div>
    </div>
    <TotaisMapa pontos={pontos}/>
    {pontos.map((p, i) => <div className="linha entre" key={i}><span>{i + 1} · {p.regiao} · {p.uso.produto} · {p.uso.consumo} {p.uso.unidade}</span>
      <span className="linha">
        <button type="button" onClick={() => { setCopiados([]); editarPonto(p, i) }}>Corrigir</button>
        <button type="button" onClick={() => { if (confirm('Remover este ponto?')) { setPontos(pontos.filter((_, n) => i !== n)); if (indice === i) { setPendente(undefined); setIndice(undefined) } } }}>Remover</button>
      </span></div>)}
  </div>
}
