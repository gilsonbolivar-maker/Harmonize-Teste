import { diaSemana, hhmm, hojeISO, instante, minutos, somaDias } from './datas'
import type { AgendaDados, Bloqueio, Marcacao } from '../tipos'

export function conflito(inicio: string, fim: string, dados: AgendaDados, ignorar?: string) {
  const cruza = (item: Marcacao | Bloqueio) => item.id !== ignorar && Date.parse(item.inicio) < Date.parse(fim) && Date.parse(item.fim) > Date.parse(inicio)
  const bloqueio = dados.bloqueios.find(cruza)
  if (bloqueio) return 'Horário bloqueado' + (bloqueio.motivo ? ' — ' + bloqueio.motivo : '')
  if (dados.marcacoes.some(m => m.status !== 'cancelado' && cruza(m))) return 'Já existe uma marcação nesse horário.'
  return ''
}
export function horariosLivres(dia: string, duracao: number, dados: AgendaDados, ignorar?: string) {
  const config = dados.configuracao
  const livres: string[] = []
  if (!dia || dia < hojeISO() || !config.diasAtendimento.includes(diaSemana(dia))) return livres
  const passo = Math.max(5, config.intervaloMin)
  for (let min = minutos(config.abre); min + duracao <= minutos(config.fecha); min += passo) {
    const inicio = instante(dia, hhmm(min))
    if (Date.parse(inicio) < Date.now()) continue
    if (!conflito(inicio, instante(dia, hhmm(min + duracao)), dados, ignorar)) livres.push(hhmm(min))
  }
  return livres
}
export function proximosLivres(dia: string, duracao: number, dados: AgendaDados, ignorar?: string) {
  const proximos: { dia: string; hora: string }[] = []
  for (let n = 1; n <= 14 && proximos.length < 3; n++) {
    const data = somaDias(dia < hojeISO() ? hojeISO() : dia, n)
    for (const hora of horariosLivres(data, duracao, dados, ignorar).slice(0, 3 - proximos.length)) proximos.push({ dia: data, hora })
  }
  return proximos
}
