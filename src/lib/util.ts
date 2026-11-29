import { dataCurta, diaSemana, hojeISO, local } from './datas'
import type { Configuracao, Marcacao, Paciente, Servico } from '../tipos'

export const reais = (valor: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor)
export const digitos = (valor: string) => valor.replace(/\D/g, '')
export const busca = (valor: string) => valor.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
export function telefone(valor: string) {
  const d = digitos(valor).slice(0, 11)
  if (d.length < 3) return d.length ? '(' + d : ''
  const corte = d.length === 11 ? 7 : 6
  return '(' + d.slice(0, 2) + ') ' + d.slice(2, corte) + (d.length > corte ? '-' + d.slice(corte) : '')
}
export function idade(data: string) {
  const hoje = hojeISO()
  return Number(hoje.slice(0, 4)) - Number(data.slice(0, 4)) - Number(hoje.slice(5) < data.slice(5))
}
export const dias = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
export function mensagem(modelo: string, paciente: Paciente | undefined, config: Configuracao, marcacao?: Marcacao, servico?: Servico) {
  const quando = marcacao ? local(marcacao.inicio) : null
  const campos: Record<string, string> = {
    nome: paciente?.nome.split(' ')[0] || '',
    clinica: config.nome, endereco: config.endereco + ' — ' + config.cidade,
    procedimento: servico?.nome || 'atendimento',
    data: quando ? dataCurta(quando.data).slice(0, 5) : '',
    hora: quando?.hora || '', dia: quando ? dias[diaSemana(quando.data)].toLowerCase() : ''
  }
  return modelo.replace(/\{(\w+)\}/g, (_, campo: string) => campos[campo] ?? '')
}
export function linkWhatsApp(numero: string, texto: string) {
  const d = digitos(numero)
  return `https://wa.me/${d.length <= 11 && d ? '55' + d : d}?text=${encodeURIComponent(texto)}`
}
export function baixar(nome: string, texto: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([texto], {type: tipo}))
  const link = document.createElement('a')
  link.href = url
  link.download = nome
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function csv(nome: string, itens: object[]) {
  const chaves = [...new Set(itens.flatMap(item => Object.keys(item)))]
  const celula = (valor: unknown) => {
    const texto = valor == null ? '' : typeof valor === 'object' ? JSON.stringify(valor) : String(valor)
    const seguro = typeof valor === 'string' && /^[\s]*[=+@-]/.test(texto) ? "'" + texto : texto
    return '"' + seguro.replaceAll('"', '""') + '"'
  }
  const linhas = [chaves.map(celula).join(';'), ...itens.map(item => chaves.map(chave => celula((item as Record<string, unknown>)[chave])).join(';'))]
  baixar(nome + '.csv', '\uFEFF' + linhas.join('\r\n'), 'text/csv;charset=utf-8')
}
