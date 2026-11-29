import { useEffect, useState } from 'react'
import { CSVTabela, Indicadores } from '../componentes/Relatorio'
import { Campo, Titulo, Vazio } from '../componentes/Interface'
import { AVISO_MIGRACAO, erroTexto, linhas, opcional } from '../lib/api'
import { useClinica } from '../lib/contexto'
import { dataCurta, hojeISO, local, somaDias } from '../lib/datas'
import { resumoFinanceiro } from '../lib/operacao'
import { reais } from '../lib/util'
import type { Evolucao, Financeiro, Marcacao, Paciente, Retorno } from '../tipos'

function mes(delta: number) {
  const [ano, m] = hojeISO().slice(0,7).split('-').map(Number)
  const inicio = new Date(Date.UTC(ano, m - 1 + delta, 1)).toISOString().slice(0,10)
  const fim = somaDias(new Date(Date.UTC(ano, m + delta, 1)).toISOString().slice(0,10), -1)
  return { inicio, fim }
}
export default function Relatorios() {
  const { dados, online } = useClinica()
  const [filtro, setFiltro] = useState('atual')
  const [periodo, setPeriodo] = useState(() => mes(0))
  const [base, setBase] = useState<{ marcacoes: Marcacao[]; financeiro: Financeiro[]; evolucoes: Evolucao[] | null; pacientes: Paciente[]; retornos: Retorno[] | null }>()
  const [erro, setErro] = useState('')
  useEffect(() => {
    if (!online) return
    let viva = true
    Promise.all([
      linhas<Marcacao>('clinica_marcacoes', { campos: 'id,paciente_id,servico_id,inicio,status', ordem: 'id' }),
      linhas<Financeiro>('clinica_financeiro', { ordem: 'id' }), opcional(linhas<Evolucao>('clinica_evolucoes', { ordem: 'id' })),
      linhas<Paciente>('clinica_pacientes', { campos: 'id,nome,criado_em', ordem: 'id' }),
      opcional(linhas<Retorno>('clinica_retornos', { ordem: 'id' }))
    ]).then(([marcacoes, financeiro, evolucoes, pacientes, retornos]) => {
      if (viva) { setBase({ marcacoes, financeiro, evolucoes, pacientes, retornos }); setErro('') }
    }).catch(e => { if (viva) setErro(erroTexto(e)) })
    return () => { viva = false }
  }, [online])
  const dentro = (data: string) => data >= periodo.inicio && data <= periodo.fim
  const marcacoes = base?.marcacoes.filter(m => dentro(local(m.inicio).data)) || []
  const atendidos = marcacoes.filter(m => m.status === 'atendido')
  const visitas = base?.evolucoes?.filter(e => dentro(e.data)) || []
  const vinculados = new Set(base?.evolucoes?.map(e => e.marcacao_id) || [])
  const atendimentos = [...atendidos.filter(m => !vinculados.has(m.id)).map(m => m.servico_id == null ? [] : [m.servico_id]), ...visitas.map(e => e.servicos)]
  const procedimentos = dados.servicos.map(s => ({ Procedimento: s.nome, Área: s.area, Realizados: atendimentos.filter(ids => ids.includes(s.id)).length })).filter(r => r.Realizados)
  const areas = ['Estética','Odontologia'].map(a => ({ Área: a, Realizados: atendimentos.filter(ids => ids.some(id => dados.servicos.find(s => s.id === id)?.area === a)).length }))
  const produtos = new Map<string, { Produto: string; Unidade: string; Consumo: number }>()
  for (const e of visitas) for (const u of [...e.usos, ...e.pontos.map(p => p.uso)]) {
    const chave = JSON.stringify([u.produto,u.unidade])
    const item = produtos.get(chave) || { Produto: u.produto, Unidade: u.unidade, Consumo: 0 }
    item.Consumo += Number(u.consumo)
    produtos.set(chave,item)
  }
  const consumo = Array.from(produtos.values()).sort((a,b) => b.Consumo - a.Consumo).map(p => ({ ...p, Consumo: +p.Consumo.toFixed(3) }))
  const novos = base?.pacientes.filter(p => p.criado_em && dentro(p.criado_em.length > 10 ? local(p.criado_em).data : p.criado_em)) || []
  const retornos = base?.retornos?.filter(r => ['pendente','contatado'].includes(r.status) && dentro(r.data)) || []
  const f = resumoFinanceiro(base?.financeiro.filter(x => dentro(x.data)) || [])
  const faltas = marcacoes.filter(m => m.status === 'faltou').length, cancelados = marcacoes.filter(m => m.status === 'cancelado').length
  const percentual = (n: number) => new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 }).format(marcacoes.length ? n / marcacoes.length : 0)
  const financeiro = { Faturamento: f.entradas, Despesas: f.saidas, Saldo: f.saldo, 'Ticket médio': atendimentos.length ? f.entradas / atendimentos.length : 0 }
  return <>
    <Titulo titulo="Relatórios" texto="Atendimentos, resultados financeiros e consumo."/>
    <div className="grade mb-3">
      <Campo nome="Período"><select value={filtro} onChange={e => { setFiltro(e.target.value); if (e.target.value !== 'custom') setPeriodo(mes(e.target.value === 'anterior' ? -1 : 0)) }}>
        <option value="atual">Este mês</option><option value="anterior">Mês anterior</option><option value="custom">Personalizado</option></select></Campo>
      <Campo nome="De"><input type="date" value={periodo.inicio} disabled={filtro !== 'custom'} onChange={e => { if (e.target.value) setPeriodo({ ...periodo, inicio: e.target.value }) }}/></Campo>
      <Campo nome="Até"><input type="date" value={periodo.fim} disabled={filtro !== 'custom'} onChange={e => { if (e.target.value) setPeriodo({ ...periodo, fim: e.target.value }) }}/></Campo>
    </div>
    {erro && <p className="aviso">{erro}</p>}
    {!online && <p className="aviso">Conecte-se para consultar os relatórios.</p>}
    {online && !base && !erro && <Vazio>Carregando relatórios…</Vazio>}
    {periodo.inicio > periodo.fim && <p className="aviso">A data inicial deve ser anterior à data final.</p>}
    {base && online && periodo.inicio <= periodo.fim && <div className="pilha">
      {(!base.evolucoes || !base.retornos) && <p className="ajuda">Evoluções e retornos · {AVISO_MIGRACAO}</p>}
      <Indicadores dados={{ Realizados: atendimentos.length, 'Taxa de faltas': percentual(faltas), 'Taxa de cancelamentos': percentual(cancelados), 'Pacientes novos': novos.length, 'Retornos pendentes': retornos.length }}/>
      <Indicadores dados={Object.fromEntries(Object.entries(financeiro).map(([k,v]) => [k,reais(v)]))}/>
      <CSVTabela titulo="Atendimentos por procedimento" nome="procedimentos" dados={procedimentos} barra="Realizados"/>
      <CSVTabela titulo="Atendimentos por área" nome="areas" dados={areas} barra="Realizados"/>
      <CSVTabela titulo="Situação da agenda" nome="situacao-agenda" dados={[
        { Status: 'Faltou', Total: faltas, Taxa: percentual(faltas) }, { Status: 'Cancelado', Total: cancelados, Taxa: percentual(cancelados) }
      ]}/>
      <CSVTabela titulo="Financeiro" nome="resumo-financeiro" dados={Object.entries(financeiro).map(([Indicador, Valor]) => ({ Indicador, Valor }))} moeda="Valor"/>
      <CSVTabela titulo="Produtos mais usados" nome="consumo" dados={consumo} barra="Consumo" grupo="Unidade"/>
      <CSVTabela titulo="Novos pacientes" nome="pacientes-novos" dados={novos.map(p => ({ Paciente: p.nome, Cadastro: dataCurta(p.criado_em!.slice(0,10)) }))}/>
      <CSVTabela titulo="Retornos pendentes" nome="retornos-pendentes" dados={retornos.map(r => ({ Paciente: dados.pacientes.find(p => p.id === r.paciente_id)?.nome || 'Paciente', Data: dataCurta(r.data), Tipo: r.tipo === 'revisao' ? 'Revisão' : 'Manutenção' }))}/>
    </div>}
  </>
}
