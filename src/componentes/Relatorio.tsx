import { Vazio } from './Interface'
import { csv, reais } from '../lib/util'

export function Indicadores({ dados }: { dados: Record<string, string | number> }) {
  return <div className="grade">{Object.entries(dados).map(([n,v]) => <div className="cartao" key={n}><h3>{n}</h3><strong className="text-xl">{v}</strong></div>)}</div>
}
export function CSVTabela({ titulo, nome, dados, barra, grupo, moeda }: { titulo: string; nome: string; dados: Record<string,string | number>[]; barra?: string; grupo?: string; moeda?: string }) {
  const colunas = Object.keys(dados[0] || {})
  const maximos = new Map<string | number, number>()
  if (barra) for (const d of dados) {
    const chave = grupo ? d[grupo] : ''
    maximos.set(chave, Math.max(maximos.get(chave) || 0, Number(d[barra])))
  }
  return <div className="cartao pilha">
    <div className="linha entre"><h2>{titulo}</h2><button disabled={!dados.length} onClick={() => csv(nome,dados)}>Exportar CSV</button></div>
    {dados.length ? <div className="rolagem"><table><thead><tr>{colunas.map(c => <th key={c}>{c}</th>)}</tr></thead>
      <tbody>{dados.map((d,i) => <tr key={i}>{colunas.map(c => <td key={c}>
        {c === moeda ? reais(Number(d[c])) : typeof d[c] === 'number' ? d[c].toLocaleString('pt-BR') : d[c]}
        {c === barra && <div className="barra-relatorio" style={{width: `${(100 * Number(d[c])) / (maximos.get(grupo ? d[grupo] : '') || 1)}%`}}/>}
      </td>)}</tr>)}</tbody></table></div> : <Vazio>Sem dados neste período.</Vazio>}
  </div>
}
