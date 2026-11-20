import './styles.css'
import { registerSW } from 'virtual:pwa-register'

function boot() {
  // Frame-busting (defence in depth; production also sends frame-ancestors 'none').
  // If we're embedded anywhere, render nothing interactive.
  if (window.top !== window.self) {
    const p = document.createElement('p')
    p.className = 'framed'
    p.textContent = 'Open Campfire directly.'
    document.body.replaceChildren(p)
    return
  }

  setupInstallButton()
  setupServiceWorker()
}

// Custom install button: Chrome fires beforeinstallprompt when the PWA is installable.
function setupInstallButton() {
  const button = document.getElementById('install')
  let deferred = null

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferred = event
    button.hidden = false
  })
  button.addEventListener('click', async () => {
    if (!deferred) return
    button.hidden = true
    deferred.prompt()
    await deferred.userChoice
    deferred = null
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    button.hidden = true
  })
}

// registerType 'prompt': a new version never swaps in silently; the user taps Reload.
function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return
  const banner = document.getElementById('update')
  const updateSW = registerSW({
    onNeedRefresh() {
      banner.hidden = false
    },
  })
  document.getElementById('reload').addEventListener('click', () => updateSW(true))
}

boot()
