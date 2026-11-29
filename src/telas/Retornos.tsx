import { useEffect, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { AVISO_MIGRACAO, erroTexto, gravar, linhas, opcional } from '../lib/api'
import { Campo, Modal, Titulo, Vazio } from '../componentes/Interface'
import { useClinica } from '../lib/contexto'
import { dataCurta, hojeISO, somaDias } from '../lib/datas'
import { linkWhatsApp, mensagem } from '../lib/util'
import type { Retorno } from '../tipos'

const estados: Record<string,string> = { pendente: 'Pendente', contatado: 'Contatado', dispensado: 'Dispensado', marcado: 'Marcado' }
export default function Retornos() {
  const { dados, online, navegar, avisar } = useClinica()
  const [itens, setItens] = useState<Retorno[] | null>([])
  const [filtro, setFiltro] = useState('')
  const [editar, setEditar] = useState<{ telefone: string; texto: string }>()
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState<string>()
  useEffect(() => {
    if (!online) return
    let viva = true
    opcional(linhas<Retorno>('clinica_retornos', { ordem: 'data' }))
      .then(r => { if (viva) setItens(r) }).catch(e => { if (viva) setErro(erroTexto(e)) })
    return () => { viva = false }
  }, [online])
  async function estado(item: Retorno, status: string) {
    if (status === 'dispensado' && !confirm('Dispensar este retorno?')) return
    setOcupado(item.id)
    try {
      await gravar('clinica_retornos', { status }, item.id)
      setItens(r => r?.map(i => i.id === item.id ? { ...i, status } : i) || [])
      avisar('Retorno atualizado.')
    } catch (e) { avisar(erroTexto(e)) } finally { setOcupado(undefined) }
  }
  const hoje = hojeISO()
  const lista = itens?.filter(r => filtro === 'todos' || (['pendente','contatado'].includes(r.status) && r.data <= somaDias(hoje, 15))) || []
  return <>
    <Titulo titulo="Retornos a contatar" texto="Retornos atrasados e previstos para os próximos 15 dias."/>
    {!online && <p className="aviso">Conecte-se para atualizar os retornos.</p>}
    {erro && <p className="aviso">{erro}</p>}
    {itens === null && <p className="aviso">{AVISO_MIGRACAO}</p>}
    <select className="filtro mb-3" aria-label="Filtrar retornos" value={filtro} onChange={e => setFiltro(e.target.value)}><option value="">A contatar</option><option value="todos">Todos os retornos</option></select>
    <div className="pilha">{lista.map(r => {
      const paciente = dados.pacientes.find(p => p.id === r.paciente_id)
      const servico = dados.servicos.find(s => s.id === r.servico_id)
      const ativo = r.status === 'pendente' || r.status === 'contatado'
      return <div className="cartao pilha" key={r.id}>
        <div className="linha entre"><div><h2>{paciente?.nome || 'Paciente'}</h2><p>{servico?.nome} · {r.tipo === 'manutencao' ? 'Retoque / manutenção' : 'Revisão'} · {dataCurta(r.data)}</p></div>
          <div className="linha"><span className="selo">{estados[r.status] || r.status}</span>{ativo && r.data < hoje && <span className="selo cancelado">Atrasado</span>}</div></div>
        {ativo && <div className="linha">
          {paciente?.telefone && <button disabled={!online} onClick={() => setEditar({ telefone: paciente.telefone!, texto: mensagem(dados.configuracao.lembrete, paciente, dados.configuracao) })}><MessageCircle size={17}/> WhatsApp</button>}
          <button className="primario" disabled={!online} onClick={() => navegar({ tela: 'Agenda', retorno: r.id, data: r.data < hoje ? hoje : r.data })}>Marcar</button>
          {r.status !== 'contatado' && <button disabled={!online || ocupado === r.id} onClick={() => void estado(r, 'contatado')}>Marcar como contatado</button>}
          <button disabled={!online || ocupado === r.id} onClick={() => void estado(r, 'dispensado')}>Dispensar</button>
        </div>}
      </div>
    })}{itens && !lista.length && <Vazio>Nenhum retorno neste filtro.</Vazio>}</div>
    {editar && <Modal titulo="Lembrete de retorno" fechar={() => setEditar(undefined)}><div className="pilha">
      <Campo nome="Mensagem editável"><textarea value={editar.texto} onChange={e => setEditar({ ...editar, texto: e.target.value })}/></Campo>
      <a className="botao secundario" href={linkWhatsApp(editar.telefone, editar.texto)} target="_blank" rel="noreferrer">Abrir WhatsApp</a>
    </div></Modal>}
  </>
}
