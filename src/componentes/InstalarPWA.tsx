import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { Modal } from './Interface'

interface PedidoInstalacao extends Event {
  prompt(): Promise<void>
}

export function useInstalacaoPWA() {
  const [pedido, setPedido] = useState<PedidoInstalacao>()
  const [instalado, setInstalado] = useState(() => window.matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in navigator && navigator.standalone === true))
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  useEffect(() => {
    function disponivel(evento: Event) {
      evento.preventDefault()
      setPedido(evento as PedidoInstalacao)
    }
    function concluir() { setPedido(undefined); setInstalado(true) }
    window.addEventListener('beforeinstallprompt', disponivel)
    window.addEventListener('appinstalled', concluir)
    return () => {
      window.removeEventListener('beforeinstallprompt', disponivel)
      window.removeEventListener('appinstalled', concluir)
    }
  }, [])
  return { pedido, setPedido, instalado, ios }
}

export default function InstalarPWA({ pedido, setPedido, instalado, ios }: ReturnType<typeof useInstalacaoPWA>) {
  const [guia, setGuia] = useState(false)
  if (instalado || (!pedido && !ios)) return null
  return <>
    <button type="button" onClick={async () => {
      if (!pedido) { setGuia(true); return }
      try { await pedido.prompt() } finally { setPedido(undefined) }
    }}><Download size={17}/> Instalar app</button>
    {guia && <Modal titulo="Instalar no iPhone ou iPad" fechar={() => setGuia(false)}>
      <p>No Safari, toque em <strong>Compartilhar</strong>, escolha <strong>Adicionar à Tela de Início</strong> e confirme em <strong>Adicionar</strong>.</p>
    </Modal>}
  </>
}
