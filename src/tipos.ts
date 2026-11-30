export type Area = 'Estética' | 'Odontologia'
export type Status = 'marcado' | 'confirmado' | 'atendido' | 'faltou' | 'cancelado'
export interface Equipe { email: string; nome: string; papel: 'dentista' | 'assistente' }
export interface Paciente { id: string; nome: string; telefone: string | null; nascimento: string | null; observacoes?: string; em_tratamento?: boolean; criado_em?: string }
export interface Servico { id: number; nome: string; area: Area; duracao_min: number; ativo: boolean }
export interface Complemento { servico_id: number; preco: number; revisao: number; manutencao: number; termo: string; orientacoes: string }
export interface Marcacao { id: string; paciente_id: string; servico_id: number | null; inicio: string; fim: string; observacao: string | null; status: Status }
export interface Bloqueio { id: string; inicio: string; fim: string; motivo: string }
export interface Vinculo { id: string; original_id?: string; retorno_id?: string; motivo_cancelamento?: string }
export interface Horario { abre: string; fecha: string; intervaloMin: number; diasAtendimento: number[] }
export interface Configuracao extends Horario { nome: string; endereco: string; cidade: string; whatsapp: string; instagram: string; registro: string; confirmacao: string; lembrete: string }
export interface AgendaDados { pacientes: Paciente[]; marcacoes: Marcacao[]; servicos: Servico[]; bloqueios: Bloqueio[]; vinculos: Vinculo[]; configuracao: Configuracao; migracao: boolean }
export interface Resposta { sim: boolean; detalhe: string }
export interface Prontuario {
  cpf?: string; email?: string; gender?: string; address?: string; city?: string
  origem?: string; generalNotes?: string; consentSigned?: boolean; consentimento_em?: string
  termos_compat?: Termo[]; evolucoes_compat?: Evolucao[]
  anamnesis?: Record<string, unknown>; anamnese?: ResumoAnamnese; historico?: ResumoAnamnese[]
}
export interface ResumoAnamnese {
  data: string; respostas: Record<string, Resposta>; fitzpatrick: string
  queixa: string; expectativas: string; evitar: string; sol: string
}
export interface Estoque { id: string; nome: string; marca: string; categoria: string; estoque: number; minimo: number; unidade: string; custo: number | null; lote: string; validade: string | null; registro_anvisa: string | null }
export interface Uso { estoque_id: string; produto: string; lote: string; validade: string; quantidade: number; consumo: number; unidade: string }
export interface Ponto { x: number; y: number; tipo: string; regiao: string; tecnica: string; plano: string; diluicao: string; uso: Uso }
export interface Evolucao {
  id: string; paciente_id: string; marcacao_id: string | null; data: string
  servicos: number[]; regiao: string; tecnica: string; anestesia: string; intercorrencias: string
  orientacoes: string; notas: string; usos: Uso[]; pontos: Ponto[]; pacote_id: string | null
  editado_em?: string
}
export interface Termo { id: string; paciente_id: string; servico_id: number | null; tipo: string; texto: string; assinatura: string; criado_em: string }
export interface Foto { id: string; paciente_id: string; caminho: string; tipo: string; angulo: string; data: string; observacao: string | null; marcacao_id: string | null; url?: string }
export interface Retorno { id: string; paciente_id: string; servico_id: number; evolucao_id: string | null; marcacao_id: string | null; data: string; tipo: string; status: string }
export interface Financeiro { id: string; tipo: 'receita' | 'despesa'; categoria: string; descricao: string; valor: number; data: string; forma: string; status: 'pago' | 'pendente'; paciente_id: string | null }
export interface Pacote { id: string; paciente_id: string; servico_id: number; sessoes: number; usadas: number; valor: number; forma: string }
export interface Movimento { id: string; estoque_id: string; evolucao_id: string | null; quantidade: number; motivo: string; fornecedor: string | null; criado_em: string; lote: string; validade: string | null; produto: string }

export interface Solicitacao {
  id: string
  nome: string
  telefone: string
  servico_id: number
  procedimento: string
  inicio: string
  fim: string
  observacao: string | null
  status: 'pendente' | 'confirmada' | 'recusada' | 'expirada'
  motivo_recusa: string | null
  criado_em: string
  decidido_em: string | null
}
