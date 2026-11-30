import { useEffect, useState } from 'react'
import { erroTexto, linhas, opcional, salvarEvolucao } from '../lib/api'
import { useClinica } from '../lib/contexto'
import { dataCurta, hojeISO, local } from '../lib/datas'
import type { Estoque, Evolucao, Foto, Marcacao, Paciente, Pacote, Ponto, Uso } from '../tipos'
import { Campo, Formulario, Modal, Vazio, valor } from './Interface'
import MapaFacial, { Rosto, TotaisMapa, NovoUso, lotesValidos } from './MapaFacial'

function quandoEditado(quando?: string) {
  if (!quando) return ''
  const { data, hora } = local(quando)
  return `Editado em ${dataCurta(data)} às ${hora}`
}

export default function Evolucoes({ paciente, marcacao, itens, migrado, fotos, recarregar, mapa }: {
  paciente: Paciente; marcacao?: Marcacao; itens: Evolucao[]; migrado: boolean; fotos: Foto[]; recarregar: () => Promise<void>; mapa: boolean
}) {
  const [editando, setEditando] = useState<Evolucao | 'nova'>()
  const { dados, dentista } = useClinica()
  const existente = marcacao && itens.find(e => e.marcacao_id === marcacao.id)
  const atual = editando === 'nova' ? undefined : editando
  return <div className="pilha">
    <div className="linha entre"><h2>{mapa ? 'Mapas por atendimento' : 'Linha do tempo'}</h2>
      {dentista && <button className="primario" onClick={() => setEditando(existente || 'nova')}>
        {existente ? 'Corrigir atendimento' : mapa ? 'Registrar atendimento com mapa' : 'Registrar atendimento'}
      </button>}</div>
    {!migrado && <p className="ajuda">Modo compatível. O atendimento e o mapa são salvos no prontuário. Lotes, retornos automáticos e pacotes dependem da migração.</p>}
    {existente && <p className="ajuda">Esta marcação já tem um atendimento. Use Corrigir para editar o registro.</p>}
    {itens.filter(e => !mapa || e.pontos?.length).map(e => <details key={e.id} className="cartao">
      <summary className="cursor-pointer"><strong>{dataCurta(e.data)} · {e.servicos.map(id => dados.servicos.find(s => s.id === id)?.nome || 'Procedimento').join(', ')}</strong>
        {e.editado_em && <span className="ajuda"> · {quandoEditado(e.editado_em)}</span>}</summary>
      <div className="pilha mt-3">
        {Object.entries({ Região: e.regiao, Técnica: e.tecnica, Anestesia: e.anestesia, Intercorrências: e.intercorrencias, Orientações: e.orientacoes, Evolução: e.notas }).map(([chave, texto]) => texto && <p key={chave}><strong>{chave}</strong> · {texto}</p>)}
        {[...(e.usos || []), ...(e.pontos || []).map(p => p.uso)].map((u,i) => <p key={i}>{u.produto} · {u.lote && `lote ${u.lote} · `}{u.validade && `validade ${dataCurta(u.validade)} · `}{u.consumo} {u.unidade}</p>)}
        {!!e.pontos?.length && <><Rosto pontos={e.pontos}/><TotaisMapa pontos={e.pontos}/>
          {e.pontos.map((p,i) => <p className="ajuda" key={i}>{i+1} · {p.tipo} · {p.regiao} · {[p.tecnica,p.plano,p.diluicao].filter(Boolean).join(' · ')}</p>)}</>}
        {dentista && <button type="button" onClick={() => setEditando(e)}>Corrigir este atendimento</button>}
      </div>
    </details>)}
    {!itens.some(e => !mapa || e.pontos?.length) && <Vazio>{mapa ? 'Nenhum mapa de atendimento.' : 'Nenhum atendimento registrado.'}</Vazio>}
    {editando && <Editar id={atual?.id || crypto.randomUUID()} paciente={paciente} marcacao={marcacao} inicial={atual}
      anteriores={itens.find(e => e.id !== atual?.id && e.pontos?.length)?.pontos || []} migrado={migrado}
      foto={fotos.find(f => f.angulo === 'frontal')?.url} mapa={mapa || !!atual?.pontos?.length}
      fechar={() => setEditando(undefined)} concluir={async () => { setEditando(undefined); await recarregar() }}/>}
  </div>
}
function Editar({ id, paciente, marcacao, inicial, anteriores, foto, mapa, migrado, fechar, concluir }: {
  id: string; paciente: Paciente; marcacao?: Marcacao; inicial?: Evolucao; anteriores: Ponto[]; foto?: string; mapa: boolean; migrado: boolean; fechar: () => void; concluir: () => Promise<void>
}) {
  const { dados, avisar, online, dentista } = useClinica()
  const [estoque, setEstoque] = useState<Estoque[]>([])
  const [pacotes, setPacotes] = useState<Pacote[]>([])
  const [erro, setErro] = useState('')
  const [servicos, setServicos] = useState<number[]>(inicial?.servicos.length ? inicial.servicos : marcacao?.servico_id ? [marcacao.servico_id] : [])
  const [usos, setUsos] = useState<Uso[]>(inicial?.usos || [])
  const [pontos, setPontos] = useState<Ponto[]>(inicial?.pontos || [])
  const [mostrarMapa, setMostrarMapa] = useState(true)
  const corrigir = !!inicial
  useEffect(() => {
    if (!online || !migrado) return
    let vivo = true
    Promise.all([linhas<Estoque>('clinica_estoque'), opcional(linhas<Pacote>('clinica_pacotes', { por: ['paciente_id', paciente.id] }))])
      .then(([e,p]) => { if (vivo) { setEstoque(e); setPacotes(p || []) } })
      .catch(f => { if (vivo) setErro(erroTexto(f)) })
    return () => { vivo = false }
  }, [online, migrado, paciente.id])
  const lotes = lotesValidos(estoque)
  return <Modal titulo={corrigir ? 'Corrigir atendimento' : 'Registrar atendimento'} fechar={fechar}><Formulario rotulo={corrigir ? 'Salvar correção' : 'Salvar'} salvar={async f => {
    if (!dentista) throw new Error('Sem permissão para esta ação.')
    if (!online) throw new Error('Conecte-se para salvar o atendimento.')
    if (!servicos.length) throw new Error('Selecione ao menos um procedimento.')
    if (mapa && !pontos.length) throw new Error('Adicione ao menos um ponto ao mapa.')
    const data = valor(f, 'data')
    if (migrado) {
      const totais = new Map<string, number>()
      for (const uso of [...usos, ...pontos.map(p => p.uso)]) {
        if (!uso.estoque_id) continue
        const lote = lotes.find(e => e.id === uso.estoque_id)
        if (!lote || !lote.validade || lote.validade < data) throw new Error('Há um lote vencido ou indisponível.')
        const total = (totais.get(lote.id) || 0) + uso.quantidade
        if (total > lote.estoque) throw new Error('Saldo insuficiente para o lote ' + lote.lote + '.')
        totais.set(lote.id, total)
      }
    }
    await salvarEvolucao({
      id, paciente_id: paciente.id, marcacao_id: inicial?.marcacao_id ?? marcacao?.id ?? null, data, servicos, usos, pontos,
      regiao: valor(f, 'regiao'), tecnica: valor(f, 'tecnica'), anestesia: valor(f, 'anestesia'),
      intercorrencias: valor(f, 'intercorrencias'), orientacoes: valor(f, 'orientacoes'), notas: valor(f, 'notas'),
      pacote_id: migrado ? (valor(f, 'pacote') || null) : (inicial?.pacote_id || null),
      editado_em: inicial?.editado_em
    }, migrado, corrigir)
    avisar(corrigir ? 'Atendimento corrigido.' : 'Atendimento registrado.')
    await concluir()
  }}>
    {erro && <p className="aviso">{erro}</p>}
    {corrigir && inicial?.editado_em && <p className="ajuda">{quandoEditado(inicial.editado_em)}</p>}
    <Campo nome="Data"><input type="date" name="data" max={hojeISO()} defaultValue={inicial?.data || (marcacao ? local(marcacao.inicio).data : hojeISO())} required/></Campo>
    <Campo nome="Adicionar procedimento"><select value="" onChange={e => setServicos([...new Set([...servicos, Number(e.target.value)])])}>
      <option value="">Selecionar procedimento</option>{dados.servicos.filter(s => s.ativo && !servicos.includes(s.id)).map(s => <option value={s.id} key={s.id}>{s.nome}</option>)}
    </select></Campo>
    {servicos.map(sid => <div className="linha entre" key={sid}><span>{dados.servicos.find(s => s.id === sid)?.nome || sid}</span><button type="button" disabled={sid === (inicial ? undefined : marcacao?.servico_id)} onClick={() => setServicos(servicos.filter(s => s !== sid))}>Remover</button></div>)}
    {migrado && <Campo nome="Sessão de pacote"><select name="pacote" defaultValue={inicial?.pacote_id || ''}><option value="">Sem pacote</option>
      {pacotes.filter(p => (p.usadas < p.sessoes || p.id === inicial?.pacote_id) && servicos.includes(p.servico_id)).map(p => <option value={p.id} key={p.id}>{dados.servicos.find(s => s.id === p.servico_id)?.nome} · {p.sessoes - p.usadas} restantes</option>)}</select></Campo>}
    <div className="grade">
      <Campo nome="Região"><input name="regiao" defaultValue={inicial?.regiao}/></Campo><Campo nome="Técnica (agulha/cânula, calibre, profundidade)"><input name="tecnica" defaultValue={inicial?.tecnica}/></Campo>
      <Campo nome="Anestesia"><input name="anestesia" defaultValue={inicial?.anestesia}/></Campo><Campo nome="Intercorrências"><input name="intercorrencias" defaultValue={inicial?.intercorrencias}/></Campo>
      <Campo nome="Orientações dadas"><textarea name="orientacoes" defaultValue={inicial?.orientacoes}/></Campo><Campo nome="Evolução e observações"><textarea name="notas" defaultValue={inicial?.notas}/></Campo>
    </div>
    {migrado && <>
      <details className="cartao" open={!!usos.length}><summary>Produtos usados</summary><NovoUso lotes={lotes} adicionar={u => setUsos([...usos, u])}/></details>
      {usos.map((u,i) => <div className="linha entre" key={i}><span>{u.produto} · {u.lote} · {u.consumo} {u.unidade}</span><button type="button" onClick={() => setUsos(usos.filter((_,n) => n !== i))}>Remover</button></div>)}
    </>}
    <div className="linha entre">
      <h3>Mapa facial</h3>
      <button type="button" className={mostrarMapa ? '' : 'primario'} onClick={() => setMostrarMapa(v => !v)}>{mostrarMapa ? 'Ocultar mapa' : 'Mapa facial'}</button>
    </div>
    {mostrarMapa && <MapaFacial pontos={pontos} setPontos={setPontos} lotes={lotes} anteriores={anteriores} foto={foto} livre={!migrado}/>}
  </Formulario></Modal>
}
