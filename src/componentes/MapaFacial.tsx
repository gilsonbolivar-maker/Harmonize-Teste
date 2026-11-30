import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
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
export function dentroDoRosto(x: number, y: number) {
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

function alvoDoMapa(alvo: EventTarget | null) {
  const el = alvo instanceof Element ? alvo : null
  return !!el?.closest('[data-pin], [id^="ref-landmark-"]')
}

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

function FolhaPonto({ titulo, fechar, excluir, excluirRotulo = 'Excluir', children, acoes }: {
  titulo: string; fechar: () => void; excluir?: () => void; excluirRotulo?: string; children: ReactNode; acoes?: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!el.open) el.showModal()
    return () => { if (el.open) el.close() }
  }, [])
  return createPortal(
    <dialog className="folha-ponto-dialog" ref={ref} aria-label={titulo}
      onCancel={evento => { evento.preventDefault(); fechar() }}
      onPointerDown={e => { if (e.target === e.currentTarget) fechar() }}
      onKeyDown={e => {
        if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'TEXTAREA') { e.preventDefault(); e.stopPropagation() }
      }}>
      <div className="folha-ponto">
        <div className="modal-cabecalho">
          <h3>{titulo}</h3>
          <button type="button" className="icone" aria-label="Fechar" onClick={fechar}>×</button>
        </div>
        <div className="folha-ponto-corpo pilha">{children}</div>
        <div className="folha-ponto-rodape linha entre">
          {excluir ? <button type="button" className="perigo" onClick={excluir}>{excluirRotulo}</button> : <span/>}
          <span className="linha">{acoes}<button type="button" onClick={fechar}>Fechar</button></span>
        </div>
      </div>
    </dialog>,
    document.body
  )
}

function FormularioPonto({ ponto, lotes, livre, regioes, onSalvar, onCancelar, onExcluir, rascunho }: {
  ponto: Ponto; lotes: Estoque[]; livre?: boolean; regioes: string[]; rascunho?: boolean
  onSalvar: (ponto: Ponto) => void; onCancelar: () => void; onExcluir?: () => void
}) {
  const [tipo, setTipo] = useState(tipos.includes(ponto.tipo) ? ponto.tipo : tipoDeProduto(ponto.tipo))
  const [regiao, setRegiao] = useState(ponto.regiao || regioes[0])
  const [tecnica, setTecnica] = useState([ponto.tecnica, ponto.plano, ponto.diluicao].filter(Boolean).join(' · '))
  const [loteId, setLoteId] = useState(ponto.uso.estoque_id || lotes.find(e => e.nome === ponto.uso.produto)?.id || '')
  const [produto, setProduto] = useState(ponto.uso.produto || '')
  const [loteTexto, setLoteTexto] = useState(ponto.uso.lote || '')
  const [consumo, setConsumo] = useState(ponto.uso.consumo ? String(ponto.uso.consumo) : '')
  const [unidade, setUnidade] = useState(ponto.uso.unidade || unidadesTipo[Math.max(0, tipos.indexOf(tipo))] || 'U')
  const [baixa, setBaixa] = useState(String(ponto.uso.quantidade ?? 0))
  const [erro, setErro] = useState('')
  const manual = livre || !lotes.length
  const selecionado = lotes.find(item => item.id === loteId)
  function mudarTipo(valor: string) {
    setTipo(valor)
    const sugerida = unidadesTipo[tipos.indexOf(valor)]
    if (sugerida) setUnidade(sugerida)
  }
  function salvar() {
    const qtd = Number(consumo)
    if (!regiao) { setErro('Informe a região do ponto.'); return }
    if (qtd <= 0) { setErro('Informe a quantidade que será aplicada.'); return }
    if (manual) {
      if (!produto.trim()) { setErro('Informe o produto que será aplicado.'); return }
      onSalvar({
        ...ponto, tipo, regiao, tecnica, plano: '', diluicao: '',
        uso: { estoque_id: '', produto: produto.trim(), lote: loteTexto.trim(), validade: ponto.uso.validade || '', quantidade: 0, consumo: qtd, unidade }
      })
      return
    }
    if (!selecionado) { setErro('Selecione o produto e o lote.'); return }
    const qBaixa = Number(baixa)
    if (baixa === '' || qBaixa < 0 || qBaixa > selecionado.estoque) { setErro('Informe uma baixa de estoque válida.'); return }
    onSalvar({
      ...ponto, tipo, regiao, tecnica, plano: '', diluicao: '',
      uso: { estoque_id: selecionado.id, produto: selecionado.nome, lote: selecionado.lote, validade: selecionado.validade || '', quantidade: qBaixa, consumo: qtd, unidade }
    })
  }
  return <FolhaPonto titulo={`Detalhes (${regiao || 'ponto'})`} fechar={onCancelar}
    excluir={onExcluir} excluirRotulo={rascunho ? 'Cancelar ponto' : 'Excluir'}
    acoes={<button type="button" className="primario" onClick={salvar}>Salvar ponto</button>}>
    {erro && <p className="aviso" role="alert">{erro}</p>}
    <Campo nome="Região"><select value={regiao} onChange={e => setRegiao(e.target.value)}>{[regiao, ...regioes].filter((r, i, a) => r && a.indexOf(r) === i).map(r => <option key={r}>{r}</option>)}</select></Campo>
    <Campo nome="Tipo"><select value={tipo} onChange={e => mudarTipo(e.target.value)}>{tipos.map(t => <option key={t}>{t}</option>)}</select></Campo>
    {manual ? <>
      <Campo nome="Produto"><input value={produto} onChange={e => setProduto(e.target.value)} placeholder="Nome do produto"/></Campo>
      <Campo nome="Lote"><input value={loteTexto} onChange={e => setLoteTexto(e.target.value)} placeholder="Número do lote, se houver"/></Campo>
    </> : <Campo nome="Produto e lote"><select value={loteId} onChange={e => setLoteId(e.target.value)}>
      <option value="">Selecionar lote disponível</option>
      {lotes.map(e => <option key={e.id} value={e.id}>{e.nome} · lote {e.lote} · vence {e.validade?.split('-').reverse().join('/')}</option>)}
    </select></Campo>}
    {selecionado && <p className="ajuda">Lote {selecionado.lote} · validade {selecionado.validade?.split('-').reverse().join('/')} · saldo {selecionado.estoque} {selecionado.unidade}</p>}
    <div className="grade">
      <Campo nome="Quantidade"><input aria-label="Quantidade" type="number" min=".01" step="any" value={consumo} onChange={e => setConsumo(e.target.value)}/></Campo>
      <Campo nome="Unidade"><select value={unidade} onChange={e => setUnidade(e.target.value)}>{unidades.map(u => <option key={u}>{u}</option>)}</select></Campo>
      {!manual && <Campo nome={`Baixa no estoque (${selecionado?.unidade || 'unidade'})`}><input type="number" min="0" step="any" value={baixa} onChange={e => setBaixa(e.target.value)}/></Campo>}
    </div>
    <Campo nome="Técnica / observação"><input value={tecnica} onChange={e => setTecnica(e.target.value)} placeholder="Agulha ou cânula, plano, diluição…"/></Campo>
  </FolhaPonto>
}

