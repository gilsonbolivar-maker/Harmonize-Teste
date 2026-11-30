import { useRef, type PointerEvent } from 'react'
export default function Assinatura({ alterar }: { alterar: (imagem: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const ultimo = useRef<{ x: number; y: number } | null>(null)
  function ponto(e: PointerEvent<HTMLCanvasElement>) {
    const area = e.currentTarget.getBoundingClientRect()
    return { x: (e.clientX - area.left) * e.currentTarget.width / area.width, y: (e.clientY - area.top) * e.currentTarget.height / area.height }
  }
  return <div className="pilha">
    <canvas ref={ref} width={720} height={250} className="assinatura" aria-label="Área para assinar com dedo ou mouse"
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); ultimo.current = ponto(e) }}
      onPointerMove={e => {
        if (!ultimo.current) return
        const ctx = e.currentTarget.getContext('2d')!
        const atual = ponto(e)
        ctx.strokeStyle = '#5C4033'; ctx.lineWidth = 4; ctx.lineCap = 'round'
        ctx.beginPath(); ctx.moveTo(ultimo.current.x, ultimo.current.y); ctx.lineTo(atual.x, atual.y); ctx.stroke()
        ultimo.current = atual
        alterar(e.currentTarget.toDataURL('image/png'))
      }}
      onPointerUp={() => { ultimo.current = null }} onPointerCancel={() => { ultimo.current = null }}/>
    <button type="button" onClick={() => {
      const canvas = ref.current!
      canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height)
      alterar('')
    }}>Limpar assinatura</button>
  </div>
}
