import { lazy, Suspense, useEffect, useState } from 'react'
import { Activity, BookOpen, CalendarDays, ChartColumn, Clock, LogOut, Menu, Package, Settings, Users, Wallet, Wifi, WifiOff } from 'lucide-react'
import { Campo, Formulario, Modal, valor } from './componentes/Interface'
import InstalarPWA, { useInstalacaoPWA } from './componentes/InstalarPWA'
import { entrar, equipe as recrutar, erroTexto, linhas, observarSessao, sair, sessao } from './lib/api'
import { ClinicaProvider, equipeCache, limparCache, salvarEquipe, useClinica, type Tela } from './lib/contexto'
import { CLINICA, VERSAO } from './lib/config'
import { local } from './lib/datas'
import { alertaLote, saldos } from './lib/operacao'
import type { Equipe, Estoque as Item } from './tipos'

const Agenda = lazy(() => import('./telas/Agenda'))
const Pacientes = lazy(() => import('./telas/Pacientes'))
const Estoque = lazy(() => import('./telas/Estoque'))
const Financeiro = lazy(() => import('./telas/Financeiro'))
const Retornos = lazy(() => import('./telas/Retornos'))
const Relatorios = lazy(() => import('./telas/Relatorios'))
const Catalogo = lazy(() => import('./telas/Catalogo'))
const Configuracoes = lazy(() => import('./telas/Configuracoes'))
const telas = {
  Agenda: [Agenda,CalendarDays], Pacientes: [Pacientes,Users], Estoque: [Estoque,Package], Financeiro: [Financeiro,Wallet],
  Retornos: [Retornos,Clock], Relatórios: [Relatorios,ChartColumn], Catálogo: [Catalogo,BookOpen], Configurações: [Configuracoes,Settings]
} as const
const principais: Tela[] = ['Agenda','Pacientes','Estoque','Financeiro']

