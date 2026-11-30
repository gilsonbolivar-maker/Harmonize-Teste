import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

function medirViewport() {
  const altura = window.visualViewport?.height ?? window.innerHeight
  document.documentElement.style.setProperty('--vvh', `${Math.round(altura)}px`)
}
medirViewport()
window.visualViewport?.addEventListener('resize', medirViewport)
window.visualViewport?.addEventListener('scroll', medirViewport)
window.addEventListener('resize', medirViewport)

createRoot(document.getElementById('root')!).render(<App/>)
