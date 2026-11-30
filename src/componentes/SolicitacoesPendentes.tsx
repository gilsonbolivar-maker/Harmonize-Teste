import { useEffect, useState } from 'react'
import { Campo, Formulario, Modal, Vazio, valor } from './Interface'
import { AVISO_MIGRACAO, chamar, erroTexto } from '../lib/api'
import { useClinica } from '../lib/contexto'
import { dataCurta, local } from '../lib/datas'
import { telefone } from '../lib/util'
import type { Solicitacao } from '../tipos'

export default function SolicitacoesPendentes({ aoMudar }: { aoMudar?: () => void }) {
  const { atualizar, avisar } = useClinica()
  const [lista, setLista] = useState<Solicitacao[] | null>(null)
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState<string>()
  const [recusar, setRecusar] = useState<Solicitacao>()

  async function carregar() {
    try {
      const dados = await chamar<Solicitacao[]>('harmonize_listar_solicitacoes', { p_incluir_decididas: false })
      setLista((dados || []).filter(s => s.status === 'pendente'))
      setErro('')
    } catch (falha) {
      const texto = erroTexto(falha)
      if (texto === AVISO_MIGRACAO) {
        setLista([])
        setErro('')
        return
      }
      setErro(texto)
    }
  }

  useEffect(() => { void carregar() }, [])

  async function confirmar(pedido: Solicitacao) {
    setOcupado(pedido.id)
    try {
      await chamar('harmonize_confirmar_solicitacao', { p_id: pedido.id })
      avisar('Horário confirmado na agenda.')
      await carregar()
      await atualizar()
      aoMudar?.()
    } catch (falha) {
      avisar(erroTexto(falha))
      await carregar()
    } finally {
      setOcupado(undefined)
    }
  }

  async function recusarPedido(pedido: Solicitacao, motivo: string) {
    setOcupado(pedido.id)
    try {
      await chamar('harmonize_recusar_solicitacao', { p_id: pedido.id, p_motivo: motivo || null })
      avisar('Solicitação recusada.')
      setRecusar(undefined)
      await carregar()
      aoMudar?.()
    } catch (falha) {
      avisar(erroTexto(falha))
      await carregar()
    } finally {
      setOcupado(undefined)
    }
  }

  if (lista === null && !erro) return null
  if (!erro && lista && lista.length === 0) return null

  return (
    <section id="solicitacoes" className="solicitacoes pilha">
      <div className="linha entre">
        <h2>Solicitações pendentes</h2>
        {lista && <span className="selo marcado">{lista.length}</span>}
      </div>
      {erro && <p className="aviso">{erro}</p>}
      {lista && lista.length === 0 && <Vazio>Nenhuma solicitação pendente.</Vazio>}
      {lista?.map(pedido => {
        const horario = local(pedido.inicio)
        return (
          <article key={pedido.id} className="cartao solicitacao">
            <div className="hora">
              <strong>{horario.hora}</strong>
              <small>{dataCurta(horario.data)}</small>
            </div>
            <div className="resumo">
              <strong>{pedido.nome}</strong>
              <span>{pedido.procedimento}</span>
              {pedido.telefone && <span>{telefone(pedido.telefone)}</span>}
              {pedido.observacao && <p className="ajuda">{pedido.observacao}</p>}
            </div>
            <div className="solicitacao-acoes">
              <button className="primario" disabled={ocupado === pedido.id} onClick={() => void confirmar(pedido)}>
                {ocupado === pedido.id ? 'Salvando…' : 'Confirmar'}
              </button>
              <button disabled={ocupado === pedido.id} onClick={() => setRecusar(pedido)}>Recusar</button>
            </div>
          </article>
        )
      })}
      {recusar && (
        <Modal titulo={'Recusar ' + recusar.nome} fechar={() => setRecusar(undefined)}>
          <Formulario rotulo="Recusar solicitação" salvar={f => recusarPedido(recusar, valor(f, 'motivo'))}>
            <p className="ajuda">{recusar.procedimento} · {dataCurta(local(recusar.inicio).data)} às {local(recusar.inicio).hora}</p>
            <Campo nome="Motivo (opcional)"><input name="motivo" maxLength={500} /></Campo>
          </Formulario>
        </Modal>
      )}
    </section>
  )
}
