import { useState } from 'react'
import { salvarTermo } from '../lib/api'
import { complemento } from '../lib/clinico'
import { useClinica } from '../lib/contexto'
import { dataCurta, local } from '../lib/datas'
import type { Complemento, Paciente, Prontuario, Termo } from '../tipos'
import Assinatura from './Assinatura'
import { Campo, Documento, Formulario, Modal, Vazio, valor } from './Interface'

export const tiposImagem: Record<string, string> = { imagem_clinica: 'Uso de imagem no prontuário', imagem_divulgacao: 'Uso de imagem para divulgação' }
const modelosImagem: Record<string, string> = {
  imagem_clinica: 'Eu, {nome}, CPF {cpf}, autorizo a captura de imagens para acompanhamento e registro no meu prontuário clínico, com acesso restrito e armazenamento protegido.',
  imagem_divulgacao: 'Eu, {nome}, CPF {cpf}, autorizo separadamente o uso das imagens clínicas para divulgação nas condições descritas neste documento. Finalidade, canais, prazo e condições de revogação: [descrever].'
}
export default function Termos({ paciente, ficha, itens, migrado, catalogo, recarregar }: { paciente: Paciente; ficha: Prontuario; itens: Termo[]; migrado: boolean; catalogo: Complemento[]; recarregar: () => Promise<void> }) {
  const { dados, online, avisar } = useClinica()
  const [id, setId] = useState('')
  const [abrir, setAbrir] = useState(false)
  const [ver, setVer] = useState<Termo>()
  const [escolha, setEscolha] = useState('')
  const [assinatura, assinar] = useState('')
  const [texto, setTexto] = useState('')
  const rotulo = (t: Termo) => tiposImagem[t.tipo] || dados.servicos.find(s => s.id === t.servico_id)?.nome || 'Consentimento de procedimento'
  function escolher(chave: string) {
    setEscolha(chave)
    assinar('')
    const modelo = modelosImagem[chave] || complemento(dados.servicos.find(s => s.id === Number(chave)), catalogo)?.termo || ''
    setTexto(modelo.replace(/\{nome\}/g, paciente.nome).replace(/\{cpf\}/g, ficha.cpf || 'não informado'))
  }
  return <div className="pilha">
    <div className="linha entre"><h2>Termos assinados</h2><button className="primario" onClick={() => { escolher(''); setId(crypto.randomUUID()); setAbrir(true) }}>Colher assinatura</button></div>
    {!migrado && <p className="ajuda">Modo compatível. A assinatura será salva no prontuário.</p>}
    {itens.length === 0 && <Vazio>Nenhum termo assinado.</Vazio>}
    {itens.map(t => <div className="cartao linha entre" key={t.id}><div><strong>{rotulo(t)}</strong><p className="ajuda">{dataCurta(local(t.criado_em).data)} · {local(t.criado_em).hora}</p></div><button onClick={() => setVer(t)}>Abrir termo</button></div>)}
    {abrir && <Modal titulo="Termo de consentimento" fechar={() => setAbrir(false)}><Formulario mensagem={online ? undefined : 'Conecte-se para enviar a assinatura.'} salvar={async f => {
      if (!online) throw new Error('Conecte-se para salvar a assinatura. O termo permanece aberto.')
      if (!escolha || !valor(f, 'texto') || !assinatura) throw new Error('Preencha o termo e colha a assinatura.')
      if (/\[descrever\]/i.test(texto)) throw new Error('Preencha as informações do modelo antes de colher a assinatura.')
      const imagem = escolha.startsWith('imagem_')
      await salvarTermo({ id, criado_em: new Date().toISOString(), paciente_id: paciente.id, servico_id: imagem ? null : Number(escolha), tipo: imagem ? escolha : 'procedimento', texto: valor(f, 'texto'), assinatura }, migrado)
      setAbrir(false); avisar('Termo salvo.'); await recarregar()
    }}>
      <Campo nome="Tipo de termo"><select value={escolha} onChange={e => escolher(e.target.value)} required><option value="">Escolher</option>
        {Object.entries(tiposImagem).map(([v,n]) => <option value={v} key={v}>{n}</option>)}
        <optgroup label="Procedimentos">{dados.servicos.map(s => <option value={s.id} key={s.id}>{s.nome}</option>)}</optgroup>
      </select></Campo>
      {escolha && <>
        {!texto && <p className="aviso">Defina o modelo de termo no catálogo ou preencha o texto abaixo.</p>}
        <p className="ajuda">{paciente.nome} · CPF {ficha.cpf || 'não informado'}</p>
        <Campo nome="Texto a assinar"><textarea rows={8} name="texto" required value={texto} onChange={e => { setTexto(e.target.value); assinar('') }}/></Campo>
        <h3>Assinatura do paciente</h3>
        <Assinatura key={escolha + texto} alterar={assinar}/>
      </>}
    </Formulario></Modal>}
    {ver && <Modal titulo={rotulo(ver)} fechar={() => setVer(undefined)}>
      <Documento>
        <h2>{dados.configuracao.nome} · {rotulo(ver)}</h2>
        <p>{paciente.nome} · CPF {ficha.cpf || 'não informado'}</p>
        <p className="whitespace-pre-wrap">{ver.texto}</p>
        <img src={ver.assinatura} className="assinatura max-w-sm" alt="Assinatura do paciente"/>
        <p>{dataCurta(local(ver.criado_em).data)} · {local(ver.criado_em).hora}</p>
      </Documento>
    </Modal>}
  </div>
}