export default function App() {
  const instalacao = useInstalacaoPWA()
  const [email, definirEmail] = useState<string | null | undefined>()
  const [perfil, setPerfil] = useState<Equipe>()
  const [erro, setErro] = useState('')
  const [tentativa, tentar] = useState(0)
  useEffect(() => {
    const parar = observarSessao(e => {
      if (!e) limparCache()
      definirEmail(e)
    })
    sessao().then(e => definirEmail(atual => atual === undefined ? e : atual)).catch(e => { setErro(erroTexto(e)); definirEmail(null) })
    return parar
  }, [])
  useEffect(() => {
    if (!email) { setPerfil(undefined); return }
    let vivo = true
    const carregar = async () => {
      try {
        const e = navigator.onLine ? await recrutar(email) : equipeCache(email)
        if (!vivo) return
        if (!e) throw new Error('Conecte-se para validar o acesso pela primeira vez.')
        if (navigator.onLine) salvarEquipe(e)
        setPerfil(e); setErro('')
      } catch (e) {
        if (!vivo) return
        const mensagem = erroTexto(e)
        setErro(mensagem)
        if (mensagem === 'Acesso não autorizado') { limparCache(); await sair().catch(() => definirEmail(null)) }
      }
    }
    void carregar()
    window.addEventListener('online', carregar)
    return () => { vivo = false; window.removeEventListener('online', carregar) }
  }, [email, tentativa])
  if (email && perfil?.email.toLowerCase() === email) return <ClinicaProvider key={email + perfil.papel} equipe={perfil}><Aplicacao instalacao={instalacao} deslogar={async (temFila) => {
    if (temFila && !confirm('Ainda há alterações pendentes. Sair e descartar essas alterações do aparelho?')) return
    try { await sair() } finally { limparCache() }
  }}/></ClinicaProvider>
  return <main className="login">
    <div className="cartao pilha">
      <div className="marca"><span className="monograma" aria-hidden="true">JA</span><div><h2>Harmonize</h2><p className="ajuda">Dra. {CLINICA.nome}</p></div></div>
      {erro && <p className="aviso" role="alert">{erro}</p>}
      {email === undefined || email ? <div className="pilha">
        <p className="ajuda">{erro ? 'Validação da sessão pendente.' : 'Verificando sessão…'}</p>
        {erro && <><button onClick={() => tentar(t => t + 1)}>Tentar novamente</button><button onClick={() => void sair().then(limparCache).catch(e => setErro(erroTexto(e)))}>Sair</button></>}
      </div> : <Formulario rotulo="Entrar" salvar={async f => { setErro(''); await entrar(valor(f,'email'), String(f.get('senha') || '')) }}>
        <Campo nome="E-mail ou usuário"><input type="text" name="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required/></Campo>
        <Campo nome="Senha"><input type="password" name="senha" autoComplete="current-password" required/></Campo>
      </Formulario>}
    </div>
    <div className="instalar"><InstalarPWA {...instalacao}/></div>
    <span className="versao">v{VERSAO}</span>
  </main>
}
function Aplicacao({ deslogar, instalacao }: { instalacao: ReturnType<typeof useInstalacaoPWA>; deslogar: (temFila: boolean) => Promise<void> }) {
  const c = useClinica()
  const [mais, setMais] = useState(false)
  const [alertas, setAlertas] = useState(0)
  useEffect(() => {
    if (!c.dentista || !c.online) return
    let vivo = true
    linhas<Item>('clinica_estoque').then(itens => {
      if (vivo) setAlertas(itens.filter(e => alertaLote(e)).length + saldos(itens).filter(i => i.saldo < i.item.minimo).length)
    }).catch(() => { if (vivo) setAlertas(0) })
    return () => { vivo = false }
  }, [c.dentista, c.online, c.destino.tela])
  const tela = c.dentista ? c.destino.tela : 'Agenda'
  const [TelaAtual] = telas[tela]
  function ir(t: Tela) { c.navegar({ tela: t }); setMais(false) }
  const menu = (Object.entries(telas) as [Tela, typeof telas[Tela]][]).filter(([t]) => c.dentista || t === 'Agenda')
  const logout = () => void deslogar(!!c.pendentes.length).catch(e => c.avisar(erroTexto(e)))
  return <div className="shell">
    <nav className="menu" aria-label="Menu principal">
      <div className="marca"><span className="monograma" aria-hidden="true">JA</span><div><strong>Harmonize</strong><p className="ajuda">{c.dados.configuracao.nome}</p></div></div>
      {menu.map(([nome,[,Icone]]) => <button key={nome} className={`${tela === nome ? 'ativa' : ''} ${principais.includes(nome) ? '' : 'desktop-item'}`} aria-current={tela === nome ? 'page' : undefined} onClick={() => ir(nome)}>
        <Icone size={19}/>{nome}{nome === 'Estoque' && alertas > 0 && <span className="selo marcado menu-alerta">{alertas}</span>}</button>)}
      {c.dentista && <button className="mobile-item" onClick={() => setMais(true)}><Menu size={19}/> Mais</button>}
      <button className={`sair ${c.dentista ? 'desktop-item' : ''}`} onClick={logout}><LogOut size={19}/> Sair</button>
    </nav>
    <main className="main">
      <header className="topo">
        <div className="linha"><Activity size={17}/><strong>{c.equipe.nome}</strong></div>
        <InstalarPWA {...instalacao}/>
        {c.dentista && <button className="sair-topo" onClick={logout}><LogOut size={17}/> Sair</button>}
        <span className={`conexao ${c.online ? '' : 'off'}`}>{c.online ? <Wifi size={16}/> : <WifiOff size={16}/>} {c.online ? 'Conectado' : 'Sem conexão'}</span>
      </header>
      {!c.online && <p className="aviso mb-3">Sem conexão — {c.hora ? 'dados de ' + local(c.hora).hora : 'agenda ainda indisponível neste aparelho'}.</p>}
      {!!c.pendentes.length && <div className="aviso linha entre mb-3">
        <span>{c.pendentes.length} alteração(ões) pendente(s) de envio.{c.erroFila && ' ' + c.erroFila}</span>
        {c.online && c.erroFila && <div className="linha"><button onClick={() => void c.sincronizar()}>Reenviar</button><button onClick={() => {
          if (confirm('Descartar a primeira alteração pendente?')) c.descartar()
        }}>Descartar</button></div>}
      </div>}
      <Suspense fallback={<p className="vazio">Carregando tela…</p>}><TelaAtual key={tela + (c.destino.retorno || '') + (c.destino.marcacao || '')}/></Suspense>
    </main>
    {mais && <Modal titulo="Mais opções" classe="gaveta" fechar={() => setMais(false)}><div className="pilha">
      {menu.filter(([nome]) => !principais.includes(nome)).map(([nome,[,Icone]]) => <button key={nome} onClick={() => ir(nome)}><Icone size={19}/>{nome}</button>)}
      <button onClick={logout}><LogOut size={19}/> Sair</button>
    </div></Modal>}
    <span className="versao">v{VERSAO}</span>
    {c.aviso && <div className="toast" role="status">{c.aviso}</div>}
  </div>
}
