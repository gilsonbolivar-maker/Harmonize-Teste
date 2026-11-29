import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { carregarAgenda, ErroBanco, erroTexto, executarAgenda, type AcaoAgenda } from './api'
import { CONFIGURACAO } from './config'
import { hojeISO, instante, local, somaDias } from './datas'
import type { AgendaDados, Equipe } from '../tipos'

export type Tela = 'Agenda' | 'Pacientes' | 'Estoque' | 'Financeiro' | 'Retornos' | 'Relatórios' | 'Catálogo' | 'Configurações'
export interface Destino { tela: Tela; paciente?: string; marcacao?: string; retorno?: string; data?: string; aba?: string }
interface Cache { email: string; dados: AgendaDados; hora: string }
interface Pendente { id: string; acao: AcaoAgenda }
const chaveCache = 'harmonize:agenda:2.1'
const cacheAnterior = 'harmonize:agenda'
const chaveFila = 'harmonize:fila'
const chaveEquipe = 'harmonize:equipe'
function ler<T>(chave: string): T | undefined {
  try { return JSON.parse(localStorage.getItem(chave) || 'null') ?? undefined }
  catch { return undefined }
}
export function limparCache() { [chaveCache, cacheAnterior, chaveFila, chaveEquipe].forEach(chave => localStorage.removeItem(chave)) }
export function salvarEquipe(equipe: Equipe) { localStorage.setItem(chaveEquipe, JSON.stringify(equipe)) }
export function equipeCache(email: string) {
  const equipe = ler<Equipe>(chaveEquipe)
  return equipe?.email.toLowerCase() === email ? equipe : undefined
}

function combinar(dados: AgendaDados, fila: Pendente[]) {
  let { pacientes, marcacoes, bloqueios, vinculos } = dados
  for (const { acao } of fila) {
    switch (acao.tipo) {
      case 'marcacao':
        if (acao.paciente && !pacientes.some(p => p.id === acao.paciente?.id)) pacientes = [...pacientes, acao.paciente]
        marcacoes = [...marcacoes.filter(m => m.id !== acao.dados.id), acao.dados]
        if (acao.vinculo) vinculos = [...vinculos.filter(v => v.id !== acao.dados.id), acao.vinculo]
        break
      case 'status': marcacoes = marcacoes.map(m => m.id === acao.id ? { ...m, status: acao.status } : m); break
      case 'nota': marcacoes = marcacoes.map(m => m.id === acao.id ? { ...m, observacao: acao.observacao } : m); break
      case 'bloqueio': bloqueios = [...bloqueios.filter(b => b.id !== acao.dados.id), acao.dados]; break
      case 'desbloquear': bloqueios = bloqueios.filter(b => b.id !== acao.id)
    }
  }
  return { ...dados, pacientes, marcacoes, bloqueios, vinculos }
}

interface ClinicaContexto {
  equipe: Equipe; dentista: boolean; online: boolean; dados: AgendaDados; hora?: string
  carregando: boolean; pendentes: Pendente[]; erroFila: string; erroAgenda: string
  descartar: () => void; sincronizar: () => Promise<void>
  destino: Destino; navegar: (destino: Destino) => void
  aviso: string; avisar: (aviso: string) => void
  atualizar: () => Promise<void>; periodo: (dia: string) => void
  agir: (acao: AcaoAgenda, sucesso: string) => Promise<void>
}
const Contexto = createContext<ClinicaContexto | null>(null)
const vazio: AgendaDados = { pacientes: [], marcacoes: [], servicos: [], bloqueios: [], vinculos: [], configuracao: CONFIGURACAO, migracao: false }
export function useClinica() { return useContext(Contexto)! }