function FolhaLeitura({ ponto, indice, fechar }: { ponto: Ponto; indice: number; fechar: () => void }) {
  const aplicado = [ponto.uso.produto, ponto.uso.consumo ? `${ponto.uso.consumo} ${ponto.uso.unidade}` : '', ponto.uso.lote && `lote ${ponto.uso.lote}`, ponto.uso.validade && `validade ${ponto.uso.validade.split('-').reverse().join('/')}`].filter(Boolean).join(' · ')
  const tecnica = [ponto.tecnica, ponto.plano, ponto.diluicao].filter(Boolean).join(' · ')
  return <FolhaPonto titulo={`Detalhes (${ponto.regiao || 'ponto ' + (indice + 1)})`} fechar={fechar}>
    <p><strong>Região</strong> · {ponto.regiao || 'Não informada'}</p>
    <p><strong>Aplicado</strong> · {aplicado || 'Nada registrado neste ponto'}</p>
    {ponto.tipo && <p><strong>Tipo</strong> · {ponto.tipo}</p>}
    {tecnica && <p><strong>Técnica / observação</strong> · {tecnica}</p>}
  </FolhaPonto>
}

export function Rosto({ pontos, foto, marcar, aviso, escolher, escolhido, rascunho }: {
  pontos: Ponto[]; foto?: string; marcar?: (p: { x: number; y: number }, origem?: { regiao?: string; tipo?: string }) => void
  aviso?: (texto: string) => void; escolher?: (indice: number) => void; escolhido?: number
  rascunho?: { x: number; y: number }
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
  function tocar(evento: PointerEvent<SVGSVGElement>) {
    if (!marcar || evento.button !== 0 || alvoDoMapa(evento.target)) return
    const p = posicao(evento, evento.currentTarget)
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
    {marcar && <div className="linha">
      <label className="linha"><input type="checkbox" checked={guias} onChange={e => setGuias(e.target.checked)}/> Linhas guia</label>
      <label className="linha"><input type="checkbox" checked={marcas} onChange={e => setMarcas(e.target.checked)}/> Pontos de referência</label>
    </div>}
    {marcar && <label className="linha">Opacidade do modelo
      <input type="range" min={foto ? 0 : 20} max={100} value={opacidade} onChange={e => setOpacidade(Number(e.target.value))}/>
      <span className="ajuda">{opacidade}%</span>
    </label>}
    <div className="rosto-quadro">
      {foto && <img src={foto} alt="" draggable={false} className="rosto-foto"/>}
      <img src={fotoModelo} alt="Face para marcação dos pontos" draggable={false} className="rosto-modelo"
        style={{ opacity: opacidade / 100, mixBlendMode: foto ? 'multiply' : undefined }}/>
      <svg className="rosto-mapa" viewBox="0 0 400 533" preserveAspectRatio="none" role={marcar || escolher ? 'button' : 'img'}
        tabIndex={marcar ? 0 : undefined} aria-label={marcar ? 'Rosto frontal. Toque para registrar um ponto.' : 'Rosto com os pontos do mapa facial.'}
        style={{ touchAction: 'manipulation' }}
        onKeyDown={e => { if (marcar && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); marcar({ x: 50, y: 50 }, { regiao: sugerirRegiao(50, 50) }) } }}
        onPointerUp={tocar}>
        <defs>
          <filter id={brilho} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#000000" floodOpacity="0.25"/>
          </filter>
        </defs>
        <g opacity="0.14" stroke="#94a3b8" strokeWidth="0.5" pointerEvents="none">
          <line x1="20" y1="60" x2="380" y2="60" strokeDasharray="3 3"/>
          <line x1="20" y1="160" x2="380" y2="160" strokeDasharray="3 3"/>
          <line x1="20" y1="266" x2="380" y2="266" strokeDasharray="3 3"/>
          <line x1="20" y1="370" x2="380" y2="370" strokeDasharray="3 3"/>
          <line x1="20" y1="470" x2="380" y2="470" strokeDasharray="3 3"/>
        </g>
        <AnatomicalOverlay showGuidelines={guias} showLandmarks={marcar ? marcas : false}
          onSelectLandmark={marcar ? marcarReferencia : undefined}
          hoveredLandmarkId={sobre} setHoveredLandmarkId={setSobre}/>
        {rascunho && <g pointerEvents="none">
          <circle cx={(rascunho.x / 100) * 400} cy={(rascunho.y / 100) * 533} r="12" fill="#a54e30" fillOpacity="0.2" stroke="#a54e30" strokeDasharray="3 3" strokeWidth="2"/>
          <circle cx={(rascunho.x / 100) * 400} cy={(rascunho.y / 100) * 533} r="6" fill="#a54e30"/>
        </g>}
        {pontos.map((ponto, i) => {
          const { x, y } = noMapa(ponto)
          const cx = (x / 100) * 400, cy = (y / 100) * 533
          const cor = cores[ponto.tipo] || '#5C4033'
          const ativo = escolhido === i
          return <g key={i} data-pin={i} className={escolher ? 'cursor-pointer' : undefined} onPointerUp={e => {
            if (!escolher || e.button !== 0) return
            e.stopPropagation()
            escolher(i)
          }}>
            <circle cx={cx} cy={cy} r="18" fill="transparent"/>
            {ativo && <circle cx={cx} cy={cy} r="16" fill={cor} fillOpacity="0.25" stroke={cor} strokeWidth="1.5"/>}
            <circle cx={cx} cy={cy} r={ativo ? 11 : 9} fill={cor} stroke="#ffffff" strokeWidth="2" filter={`url(#${brilho})`}/>
            <text x={cx} y={cy + 3.5} textAnchor="middle" fill="white" fontSize={ativo ? 9 : 8} fontWeight="bold" pointerEvents="none">{ponto.uso.consumo || i + 1}</text>
          </g>
        })}
      </svg>
    </div>
  </div>
}

export function MapaLeitura({ pontos, foto }: { pontos: Ponto[]; foto?: string }) {
  const [visto, setVisto] = useState<number>()
  const escolhido = visto != null ? pontos[visto] : undefined
  return <div className="pilha">
    <p className="ajuda">Toque num ponto do mapa ou na lista para ver o que foi aplicado.</p>
    <Rosto pontos={pontos} foto={foto} escolhido={visto} escolher={setVisto}/>
    <TotaisMapa pontos={pontos}/>
    {pontos.map((p, i) => <button type="button" className={'linha entre w-full text-left ' + (visto === i ? 'cartao' : '')} key={i} onClick={() => setVisto(i)}>
      <span>{i + 1} · {p.regiao || 'Ponto'} · {p.uso.produto || 'Sem produto'} · {p.uso.consumo} {p.uso.unidade}</span>
    </button>)}
    {escolhido && visto != null && <FolhaLeitura ponto={escolhido} indice={visto} fechar={() => setVisto(undefined)}/>}
  </div>
}

export default function MapaFacial({ pontos, setPontos, lotes, anteriores, foto, livre }: {
  pontos: Ponto[]; setPontos: (p: Ponto[]) => void; lotes: Estoque[]; anteriores: Ponto[]; foto?: string; livre?: boolean
}) {
  const [edicao, setEdicao] = useState<{ ponto: Ponto; indice?: number; rascunho?: boolean }>()
  const [usarFoto, setUsarFoto] = useState(false)
  const [aviso, setAviso] = useState('')
  const regioes = [...regioesBase, ...[...pontos, ...anteriores].map(p => p.regiao)].filter((r, i, a) => r && a.indexOf(r) === i)
  const ultimo = pontos[pontos.length - 1] || anteriores[0]
  function abrirNovo(p: { x: number; y: number }, origem?: { regiao?: string; tipo?: string }) {
    const tipo = origem?.tipo || ultimo?.tipo || tipos[0]
    const unidade = ultimo?.uso.unidade || unidadesTipo[Math.max(0, tipos.indexOf(tipo))] || 'U'
    const padrao = unidade === 'U' ? 4 : 0.1
    const jaUsouLote = !!(ultimo?.uso.estoque_id && pontos.some(x => x.uso.estoque_id === ultimo.uso.estoque_id))
    setAviso('')
    setEdicao({
      rascunho: true,
      ponto: {
        x: p.x, y: p.y, tipo, regiao: origem?.regiao || sugerirRegiao(p.x, p.y),
        tecnica: ultimo?.tecnica || '', plano: ultimo?.plano || '', diluicao: ultimo?.diluicao || '',
        uso: {
          estoque_id: ultimo?.uso.estoque_id || '', produto: ultimo?.uso.produto || '',
          lote: ultimo?.uso.lote || '', validade: ultimo?.uso.validade || '',
          quantidade: jaUsouLote ? 0 : 1, consumo: padrao, unidade
        }
      }
    })
  }
  function abrirExistente(i: number) {
    setAviso('')
    setEdicao({ ponto: pontos[i], indice: i })
  }
  function gravar(ponto: Ponto) {
    const lista = [...pontos]
    if (edicao?.indice != null) lista[edicao.indice] = ponto
    else lista.push(ponto)
    setPontos(lista)
    setEdicao(undefined)
  }
  return <div className="pilha">
    <div className="linha">{anteriores.length > 0 && <button type="button" onClick={() => {
      if (confirm('Copiar os pontos do último atendimento para este mapa? Você poderá conferir e salvar cada um.')) {
        setPontos(anteriores.map(p => ({ ...p, uso: { ...p.uso } })))
        setEdicao({ ponto: anteriores[0], indice: 0 })
      }
    }}>Copiar pontos do último atendimento</button>}
      {foto && <label className="linha"><input type="checkbox" checked={usarFoto} onChange={e => setUsarFoto(e.target.checked)}/> Usar foto frontal</label>}</div>
    {aviso && <p className="aviso">{aviso}</p>}
    <p className="ajuda">Toque no rosto ou num ponto de referência para registrar o que será aplicado. Toque num ponto já marcado para ver e corrigir o detalhe.</p>
    <Rosto pontos={pontos} foto={usarFoto ? foto : undefined} aviso={setAviso} escolhido={edicao?.indice}
      rascunho={edicao?.rascunho ? { x: edicao.ponto.x, y: edicao.ponto.y } : undefined}
      escolher={abrirExistente} marcar={abrirNovo}/>
    {!!pontos.length && <div className="linha">{tipos.filter(t => pontos.some(p => p.tipo === t)).map(t =>
      <span className="selo" style={{ backgroundColor: cores[t], color: 'white' }} key={t}>{t}</span>)}</div>}
    <TotaisMapa pontos={pontos}/>
    {pontos.map((p, i) => <button type="button" className={'linha entre w-full text-left ' + (edicao?.indice === i ? 'cartao' : '')} key={i} onClick={() => abrirExistente(i)}>
      <span>{i + 1} · {p.regiao} · {p.uso.produto || 'Sem produto'} · {p.uso.consumo} {p.uso.unidade}</span>
    </button>)}
    {edicao && <FormularioPonto key={`${edicao.indice ?? 'n'}-${edicao.ponto.x}-${edicao.ponto.y}`} ponto={edicao.ponto} lotes={lotes} livre={livre} regioes={regioes} rascunho={edicao.rascunho}
      onSalvar={gravar} onCancelar={() => setEdicao(undefined)}
      onExcluir={edicao.rascunho ? () => setEdicao(undefined) : () => {
        if (edicao.indice == null || !confirm('Remover este ponto?')) return
        setPontos(pontos.filter((_, n) => n !== edicao.indice))
        setEdicao(undefined)
      }}/>}
  </div>
}
