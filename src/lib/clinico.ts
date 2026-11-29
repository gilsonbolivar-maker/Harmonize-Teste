import type { Complemento, Ponto, Prontuario, ResumoAnamnese, Servico } from '../tipos'

export const perguntas = [
  ['alergias', 'Outras alergias ou alergias registradas anteriormente'],
  ['alergiaMedicamentos', 'Alergia a medicamentos'], ['alergiaAnestesicos', 'Alergia a anestésicos'],
  ['alergiaLatex', 'Alergia a látex'], ['alergiaAcido', 'Alergia a ácido hialurônico'],
  ['alergiaLidocaina', 'Alergia a lidocaína'], ['alergiaAlbumina', 'Alergia a albumina ou ovo'],
  ['medicamentos', 'Medicamentos em uso'], ['anticoagulantes', 'Anticoagulantes ou antiagregantes (AAS, varfarina, clopidogrel)'],
  ['antiinflamatorios', 'Anti-inflamatórios'], ['isotretinoina', 'Isotretinoína nos últimos seis meses'], ['corticoides', 'Corticoides'],
  ['gestacao', 'Gestante ou amamentando'], ['herpes', 'Herpes labial'], ['autoimune', 'Doença autoimune'],
  ['diabetes', 'Diabetes'], ['hipertensao', 'Hipertensão'], ['coagulacao', 'Distúrbio de coagulação'],
  ['neuromuscular', 'Doença neuromuscular, como miastenia gravis'], ['pele', 'Doença de pele ativa na área'],
  ['queloide', 'Tendência a queloide'], ['anteriores', 'Toxina, preenchedor, fios, bioestimulador ou cirurgia anteriores (data e intercorrências)'],
  ['implantes', 'Implantes ou próteses dentárias'], ['odontologico', 'Tratamento odontológico em curso'],
  ['tabagismo', 'Tabagismo'], ['alcool', 'Consumo de álcool'],
] as const

export function anamneseDe(dados: Prontuario): ResumoAnamnese {
  if (dados.anamnese) return dados.anamnese
  const antiga = dados.anamnesis || {}
  const texto = (v: unknown) => typeof v === 'string' ? v : Array.isArray(v) ? v.filter(i => typeof i === 'string').join(', ') : ''
  const respostas = Object.fromEntries(Object.entries({
    alergias: antiga.allergies, medicamentos: antiga.medicationsInUse, gestacao: antiga.pregnantOrLactating,
    herpes: antiga.herpesHistory, queloide: antiga.keloidTendency, tabagismo: antiga.smoker, anteriores: antiga.priorTreatments,
    alcool: antiga.alcoholFrequency === 'Nunca' ? false : antiga.alcoholFrequency
  }).map(([chave, v]) => [chave, { sim: v === true || !!texto(v), detalhe: texto(v) }]))
  return { data: '', respostas, fitzpatrick: texto(antiga.fitzpatrick), queixa: texto(antiga.mainConcerns),
    expectativas: texto(antiga.aestheticGoals), evitar: '', sol: texto(antiga.sunExposure) }
}
export function alertas(dados: Prontuario) {
  const { respostas } = anamneseDe(dados)
  const antiga = dados.anamnese ? '' : JSON.stringify([dados.anamnesis?.chronicDiseases, dados.anamnesis?.medicationsInUse])
  const tem = (chave: string, padrao?: RegExp) => respostas[chave]?.sim || (!!padrao && padrao.test(antiga))
  return [
    (tem('alergias') || Object.keys(respostas).some(chave => chave.startsWith('alergia') && tem(chave))) && 'Alergia',
    tem('anticoagulantes', /anticoagulante|varfarina|clopidogrel|\bAAS\b/i) && 'Anticoagulante / antiagregante',
    tem('gestacao') && 'Gestação / amamentação',
    tem('herpes') && 'Herpes labial — avaliar profilaxia antes de procedimento labial',
    tem('autoimune', /autoimun/i) && 'Doença autoimune',
    tem('neuromuscular', /neuromuscular|miastenia/i) && 'Doença neuromuscular',
    tem('isotretinoina', /isotretino[ií]na/i) && 'Isotretinoína'
  ].filter((alerta): alerta is string => Boolean(alerta))
}
export function complemento(servico: Servico | undefined, dados: Complemento[] = []): Complemento | undefined {
  if (!servico) return undefined
  const salvo = dados.find(c => c.servico_id === servico.id)
  if (salvo) return salvo
  const nome = servico.nome.toLowerCase()
  const [revisao, manutencao] = /toxina|botox/.test(nome) ? [15, 120] :
    /preenchimento|rinomodela/.test(nome) ? [21, 300] :
    /bioestimulador/.test(nome) ? [45, 0] : /fios/.test(nome) ? [15, 0] :
    servico.area === 'Odontologia' && /limpeza|profilaxia/.test(nome) ? [0, 180] : [0, 0]
  return { servico_id: servico.id, preco: 0, revisao, manutencao, termo: modeloTermo(servico), orientacoes: '' }
}

function modeloTermo(servico: Servico) {
  const nome = servico.nome.toLowerCase()
  const grupo = servico.area === 'Odontologia' ? 'Procedimento odontológico' :
    /toxina|botox/.test(nome) ? 'Toxina botulínica' :
    /preenchimento|rinomodela/.test(nome) ? 'Preenchimento com ácido hialurônico' :
    /bioestimulador/.test(nome) ? 'Bioestimulador' :
    /fios/.test(nome) ? 'Fios' : /skinbooster/.test(nome) ? 'Skinbooster' : 'Procedimento estético'
  return [
    `Consentimento informado · ${grupo}`, `Eu, {nome}, CPF {cpf}, recebi explicações sobre ${servico.nome}.`,
    'Objetivo e benefício esperado: [descrever].', 'Riscos e intercorrências discutidos: [descrever].',
    'Alternativas e consequências de adiar ou recusar: [descrever].',
    'Cuidados, acompanhamento e canal de contato: [descrever].',
    'Pude fazer perguntas, recebi as respostas e autorizo o procedimento descrito.'
  ].join('\n\n')
}

export function pontosLegados(dados: unknown): Ponto[] {
  if (!Array.isArray(dados)) return []
  const tipos: Record<string,string> = {
    botox: 'Toxina botulínica', acido_hialuronico: 'Preenchedor (ácido hialurônico)',
    bioestimulador: 'Bioestimulador', fios_pdo: 'Fios', enzima: 'Enzima'
  }
  return dados.flatMap(p => {
    if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') return []
    return [{
      x: p.x * 3, y: p.y * 3.6, tipo: tipos[p.productType] || p.productType || 'Produto',
      regiao: p.label || p.zone || '', tecnica: p.tool || '', plano: p.depth || '', diluicao: '',
      uso: { estoque_id: '', produto: p.productName || '', lote: p.lotNumber || '', validade: '',
        quantidade: 0, consumo: Number(p.doseValue) || 0, unidade: p.doseUnit || 'un' }
    }]
  })
}
