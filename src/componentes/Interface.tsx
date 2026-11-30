import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { erroTexto } from '../lib/api'

export function Campo({ nome, children }: { nome: string; children: ReactNode }) {
  return <label className="campo"><span>{nome}</span>{children}</label>
}
export function Modal({ titulo, fechar, children, classe }: { titulo: string; classe?: string; fechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const atual = ref.current
    if (!atual) return
    if (!atual.open) atual.showModal()
    return () => { if (atual.open) atual.close() }
  }, [])
  return <dialog className={classe} ref={ref} aria-label={titulo}
    onCancel={evento => { evento.preventDefault(); fechar() }}
    onPointerDown={evento => { if (evento.target === evento.currentTarget) fechar() }}>
    <div className="dialog-folha">
      <div className="modal-cabecalho"><h2>{titulo}</h2><button type="button" className="icone" aria-label="Fechar" onClick={fechar}><X size={21}/></button></div>
      {children}
    </div>
  </dialog>
}
export function Formulario({ salvar, children, rotulo = 'Salvar', mensagem }: { salvar: (dados: FormData) => Promise<void>; children: ReactNode; rotulo?: string; mensagem?: string }) {
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (ocupado) return
    const dados = new FormData(evento.currentTarget)
    setOcupado(true)
    setErro('')
    try { await salvar(dados) } catch (falha) { setErro(erroTexto(falha)) } finally { setOcupado(false) }
  }
  return <form className="formulario" onSubmit={enviar}>
    {children}
    <footer className="rodape-form">
      {erro && <p role="alert" className="aviso">{erro}</p>}
      {mensagem && <p className="ajuda">{mensagem}</p>}
      <button className="primario" disabled={ocupado}>{ocupado ? 'Salvando…' : rotulo}</button>
    </footer>
  </form>
}
export const valor = (dados: FormData, chave: string) => String(dados.get(chave) || '').trim()
export const numero = (dados: FormData, chave: string) => Number(valor(dados, chave))
export function Vazio({ children }: { children: ReactNode }) { return <p className="vazio">{children}</p> }
export function Titulo({ titulo, texto, children }: { titulo: string; texto?: string; children?: ReactNode }) {
  return <header className="titulo"><div><h1>{titulo}</h1>{texto && <p>{texto}</p>}</div>{children}</header>
}

export function Documento({ children }: { children: ReactNode }) {
  return <>
    <div className="pilha">{children}</div>
    {createPortal(<div id="impressao" className="pilha">{children}</div>, document.body)}
    <button className="mt-3" onClick={() => window.print()}>Imprimir / Salvar PDF</button>
  </>
}
