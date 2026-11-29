import { useState } from 'react'
import { Download } from 'lucide-react'
import { Campo, Formulario, Titulo, numero, valor } from '../componentes/Interface'
import { AVISO_MIGRACAO, erroTexto, linhas, listarEvolucoes, opcional, substituir } from '../lib/api'
import { useClinica } from '../lib/contexto'
import { hojeISO } from '../lib/datas'
import { baixar, csv, dias, telefone } from '../lib/util'
import type { Configuracao } from '../tipos'

const tabelas = [
  ['Pacientes','clinica_pacientes'], ['Agenda','clinica_marcacoes'], ['Atendimentos','clinica_evolucoes'], ['Estoque','clinica_estoque'], ['Financeiro','clinica_financeiro']
] as const
const extras = ['clinica_prontuarios','clinica_bloqueios','clinica_servicos','clinica_catalogo','clinica_configuracao','clinica_vinculos_agenda','clinica_mapas_faciais',
  'clinica_equipe','clinica_fotos','clinica_termos','clinica_lotes_uso','clinica_retornos','clinica_pacotes','clinica_pagamentos','clinica_anonimizacoes']
export default function Configuracoes() {
  const { dados, online, avisar, atualizar } = useClinica()
  const [ocupado, setOcupado] = useState(false)
  const c = dados.configuracao
  const [whats, setWhats] = useState(telefone(c.whatsapp))
  async function exportar(tabela?: string) {
    if (ocupado) return
    setOcupado(true)
    try {
      if (tabela === 'clinica_evolucoes') csv('evolucoes', await listarEvolucoes())
      else if (tabela) csv(tabela.replace('clinica_',''), await linhas(tabela, { ordem: 'id' }))
      else {
        const resultados: Record<string, object[] | null> = {}
        for (const nome of [...tabelas.map(([,t]) => t), ...extras]) {
          resultados[nome] = await opcional(linhas(nome, nome === 'clinica_equipe' ? { campos: 'email,nome,papel', ordem: 'email' } : undefined))
        }
        baixar('harmonize-backup-' + hojeISO() + '.json', JSON.stringify({ gerado_em: new Date().toISOString(), tabelas: resultados }, null, 2), 'application/json')
      }
      avisar('Arquivo exportado.')
    } catch (e) { avisar(erroTexto(e)) } finally { setOcupado(false) }
  }
  return <>
    <Titulo titulo="Configurações" texto="Clínica, funcionamento e exportação."/>
    {!online && <p className="aviso">Conecte-se para alterar as configurações e exportar.</p>}
    {!dados.migracao && <p className="aviso mb-3">{AVISO_MIGRACAO} As configurações padrão ficam em src/lib/config.ts.</p>}
    {online && dados.migracao && <div className="cartao mb-3"><Formulario salvar={async f => {
      const diasAtendimento = f.getAll('dia').map(Number)
      if (!diasAtendimento.length) throw new Error('Selecione ao menos um dia de atendimento.')
      const abre = valor(f,'abre'), fecha = valor(f,'fecha')
      if (abre >= fecha) throw new Error('Informe um horário de fechamento posterior à abertura.')
      const config: Configuracao = {
        nome: valor(f,'nome'), endereco: valor(f,'endereco'), cidade: valor(f,'cidade'), whatsapp: whats,
        instagram: valor(f,'instagram'), registro: valor(f,'registro'), abre, fecha, diasAtendimento,
        intervaloMin: numero(f,'intervalo'), confirmacao: valor(f,'confirmacao'), lembrete: valor(f,'lembrete')
      }
      await substituir('clinica_configuracao', { id: 1, dados: config })
      await atualizar(); avisar('Configurações salvas.')
    }}>
      <h2>Dados da clínica</h2>
      <div className="grade">
        <Campo nome="Nome"><input name="nome" required defaultValue={c.nome}/></Campo>
        <Campo nome="Endereço"><input name="endereco" required defaultValue={c.endereco}/></Campo>
        <Campo nome="Cidade / UF"><input name="cidade" required defaultValue={c.cidade}/></Campo>
        <Campo nome="WhatsApp"><input type="tel" value={whats} onChange={e => setWhats(telefone(e.target.value))}/></Campo>
        <Campo nome="Instagram"><input name="instagram" defaultValue={c.instagram}/></Campo>
        <Campo nome="Registro CRO"><input name="registro" defaultValue={c.registro}/></Campo>
      </div>
      <h2>Expediente</h2>
      <div className="linha">{dias.map((dia,i) => <label key={dia} className="linha py-2 pr-3"><input type="checkbox" name="dia" value={i} defaultChecked={c.diasAtendimento.includes(i)}/>{dia}</label>)}</div>
      <div className="grade">
        <Campo nome="Abertura"><input type="time" name="abre" defaultValue={c.abre} required/></Campo>
        <Campo nome="Fechamento"><input type="time" name="fecha" defaultValue={c.fecha} required/></Campo>
        <Campo nome="Intervalo entre horários (min)"><input type="number" min="5" max="120" name="intervalo" defaultValue={c.intervaloMin} required/></Campo>
      </div>
      <h2>Mensagens do WhatsApp</h2>
      <p className="ajuda">{'{nome}, {clinica}, {procedimento}, {data}, {dia}, {hora}, {endereco}'}</p>
      <Campo nome="Confirmação"><textarea name="confirmacao" required defaultValue={c.confirmacao}/></Campo>
      <Campo nome="Lembrete de retorno"><textarea name="lembrete" required defaultValue={c.lembrete}/></Campo>
    </Formulario></div>}
    <div className="cartao pilha">
      <h2>Backup e exportação</h2>
      <div className="linha">{tabelas.map(([nome,t]) => <button disabled={!online || ocupado} key={t} onClick={() => void exportar(t)}><Download size={16}/>{nome} · CSV</button>)}</div>
      <div className="linha"><button className="secundario" disabled={!online || ocupado} onClick={() => void exportar()}><Download size={16}/> Backup completo · JSON</button>
      <span className="ajuda">Os arquivos das fotos ficam no armazenamento privado da clínica.</span></div>
    </div>
  </>
}
