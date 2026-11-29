import { useState } from 'react'
import { Send } from 'lucide-react'
import { linkWhatsApp } from '../lib/util'
import { Campo, Modal } from './Interface'

export default function WhatsApp({ nome, telefone, mensagem, fechar }: {
  nome: string; telefone: string; mensagem: string; fechar: () => void
}) {
  const [texto, setTexto] = useState(mensagem)
  return <Modal titulo="Enviar WhatsApp" classe="gaveta" fechar={fechar}><div className="pilha">
    <p><strong>{nome}</strong> · {telefone}</p>
    <Campo nome="Mensagem editável"><textarea rows={5} value={texto} onChange={e => setTexto(e.target.value)}/></Campo>
    <p className="ajuda">Envie apenas informações necessárias. Preserve os dados clínicos do paciente.</p>
    <div className="linha">
      <button type="button" onClick={fechar}>Voltar</button>
      {texto.trim() && <a className="botao secundario" target="_blank" rel="noopener noreferrer" onClick={fechar} href={linkWhatsApp(telefone, texto)}><Send size={17}/> Abrir WhatsApp</a>}
    </div>
  </div></Modal>
}