export function ClinicaProvider({ equipe, children }: { equipe: Equipe; children: ReactNode }) {
  const dentista = equipe.papel === 'dentista'
  const [base, setBase] = useState(() => {
    localStorage.removeItem(cacheAnterior)
    const cache = ler<Cache>(chaveCache)
    return cache?.email === equipe.email ? cache : undefined
  })
  const [fila, setFila] = useState(() => {
    const cache = ler<{ email: string; itens: Pendente[] }>(chaveFila)
    return cache?.email === equipe.email ? cache.itens : []
  })
  const filaRef = useRef(fila)
  const vivo = useRef(true)
  const enviando = useRef(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [validado, setValidado] = useState(false)
  const [destino, navegar] = useState<Destino>({ tela: 'Agenda' })
  const [aviso, avisar] = useState('')
  const [erroFila, setErroFila] = useState('')
  const [erroAgenda, setErroAgenda] = useState('')
  const [carregando, setCarregando] = useState(!base)
  const [janela, definirJanela] = useState(hojeISO)
  const ultima = useRef(0)
  useEffect(() => {
    vivo.current = true
    const estado = () => {
      if (!navigator.onLine) setValidado(false)
      setOnline(navigator.onLine)
    }
    window.addEventListener('online', estado)
    window.addEventListener('offline', estado)
    return () => {
      vivo.current = false
      window.removeEventListener('online', estado)
      window.removeEventListener('offline', estado)
    }
  }, [])
  useEffect(() => {
    if (!aviso) return
    const id = window.setTimeout(() => avisar(''), 5500)
    return () => clearTimeout(id)
  }, [aviso])
  function salvarFila(itens: Pendente[]) {
    if (!vivo.current) return
    localStorage.setItem(chaveFila, JSON.stringify({ email: equipe.email, itens }))
    filaRef.current = itens
    setFila(itens)
  }
  const atualizar = useCallback(async () => {
    if (!navigator.onLine) { setCarregando(false); return }
    const ordem = ++ultima.current
    try {
      const inicio = somaDias(janela, -62), fim = somaDias(janela, 93)
      const dados = await carregarAgenda(dentista, inicio, fim)
      if (!vivo.current || ordem !== ultima.current) return
      const hora = new Date().toISOString()
      setBase({ email: equipe.email, dados, hora })
      setErroAgenda('')
      setValidado(true)
      // A agenda em cache guarda somente campos de operação, inclusive no perfil dentista.
      const pacientes = dados.pacientes.map(({ id, nome, telefone, nascimento }) => ({ id, nome, telefone, nascimento }))
      const hoje = hojeISO(), ate = somaDias(hoje, 31)
      if (inicio <= hoje && fim >= ate) {
        const marcacoes = dados.marcacoes.filter(m => local(m.inicio).data >= hoje && local(m.inicio).data < ate)
          .map(({ id, paciente_id, servico_id, inicio, fim, status }) => ({ id, paciente_id, servico_id, inicio, fim, status, observacao: null }))
        const bloqueios = dados.bloqueios.filter(b => Date.parse(b.inicio) < Date.parse(instante(ate, '00:00'))
          && Date.parse(b.fim) > Date.parse(instante(hoje, '00:00')))
        const ids = new Set(marcacoes.map(m => m.id))
        const vinculos = dados.vinculos.filter(v => ids.has(v.id)).map(({ id, original_id, retorno_id }) => ({ id, original_id, retorno_id }))
        const seguro = { ...dados, pacientes, marcacoes, bloqueios, vinculos }
        localStorage.setItem(chaveCache, JSON.stringify({ email: equipe.email, dados: seguro, hora }))
      }
    } catch (erro) {
      if (vivo.current && ordem === ultima.current) setErroAgenda(erroTexto(erro))
    } finally {
      if (vivo.current && ordem === ultima.current) setCarregando(false)
    }
  }, [dentista, equipe.email, janela])
  useEffect(() => { if (online) void atualizar(); else setCarregando(false) }, [online, atualizar])
  async function sincronizar() {
    if (enviando.current || !base || !navigator.onLine) return
    enviando.current = true
    setErroFila('')
    try {
      while (filaRef.current.length && vivo.current) {
        const item = filaRef.current[0]
        await executarAgenda(item.acao, base.dados.migracao)
        salvarFila(filaRef.current.filter(p => p.id !== item.id))
      }
      if (vivo.current) await atualizar()
    } catch (erro) {
      if (vivo.current) setErroFila(erroTexto(erro))
    } finally { enviando.current = false }
  }
  useEffect(() => {
    if (online && validado && base && filaRef.current.length && !erroFila) void sincronizar()
  }, [online, validado, base?.dados.migracao, fila.length])
  async function agir(acao: AcaoAgenda, sucesso: string) {
    if (!base) throw new Error('Carregue a agenda antes de editar.')
    if (navigator.onLine && validado && !filaRef.current.length) {
      try {
        await executarAgenda(acao, base.dados.migracao)
        avisar(sucesso)
        await atualizar()
        return
      } catch (erro) {
        if (erro instanceof ErroBanco && erro.falha.code === '23P01') await atualizar()
        if (navigator.onLine && !(erro instanceof ErroBanco && /fetch|network/i.test(erro.falha.message))) throw erro
      }
    }
    salvarFila([...filaRef.current, { id: crypto.randomUUID(), acao }])
    avisar(navigator.onLine ? 'Alteração pendente de envio.' : 'Sem conexão. Salvo no aparelho para enviar quando a internet voltar.')
  }
  const dados = combinar(base?.dados || vazio, fila)
  return <Contexto.Provider value={{
    equipe, dentista, online, dados, hora: base?.hora, carregando, pendentes: fila, erroFila, erroAgenda,
    descartar: () => { salvarFila(filaRef.current.slice(1)); setErroFila(''); void sincronizar() }, sincronizar,
    destino, navegar, aviso, avisar, atualizar,
    periodo: dia => {
      if (dia < somaDias(janela, -46) || dia > somaDias(janela, 77)) {
        if (navigator.onLine) setCarregando(true)
        definirJanela(dia)
      }
    },
    agir
  }}>{children}</Contexto.Provider>
}
