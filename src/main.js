import './styles.css'
import { registerSW } from 'virtual:pwa-register'
import { directChannel } from './channels.js'
import { CANONICAL_ORIGIN } from './config.js'
import { listContacts } from './contacts.js'
import { fingerprint } from './fingerprint.js'
import { parsePairCode, takePairFragment } from './pairing.js'
import { isOnline, joinChannel, leaveAll, leaveChannel, loadIdentity, onError } from './room.js'
import { getName } from './store.js'
import { el } from './ui/dom.js'
import { renderHome } from './ui/home.js'
import { renderNetPanel } from './ui/netpanel.js'
import { renderInvite, renderJoining, renderPaste } from './ui/pair.js'
import { renderWelcome } from './ui/welcome.js'

const REJOIN_AFTER_MS = 5000
const FRIENDLY_ERRORS = {
  'relay-failed': 'Having trouble finding friends — retrying.',
  'peer-connect-failed': "Couldn't connect directly to a friend. Try Wi-Fi.",
}

const app = {
  me: null, // { userId, peerId, persistence }
  words: '',
  channels: new Map(), // channel.id -> channel (1:1 rooms we're in)
  wordsById: new Map(), // contact userId -> 'word-word-word'
  cleanup: () => {}, // stops timers of the current screen
}
const screen = () => document.getElementById('screen')

function show(render) {
  app.cleanup()
  app.cleanup = render(screen()) || (() => {})
}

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

  // Strip a pairing code from the URL before anything else can see or keep it.
  const code = takePairFragment()
  if (!navigator.locks) return start(code)
  // One active tab per device: two tabs would share one identity and fight over the rooms.
  navigator.locks
    .request('campfire-active', { ifAvailable: true }, (lock) => {
      if (!lock) return handOff(code)
      start(code)
      return new Promise(() => {}) // hold the lock for this tab's lifetime
    })
    .catch(() => {
      // Our lock was stolen by a newer tab ("Continue here"): step aside.
      leaveAll()
      showMessage('Campfire moved to another tab.')
    })
}

function showMessage(text, ...extra) {
  screen().replaceChildren(el('p', { class: 'muted', text }), ...extra)
}

// A second tab opened (e.g. the camera opened a pairing link while the app is open). Pass the
// code to the open tab over BroadcastChannel (same-origin only; never stored). If it doesn't
// answer within 2 s (Android may have frozen it in the background), offer to continue here.
function handOff(code) {
  const continueHere = el('button', {
    class: 'btn',
    type: 'button',
    text: 'Continue here',
    onclick: () =>
      navigator.locks.request('campfire-active', { steal: true }, () => {
        start(code)
        return new Promise(() => {})
      }),
  })
  if (!code) return showMessage('Campfire is open in another tab.', continueHere)
  const bc = new BroadcastChannel('campfire')
  const timer = setTimeout(() => {
    bc.close()
    showMessage('Campfire is already open in another tab.', continueHere)
  }, 2000)
  bc.onmessage = (event) => {
    if (event.data?.type !== 'pair-ack') return
    clearTimeout(timer)
    bc.close()
    showMessage('Opened in Campfire. You can close this tab.')
  }
  bc.postMessage({ type: 'pair-code', code })
}

function listenForHandOff() {
  const bc = new BroadcastChannel('campfire')
  bc.onmessage = (event) => {
    if (event.data?.type !== 'pair-code') return
    let parsed
    try {
      parsed = parsePairCode(event.data.code)
    } catch {
      return
    }
    bc.postMessage({ type: 'pair-ack' })
    if (app.me) openJoining(parsed)
  }
}

function start(code) {
  listenForHandOff()
  window.addEventListener('pagehide', leaveAll)
  document.addEventListener('visibilitychange', rejoinIfQuiet)
  const banner = document.getElementById('status')
  const showBanner = (errCode) => {
    banner.textContent = FRIENDLY_ERRORS[errCode]
    banner.hidden = false
    setTimeout(() => (banner.hidden = true), 6000)
  }
  onError((errCode, channelId) => {
    if (!FRIENDLY_ERRORS[errCode]) return // other codes: net panel only
    if (errCode !== 'peer-connect-failed') return showBanner(errCode)
    // Trystero reports this per attempt; when both phones dial at once, one attempt can fail
    // while the other succeeds. Only warn if that friend is still unreachable a bit later.
    // (Pairing has its own messages.)
    if (!app.channels.has(channelId)) return
    setTimeout(() => !isOnline(channelId) && showBanner(errCode), 4000)
  })
  if (!getName()) return show((root) => renderWelcome(root, { onDone: () => afterName(code) }))
  afterName(code)
}

async function afterName(code) {
  showMessage('Lighting the fire…')
  try {
    app.me = await loadIdentity()
  } catch {
    return showMessage("Couldn't load your identity. Try reopening Campfire.")
  }
  app.words = await fingerprint(app.me.userId)
  await Promise.all(listContacts().map(connect))
  if (code) {
    try {
      return openJoining(parsePairCode(code))
    } catch {
      // fall through to home; never echo the code
    }
  }
  goHome()
}

async function connect(contact) {
  app.wordsById.set(contact.userId, await fingerprint(contact.userId))
  const channel = await directChannel(app.me.userId, contact)
  app.channels.set(channel.id, channel)
  joinChannel(channel, { onPresence: refreshHome })
}

// Android drops WebRTC in the background. When we come back, give rooms 5 s to recover on
// their own, then leave and rejoin any that still have no friend in them.
function rejoinIfQuiet() {
  if (document.visibilityState !== 'visible') return
  setTimeout(() => {
    for (const channel of app.channels.values()) {
      if (isOnline(channel.id)) continue
      leaveChannel(channel.id).then(() => joinChannel(channel, { onPresence: refreshHome }))
    }
  }, REJOIN_AFTER_MS)
}

let onHome = false
function refreshHome() {
  if (onHome) goHome()
}

function goHome() {
  show((root) => {
    onHome = true
    const contacts = listContacts().map((c) => ({
      ...c,
      words: app.wordsById.get(c.userId) ?? '',
      online: isOnline(`direct:${c.userId}`),
    }))
    renderHome(root, {
      name: getName(),
      words: app.words,
      contacts,
      onAdd: () =>
        show((r) =>
          renderInvite(r, { me: app.me, myName: getName(), onSaved: paired, onBack: goHome }),
        ),
      onScan: () => show((r) => renderPaste(r, { onCode: openJoining, onBack: goHome })),
      onChangeName: () => show((r) => renderWelcome(r, { initialName: getName(), onDone: goHome })),
      onNet: () => show((r) => renderNetPanel(r, { onBack: goHome })),
    })
    return () => (onHome = false)
  })
}

function openJoining(code) {
  show((root) =>
    renderJoining(root, { me: app.me, myName: getName(), code, onSaved: paired, onBack: goHome }),
  )
}

async function paired(contact) {
  await connect(contact)
  goHome()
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
