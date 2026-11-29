import { useEffect, useRef, useState } from 'react'
import { apagarFoto, enviarFoto, erroTexto } from '../lib/api'
import { useClinica } from '../lib/contexto'
import { dataCurta, hojeISO } from '../lib/datas'
import type { Foto, Marcacao, Paciente, Termo } from '../tipos'
import { Campo, Formulario, Modal, Vazio, valor } from './Interface'

const angulos = { frontal: 'Frontal', perfil_direito: 'Perfil direito', perfil_esquerdo: 'Perfil esquerdo', obliquo_direito: 'Oblíquo direito', obliquo_esquerdo: 'Oblíquo esquerdo', detalhe: 'Detalhe' }
const tipos = { antes: 'Antes', depois: 'Depois', registro: 'Controle' }
export default function Fotos({ paciente, marcacao, fotos, termos, recarregar, colher }: { paciente: Paciente; marcacao?: Marcacao; fotos: Foto[]; termos: Termo[] | null; recarregar: () => Promise<void>; colher: () => void }) {
  const { online, avisar } = useClinica()
  const [abrir, setAbrir] = useState(false)
  const [angulo, setAngulo] = useState('frontal')
  const [antes, setAntes] = useState('')
  const [depois, setDepois] = useState('')
  const [arquivo, setArquivo] = useState<File>()
  const [camera, setCamera] = useState(false)
  const [erroCamera, setErroCamera] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  const permitido = termos?.some(t => t.tipo === 'imagem_clinica')
  useEffect(() => {
    if (!camera) return
    let viva = true
    let fluxo: MediaStream | undefined
    async function ligar() {
      try {
        if (!navigator.mediaDevices) throw new Error('Câmera indisponível neste endereço. Use um arquivo da galeria.')
        fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        if (viva && video.current) video.current.srcObject = fluxo
        else fluxo.getTracks().forEach(t => t.stop())
      } catch (erro) { if (viva) setErroCamera(erroTexto(erro)) }
    }
    void ligar()
    return () => { viva = false; fluxo?.getTracks().forEach(t => t.stop()) }
  }, [camera])
  const visiveis = fotos.filter(f => f.angulo === angulo)
  const primeira = visiveis.find(f => f.id === antes) || visiveis.find(f => f.tipo === 'antes')
  const ultima = visiveis.find(f => f.id === depois) || visiveis.find(f => f.tipo === 'depois')
  function fechar() { setAbrir(false); setCamera(false); setErroCamera(''); setArquivo(undefined) }
  return <div className="pilha">
    <div className="linha entre"><h2>Fotos clínicas</h2><button className="primario" disabled={!permitido} onClick={() => setAbrir(true)}>Adicionar foto</button></div>
    {!permitido && <div className="aviso linha entre">Colha o consentimento de uso de imagem no prontuário.<button onClick={colher}>Abrir termos</button></div>}
    <Campo nome="Ângulo da comparação"><select value={angulo} onChange={e => { setAngulo(e.target.value); setAntes(''); setDepois('') }}>{Object.entries(angulos).map(([v,n]) => <option value={v} key={v}>{n}</option>)}</select></Campo>
    {!!visiveis.length && <div className="comparacao">
      {([['Antes', 'antes', primeira, setAntes], ['Depois', 'depois', ultima, setDepois]] as const).map(([rotulo, tipo, foto, mudar]) => <div className="cartao pilha" key={tipo}>
        <Campo nome={rotulo}><select value={foto?.id || ''} onChange={e => mudar(e.target.value)}><option value="">Sem foto</option>{visiveis.filter(f => f.tipo === tipo).map(f => <option key={f.id} value={f.id}>{dataCurta(f.data)}</option>)}</select></Campo>
        {foto?.url && <img src={foto.url} alt={rotulo + ' · ' + angulo} loading="lazy"/>}
      </div>)}
    </div>}
    {!fotos.length && <Vazio>Nenhuma foto registrada.</Vazio>}
    <div className="grade fotos-lista">{fotos.map(f => <div className="cartao pilha" key={f.id}>
      {f.url && <a href={f.url} target="_blank" rel="noreferrer"><img loading="lazy" src={f.url} alt={tipos[f.tipo as keyof typeof tipos] || f.tipo}/></a>}
      <p><strong>{tipos[f.tipo as keyof typeof tipos] || f.tipo}</strong> · {angulos[f.angulo as keyof typeof angulos] || f.angulo} · {dataCurta(f.data)}</p>
      {f.observacao && <p className="ajuda">{f.observacao}</p>}
      <button className="perigo" disabled={!online} onClick={async () => {
        if (!confirm('Excluir esta foto clínica?')) return
        try { await apagarFoto(f); await recarregar(); avisar('Foto excluída.') } catch (erro) { avisar(erroTexto(erro)) }
      }}>Excluir foto</button>
    </div>)}</div>
    {abrir && <Modal titulo="Adicionar foto clínica" fechar={fechar}><Formulario mensagem={online ? undefined : 'Conecte-se para enviar a foto.'} salvar={async f => {
      if (!online) throw new Error('Conecte-se para enviar a foto. O arquivo permanece selecionado.')
      if (!arquivo) throw new Error('Capture ou selecione uma foto.')
      if (!permitido) throw new Error('Colha o consentimento de uso de imagem.')
      await enviarFoto(arquivo, { paciente_id: paciente.id, marcacao_id: marcacao?.id || null, tipo: valor(f, 'tipo'), angulo: valor(f, 'angulo'), data: valor(f, 'data'), observacao: valor(f, 'nota') || null })
      fechar(); avisar('Foto salva.'); await recarregar()
    }}>
      <div className="grade">
        <Campo nome="Tipo"><select name="tipo">{Object.entries(tipos).map(([v,n]) => <option value={v} key={v}>{n}</option>)}</select></Campo>
        <Campo nome="Ângulo"><select name="angulo" defaultValue={angulo}>{Object.entries(angulos).map(([v,n]) => <option value={v} key={v}>{n}</option>)}</select></Campo>
      </div>
      <Campo nome="Data"><input type="date" name="data" required defaultValue={hojeISO()} max={hojeISO()}/></Campo>
      <Campo nome="Escolher na galeria"><input type="file" accept="image/*" onChange={e => setArquivo(e.target.files?.[0])}/></Campo>
      <button type="button" onClick={() => { setErroCamera(''); setCamera(!camera) }}>{camera ? 'Fechar câmera' : 'Abrir câmera com guia'}</button>
      {erroCamera && <p className="aviso">{erroCamera}</p>}
      {camera && <><div className="mira"><video ref={video} autoPlay muted playsInline/></div>
        <button type="button" onClick={() => {
          const v = video.current
          if (!v?.videoWidth) return
          const canvas = document.createElement('canvas')
          canvas.width = v.videoWidth; canvas.height = v.videoHeight
          canvas.getContext('2d')!.drawImage(v, 0, 0)
          canvas.toBlob(blob => {
            if (blob) { setArquivo(new File([blob], 'foto-clinica.jpg', {type: 'image/jpeg'})); setCamera(false) }
          }, 'image/jpeg', .9)
        }}>Capturar</button></>}
      {arquivo && <p className="ajuda">Foto selecionada · {arquivo.name}</p>}
      <Campo nome="Observação"><textarea name="nota"/></Campo>
    </Formulario></Modal>}
  </div>
}
