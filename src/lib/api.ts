import { createClient } from '@supabase/supabase-js'
import { CLINICA, CONFIGURACAO } from './config'
import { hojeISO, instante, somaDias } from './datas'
import type { AgendaDados, Bloqueio, Configuracao, Equipe, Evolucao, Foto, Marcacao, Paciente, Prontuario, Servico, Termo, Vinculo } from '../tipos'

const chaveSessao = 'sb-' + new URL(CLINICA.supabaseUrl).hostname.split('.')[0] + '-auth-token'
if (!CLINICA.supabaseChave.startsWith('sb_publishable_')) {
  throw new Error('Configure uma chave publicável do Supabase.')
}
const banco = createClient(CLINICA.supabaseUrl, CLINICA.supabaseChave, { auth: { storageKey: chaveSessao } })
const bucket = banco.storage.from('clinica-fotos')
const basicos = 'id,nome,telefone,nascimento'
const horarios = 'id,paciente_id,servico_id,inicio,fim,observacao,status'
export const AVISO_MIGRACAO = 'Recurso disponível após a migração do banco.'
export const colunasFinanceiro = 'id,tipo,categoria,descricao,valor,data,forma,status,paciente_id'

type Falha = { code?: string; message: string }
export class ErroBanco extends Error {
  constructor(readonly falha: Falha) {
    super(
      ausente(falha) ? AVISO_MIGRACAO :
      /23P01|conflito|sobreposição/i.test(`${falha.code} ${falha.message}`) ? (/bloqueio/i.test(falha.message) ? 'Este horário coincide com um bloqueio.' : 'Este horário coincide com outra marcação.') + ' Escolha outro horário livre.' :
      /42501|permission|row-level/i.test(`${falha.code} ${falha.message}`) ? 'Sem permissão para esta ação.' :
      falha.code === '40001' ? 'A agenda foi atualizada em outro acesso. Tente novamente.' :
      /fetch|network/i.test(falha.message) ? 'Falha de conexão. Tente novamente.' : falha.message
    )
  }
}
function ausente(erro: Falha) {
  return ['42P01', '42703', '42883', 'PGRST202', 'PGRST204', 'PGRST205'].includes(erro.code || '')
}
export function erroTexto(erro: unknown) {
  return erro instanceof Error ? erro.message : 'Não foi possível concluir.'
}
function conferir(erro: Falha | null) { if (erro) throw new ErroBanco(erro) }
export async function linhas<T>(tabela: string, op: { campos?: string; por?: [string, string]; ordem?: string; desc?: boolean } = {}): Promise<T[]> {
  let consulta = banco.from(tabela).select(op.campos || '*')
  if (op.por) consulta = consulta.eq(...op.por)
  const chaves: Record<string, string> = { clinica_equipe: 'email', clinica_prontuarios: 'paciente_id', clinica_mapas_faciais: 'paciente_id', clinica_catalogo: 'servico_id' }
  const chave = chaves[tabela] || 'id'
  if (op.ordem) consulta = consulta.order(op.ordem, { ascending: !op.desc })
  if (op.ordem !== chave) consulta = consulta.order(chave)
  const resultado: T[] = []
  for (let inicio = 0; ; inicio += 500) {
    const { data, error } = await consulta.range(inicio, inicio + 499)
    conferir(error)
    const pagina = (data || []) as T[]
    resultado.push(...pagina)
    if (pagina.length < 500) return resultado
  }
}
export async function opcional<T>(consulta: Promise<T>): Promise<T | null> {
  try { return await consulta }
  catch (erro) {
    if (erro instanceof ErroBanco && ausente(erro.falha)) return null
    throw erro
  }
}
export async function gravar(tabela: string, dados: object, id?: string | number) {
  const { error } = await (id != null ? banco.from(tabela).update(dados).eq('id', id) : banco.from(tabela).insert(dados))
  conferir(error)
}
export async function substituir(tabela: string, dados: object) {
  const { error } = await banco.from(tabela).upsert(dados)
  conferir(error)
}
export async function excluir(tabela: string, id: string) {
  const { error } = await banco.from(tabela).delete().eq('id', id)
  conferir(error)
}
export async function chamar<T = void>(nome: string, argumentos: object): Promise<T> {
  const { data, error } = await banco.rpc(nome, argumentos)
  conferir(error)
  return data as T
}

