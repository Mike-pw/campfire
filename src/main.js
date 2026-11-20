import './styles.css'
import { registerSW } from 'virtual:pwa-register'
import { CANONICAL_ORIGIN } from './config.js'
import { getName } from './store.js'
import { renderMe } from './ui/me.js'
import { renderWelcome } from './ui/welcome.js'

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

  // Identity and contacts live per origin: warn on previews/localhost so nobody pairs there
  // by mistake and then wonders where their contacts went.
  document.getElementById('preview').hidden = location.origin === CANONICAL_ORIGIN

  setupInstallButton()
  setupServiceWorker()
  route()
}

// Screen routing: no name yet → welcome; otherwise → you.
function route() {
  const root = document.getElementById('screen')
  const name = getName()
  if (!name) {
    renderWelcome(root, { onDone: route })
    return
  }
  renderMe(root, {
    name,
    onChangeName: () => renderWelcome(root, { initialName: name, onDone: route }),
  })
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
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return
      // Browsers only check for a new version on page load. Installed PWAs on Android are
      // usually resumed from the background instead, so check whenever the app comes back to
      // the foreground, and hourly while it stays open. Still prompt-only: nothing swaps in
      // until the user taps Reload.
      const check = () => {
        if (navigator.onLine) registration.update().catch(() => {})
      }
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
      setInterval(check, 60 * 60 * 1000)
    },
  })
  document.getElementById('reload').addEventListener('click', () => updateSW(true))
}

boot()
