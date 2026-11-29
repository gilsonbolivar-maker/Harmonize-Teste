import { hojeISO, somaDias } from './datas'
import type { Estoque, Financeiro } from '../tipos'

export const formas = {
  pix: 'Pix', dinheiro: 'Dinheiro', cartao_debito: 'Cartão de débito', cartao_credito: 'Cartão de crédito', transferencia: 'Transferência', boleto: 'Boleto'
}
export const categoriasFinanceiro = { procedimento: 'Procedimento', produto: 'Produto', aluguel: 'Aluguel', salario: 'Salário', material: 'Material', impostos: 'Impostos', outros: 'Outros' }
export const categoriasEstoque = { toxina: 'Toxina', preenchedor: 'Preenchedor', bioestimulador: 'Bioestimulador', fios: 'Fios', anestesico: 'Anestésico', descartavel: 'Descartável', odontologico: 'Odontológico', dermocosmetico: 'Dermocosmético' }
export function alertaLote(item: Estoque) {
  if (item.estoque <= 0 || !item.validade) return ''
  const hoje = hojeISO()
  if (item.validade < hoje) return 'Vencido'
  if (item.validade <= somaDias(hoje, 30)) return 'Vence em até 30 dias'
  if (item.validade <= somaDias(hoje, 60)) return 'Vence em até 60 dias'
  return ''
}
export function saldos(itens: Estoque[]) {
  const grupos = new Map<string, { item: Estoque; saldo: number }>()
  for (const item of itens) {
    const chave = JSON.stringify([item.nome, item.marca, item.categoria, item.unidade])
    const grupo = grupos.get(chave) || { item, saldo: 0 }
    if (item.estoque > 0 && (!item.validade || item.validade >= hojeISO())) grupo.saldo += Number(item.estoque)
    if (item.minimo > grupo.item.minimo) grupo.item = item
    grupos.set(chave, grupo)
  }
  return Array.from(grupos.values())
}
export function resumoFinanceiro(registros: Financeiro[]) {
  const pagos = registros.filter(f => f.status === 'pago')
  const entradas = pagos.filter(f => f.tipo === 'receita').reduce((total, f) => total + Number(f.valor), 0)
  const saidas = pagos.filter(f => f.tipo === 'despesa').reduce((total, f) => total + Number(f.valor), 0)
  const receber = registros.filter(f => f.tipo === 'receita' && f.status === 'pendente').reduce((total, f) => total + Number(f.valor), 0)
  return { entradas, saidas, saldo: entradas - saidas, receber }
}