export async function sessao(): Promise<string | null> {
  if (!navigator.onLine) {
    try {
      const local = JSON.parse(localStorage.getItem(chaveSessao) || 'null')
      return typeof local?.user?.email === 'string' ? local.user.email.toLowerCase() : null
    } catch { return null }
  }
  const { data, error } = await banco.auth.getSession()
  conferir(error)
  return data.session?.user.email?.toLowerCase() || null
}
export function observarSessao(callback: (email: string | null) => void) {
  const { data } = banco.auth.onAuthStateChange((evento, sessao) => {
    if (evento === 'SIGNED_OUT' || evento === 'SIGNED_IN') callback(sessao?.user.email?.toLowerCase() || null)
  })
  return () => data.subscription.unsubscribe()
}
export async function entrar(email: string, senha: string) {
  let usuario = email.trim().toLowerCase()
  let senhaEntrada = senha
  // TODO REMOVER antes de dados reais
  if (usuario === 'teste' && senha === '123') {
    usuario = 'teste@teste.clinica'
    senhaEntrada = 'gKonq91pb2G7USICoLMPHYy1XtMWJogcyQtf'
  }
  const { error } = await banco.auth.signInWithPassword({ email: usuario, password: senhaEntrada })
  if (error) throw new Error(error.status === 400 ? 'E-mail ou senha inválidos.' : 'Não foi possível entrar. Verifique a conexão.')
}
export async function sair() {
  const { error } = await banco.auth.signOut({ scope: 'local' })
  if (error && navigator.onLine) conferir(error)
}
export async function equipe(email: string) {
  const { data, error } = await banco.from('clinica_equipe').select('email,nome,papel').ilike('email', email).maybeSingle()
  conferir(error)
  if (data?.email.toLowerCase() !== email || (data.papel !== 'dentista' && data.papel !== 'assistente')) throw new Error('Acesso não autorizado')
  return data as Equipe
}

export type AcaoAgenda =
  | { tipo: 'marcacao'; dados: Marcacao; novo: boolean; paciente?: Paciente; consentimento?: string; vinculo?: Vinculo }
  | { tipo: 'status'; id: string; status: Marcacao['status']; motivo?: string }
  | { tipo: 'bloqueio'; dados: Bloqueio }
  | { tipo: 'desbloquear'; id: string }
  | { tipo: 'nota'; id: string; observacao: string }
export async function carregarAgenda(dentista: boolean, inicio = somaDias(hojeISO(), -62), fim = somaDias(hojeISO(), 93)): Promise<AgendaDados> {
  const começo = instante(inicio, '00:00')
  const limite = instante(fim, '00:00')
  const central = await opcional(chamar<{ pacientes: Paciente[]; marcacoes: Marcacao[]; bloqueios: Bloqueio[]; vinculos: Vinculo[] }>('harmonize_agenda', { p_inicio: começo, p_fim: limite }))
  const [servicos, ajustes] = await Promise.all([
    linhas<Servico>('clinica_servicos', { campos: 'id,nome,area,duracao_min,ativo', ordem: 'nome' }),
    opcional(linhas<{ dados: Configuracao }>('clinica_configuracao'))
  ])
  const configuracao = { ...CONFIGURACAO, ...ajustes?.[0]?.dados }
  if (central) return { ...central, servicos, configuracao, migracao: true }
  async function marcacoesLegadas() {
    const resultado: Marcacao[] = []
    for (let inicio = 0; ; inicio += 500) {
      const { data, error } = await banco.from('clinica_marcacoes').select(horarios)
        .lt('inicio', limite).gt('fim', começo).order('inicio').order('id').range(inicio, inicio + 499)
      conferir(error)
      const pagina = (data || []) as Marcacao[]
      resultado.push(...pagina)
      if (pagina.length < 500) return resultado
    }
  }
  const [pacientes, marcacoes, bloqueios] = await Promise.all([
    linhas<Paciente>('clinica_pacientes', { campos: dentista ? basicos + ',em_tratamento,criado_em,observacoes' : basicos, ordem: 'nome' }),
    marcacoesLegadas(),
    linhas<Bloqueio>('clinica_bloqueios', { ordem: 'inicio' })
  ])
  return { pacientes, marcacoes, servicos, bloqueios, vinculos: [], configuracao, migracao: false }
}
export async function executarAgenda(acao: AcaoAgenda, migracao: boolean) {
  if (migracao) return chamar('harmonize_gravar_agenda', { p_acao: acao })
  switch (acao.tipo) {
    case 'marcacao':
      if (acao.paciente) {
        const { error } = await banco.from('clinica_pacientes').upsert(acao.paciente, { ignoreDuplicates: true })
        conferir(error)
      }
      if (acao.novo) {
        const { error } = await banco.from('clinica_marcacoes').upsert(acao.dados, { ignoreDuplicates: true })
        conferir(error)
      } else await gravar('clinica_marcacoes', acao.dados, acao.dados.id)
      break
    case 'status': await gravar('clinica_marcacoes', { status: acao.status }, acao.id); break
    case 'nota': await gravar('clinica_marcacoes', { observacao: acao.observacao }, acao.id); break
    case 'bloqueio': {
      const { error } = await banco.from('clinica_bloqueios').upsert(acao.dados, { ignoreDuplicates: true })
      conferir(error)
      break
    }
    case 'desbloquear': await excluir('clinica_bloqueios', acao.id)
  }
}
export function prontuarios(id: string) {
  return linhas<{ paciente_id: string; dados: Prontuario }>('clinica_prontuarios', { por: ['paciente_id', id] })
}

export function alertasAgenda() {
  return linhas<Pick<Prontuario, 'anamnese' | 'anamnesis'> & { paciente_id: string }>('clinica_prontuarios', {
    campos: 'paciente_id,anamnese:dados->anamnese,anamnesis:dados->anamnesis'
  })
}

export function cpfsPacientes() {
  return linhas<{ paciente_id: string; cpf: string | null }>('clinica_prontuarios', {
    campos: 'paciente_id,cpf:dados->>cpf'
  })
}
export function salvarProntuario(id: string, dados: Prontuario) {
  return substituir('clinica_prontuarios', { paciente_id: id, dados, atualizado_em: new Date().toISOString() })
}
// O prontuário 003 é o destino de registros compatíveis quando o esquema novo
// estiver ausente. A comparação do JSON evita sobrescrever alterações simultâneas.
async function anexarCompat<K extends 'termos_compat' | 'evolucoes_compat'>(
  paciente: string, chave: K, registro: NonNullable<Prontuario[K]>[number]
) {
  for (let tentativa = 0; tentativa < 4; tentativa++) {
    const [atual] = await prontuarios(paciente)
    const anteriores = atual?.dados?.[chave] || []
    if (anteriores.some(item => item.id === registro.id)) return
    if (chave === 'evolucoes_compat') {
      const { marcacao_id } = registro as Evolucao
      if (marcacao_id && atual?.dados?.evolucoes_compat?.some(item => item.marcacao_id === marcacao_id)) {
        throw new Error('Esta marcação já tem um atendimento registrado.')
      }
    }
    const dados = { ...atual?.dados, [chave]: [registro, ...anteriores] }
    const atualizado_em = new Date().toISOString()
    if (!atual) {
      const { error } = await banco.from('clinica_prontuarios').insert({ paciente_id: paciente, dados, atualizado_em })
      if (error?.code === '23505') continue
      conferir(error)
      return
    }
    const consulta = banco.from('clinica_prontuarios').update({ dados, atualizado_em }).eq('paciente_id', paciente)
    const { data, error } = await (atual.dados == null ? consulta.is('dados', null) : consulta.eq('dados', JSON.stringify(atual.dados))).select('paciente_id')
    conferir(error)
    if (data?.length) return
  }
  throw new Error('O prontuário foi atualizado durante a gravação. Tente novamente.')
}

export async function salvarTermo(termo: Termo, migrado: boolean) {
  if (migrado) {
    const { error } = await banco.from('clinica_termos').upsert(termo, { ignoreDuplicates: true })
    conferir(error)
  } else await anexarCompat(termo.paciente_id, 'termos_compat', termo)
}

export async function listarEvolucoes() {
  const [tabela, fichas] = await Promise.all([
    opcional(linhas<Evolucao>('clinica_evolucoes')),
    linhas<Pick<Prontuario, 'evolucoes_compat'>>('clinica_prontuarios', { campos: 'evolucoes_compat:dados->evolucoes_compat' })
  ])
  return [...(tabela || []), ...fichas.flatMap(f => f.evolucoes_compat || [])]
}

async function atualizarCompat(paciente: string, registro: Evolucao) {
  for (let tentativa = 0; tentativa < 4; tentativa++) {
    const [atual] = await prontuarios(paciente)
    const anteriores = atual?.dados?.evolucoes_compat || []
    if (!anteriores.some(item => item.id === registro.id)) throw new Error('Atendimento não encontrado no prontuário.')
    const dados = { ...atual.dados, evolucoes_compat: anteriores.map(item => item.id === registro.id ? registro : item) }
    const atualizado_em = new Date().toISOString()
    const consulta = banco.from('clinica_prontuarios').update({ dados, atualizado_em }).eq('paciente_id', paciente)
    const { data, error } = await (atual.dados == null ? consulta.is('dados', null) : consulta.eq('dados', JSON.stringify(atual.dados))).select('paciente_id')
    conferir(error)
    if (data?.length) return
  }
  throw new Error('O prontuário foi atualizado durante a gravação. Tente novamente.')
}

export async function salvarEvolucao(evolucao: Evolucao, migrado: boolean, corrigir = false) {
  const comLote = (uso: { estoque_id?: string }) => !!uso.estoque_id
  if (!migrado && (evolucao.pacote_id || evolucao.usos.some(comLote) || evolucao.pontos.some(p => comLote(p.uso)))) {
    throw new Error(AVISO_MIGRACAO)
  }
  const registro = { ...evolucao, editado_em: corrigir ? new Date().toISOString() : evolucao.editado_em }
  if (migrado) return chamar('harmonize_salvar_evolucao', { p_dados: registro })
  if (corrigir) await atualizarCompat(evolucao.paciente_id, registro)
  else await anexarCompat(evolucao.paciente_id, 'evolucoes_compat', registro)
}
export async function listarFotos(id: string) {
  const fotos = await linhas<Foto>('clinica_fotos', { por: ['paciente_id', id], ordem: 'data', desc: true })
  if (!fotos.length) return fotos
  const { data, error } = await bucket.createSignedUrls(fotos.map(foto => foto.caminho), 600)
  conferir(error)
  const urls = new Map(data?.map(link => [link.path, link.signedUrl]))
  return fotos.map(foto => ({ ...foto, url: urls.get(foto.caminho) ?? undefined }))
}
export async function enviarFoto(arquivo: File, foto: Omit<Foto, 'id' | 'caminho' | 'url'>) {
  const imagem = await createImageBitmap(arquivo)
  const escala = Math.min(1, 1600 / Math.max(imagem.width, imagem.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(imagem.width * escala))
  canvas.height = Math.max(1, Math.round(imagem.height * escala))
  canvas.getContext('2d')!.drawImage(imagem, 0, 0, canvas.width, canvas.height)
  imagem.close()
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(b => b ? resolve(b) : reject(new Error('Não foi possível preparar a foto.')), 'image/jpeg', .84)
  )
  const caminho = `${foto.paciente_id}/${crypto.randomUUID()}.jpg`
  const { error } = await bucket.upload(caminho, blob, { contentType: 'image/jpeg' })
  conferir(error)
  try { await gravar('clinica_fotos', { ...foto, caminho }) }
  catch (erro) { await bucket.remove([caminho]); throw erro }
}
export async function apagarFoto(foto: Foto) {
  const { error } = await bucket.remove([foto.caminho])
  conferir(error)
  await excluir('clinica_fotos', foto.id)
}
export async function anonimizar(id: string) {
  const caminhos = await chamar<string[]>('harmonize_arquivos_paciente', { p_id: id })
  if (caminhos.length) {
    const { error } = await bucket.remove(caminhos)
    conferir(error)
  }
  await chamar('harmonize_anonimizar', { p_id: id })
}
