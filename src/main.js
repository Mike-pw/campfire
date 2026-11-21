import './styles.css'
import { registerSW } from 'virtual:pwa-register'
import { directChannel } from './channels.js'
import { CANONICAL_ORIGIN } from './config.js'
import {
  getContact,
  listBlocked,
  listContacts,
  removeContact,
  renameContact,
  unblock,
} from './contacts.js'
import { absorb, timeline } from './feed.js'
import { fingerprint } from './fingerprint.js'
import { parsePairCode, takePairFragment } from './pairing.js'
import {
  ensureTurn,
  isOnline,
  joinChannel,
  leaveAll,
  leaveChannel,
  loadIdentity,
  onError,
  postToChannel,
  pruneOwnSlots,
  clearOwnSlots,
  seedOwnSlot,
} from './room.js'
import {
  forgetCutoff,
  forgetReadMark,
  getName,
  getReadMarks,
  getRetentionDays,
  getRetentionMs,
  markRead,
  setForgetCutoff,
  setRetentionDays,
} from './store.js'
import { el } from './ui/dom.js'
import { renderChat } from './ui/chat.js'
import { renderFriend } from './ui/friend.js'
import { renderHome } from './ui/home.js'
import { renderNetPanel } from './ui/netpanel.js'
import { renderInvite, renderJoining, renderPaste } from './ui/pair.js'
import { renderSettings } from './ui/settings.js'
import { renderWelcome } from './ui/welcome.js'
import { openVault } from './vault.js'

const VERSION = import.meta.env.CAMPFIRE_VERSION ?? 'dev'
const REJOIN_AFTER_MS = 5000
const PRUNE_EVERY_MS = 60 * 1000
const FRIENDLY_ERRORS = {
  'relay-failed': 'Having trouble finding friends — retrying.',
  'peer-connect-failed': "Couldn't connect directly to a friend. Try Wi-Fi.",
}

const app = {
  me: null, // { userId, peerId, persistence }
  words: '',
  channels: new Map(), // channel.id -> channel (1:1 rooms we're in)
  wordsById: new Map(), // contact userId -> 'word-word-word'
  // channel.id -> Map of every post (ours and theirs) within the retention window. Loaded from
  // and saved to the encrypted on-device vault; keeps messages on screen while a friend is away.
  seen: new Map(),
  vault: null, // vault.js, or null if this browser can't store (then memory only)
  cleanup: () => {}, // stops timers of the current screen
  refresh: () => {}, // redraws the current screen after a post or presence change
}
const screen = () => document.getElementById('screen')

function show(render) {
  app.cleanup()
  app.refresh = () => {}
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
  // A pairing link always takes over (steal): pair right here, where the person is looking.
  // Handing the code to a backgrounded app doesn't work on Android, which freezes it and
  // can't bring it to the front.
  claimLock(code ? { steal: true } : { ifAvailable: true }, code)
}

function claimLock(options, code) {
  navigator.locks
    .request('campfire-active', options, (lock) => {
      if (!lock) return showOtherTab()
      start(code)
      return new Promise(() => {}) // hold the lock for this tab's lifetime
    })
    .catch(stepAside)
}

function showMessage(text, ...extra) {
  screen().replaceChildren(el('p', { class: 'muted', text }), ...extra)
}

function showOtherTab() {
  showMessage(
    'Campfire is open in another tab.',
    el('button', {
      class: 'btn',
      type: 'button',
      text: 'Continue here',
      onclick: () => claimLock({ steal: true }, null),
    }),
  )
}

// Another tab took over (e.g. a scanned pairing link). Leave our rooms; when this window is
// shown again and the other tab has gone, reload to take over again (with any new friend).
function stepAside() {
  leaveAll()
  showMessage('Campfire moved to another tab.')
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    navigator.locks.request('campfire-active', { ifAvailable: true }, (lock) => {
      if (lock) location.reload()
    })
  })
}

function start(code) {
  window.addEventListener('pagehide', leaveAll)
  // A pairing link opened while Campfire is already open in this tab only changes the #hash.
  window.addEventListener('hashchange', () => {
    const fresh = takePairFragment()
    if (!fresh || !app.me) return
    try {
      openJoining(parsePairCode(fresh))
    } catch {
      // never echo the code
    }
  })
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
    // TURN credentials load in parallel; without them we still try direct connections.
    ;[app.me] = await Promise.all([loadIdentity(), ensureTurn()])
  } catch {
    return showMessage("Couldn't load your identity. Try reopening Campfire.")
  }
  app.words = await fingerprint(app.me.userId)
  await loadStoredMessages()
  await Promise.all(listContacts().map(connect))
  setInterval(applyRetention, PRUNE_EVERY_MS)
  if (code) {
    try {
      return openJoining(parsePairCode(code))
    } catch {
      // fall through to home; never echo the code
    }
  }
  goHome()
}

// Decrypt what this device kept, dropping anything past retention, forgotten, or belonging to
// a conversation that no longer exists.
async function loadStoredMessages() {
  app.vault = await openVault()
  if (!app.vault) return
  const keepFrom = Date.now() - getRetentionMs()
  await app.vault.pruneBefore(keepFrom).catch(() => {})
  const live = new Set(listContacts().map((c) => `direct:${c.userId}`))
  const stored = await app.vault.loadAll().catch(() => new Map())
  for (const [channelId, posts] of stored) {
    if (!live.has(channelId)) {
      app.vault.forgetChannel(channelId).catch(() => {})
      continue
    }
    const cutoff = forgetCutoff(channelId)
    const seen = seenFor(channelId)
    for (const p of posts) {
      if (p.ts >= keepFrom && p.ts > cutoff) seen.set(`${p.userId}:${p.id}`, p)
    }
  }
}

// Every minute (and when the setting changes): drop what's past retention everywhere.
function applyRetention() {
  const keepMs = getRetentionMs()
  const keepFrom = Date.now() - keepMs
  for (const seen of app.seen.values()) {
    for (const [key, p] of seen) if (p.ts < keepFrom) seen.delete(key)
  }
  app.vault?.pruneBefore(keepFrom).catch(() => {})
  pruneOwnSlots(keepMs)
}

const seenFor = (channelId) => {
  if (!app.seen.has(channelId)) app.seen.set(channelId, new Map())
  return app.seen.get(channelId)
}

// A friend arriving/leaving or a new post redraws whatever is on screen.
const channelHandlers = (channelId) => ({
  onPresence: () => app.refresh(),
  onFeed: (userId, slot) => {
    const fresh = absorb(seenFor(channelId), userId, slot, forgetCutoff(channelId))
    if (!fresh.length) return
    app.vault?.save(channelId, fresh).catch(() => {})
    app.refresh()
  },
})

async function connect(contact) {
  app.wordsById.set(contact.userId, await fingerprint(contact.userId))
  const channel = await directChannel(app.me.userId, contact)
  app.channels.set(channel.id, channel)
  joinChannel(channel, channelHandlers(channel.id))
  const mine = [...seenFor(channel.id).values()]
    .filter((p) => p.userId === app.me.userId)
    .map(({ id, kind, ts, body }) => ({ id, kind, ts, body }))
  seedOwnSlot(channel.id, getName(), mine, getRetentionMs()).catch(() => {})
}

// Android drops WebRTC in the background. When we come back, give rooms 5 s to recover on
// their own, then leave and rejoin any that still have no friend in them.
function rejoinIfQuiet() {
  if (document.visibilityState !== 'visible') return
  setTimeout(async () => {
    await ensureTurn() // refresh credentials if they're getting old
    for (const channel of app.channels.values()) {
      if (isOnline(channel.id)) continue
      leaveChannel(channel.id).then(() => joinChannel(channel, channelHandlers(channel.id)))
    }
  }, REJOIN_AFTER_MS)
}

// Last message with a friend (shown under their name on the home screen). Unread = the last
// message is theirs and newer than when we last had the chat open. No notifications, ever.
function preview(channelId, marks) {
  const last = timeline(seenFor(channelId), Date.now(), getRetentionMs()).at(-1)
  if (!last) return { preview: '', unread: false }
  const mine = last.userId === app.me.userId
  const text = last.body.replace(/\s+/g, ' ')
  return {
    preview: `${mine ? 'You: ' : ''}${text.length > 60 ? `${text.slice(0, 60)}…` : text}`,
    unread: !mine && last.ts > (marks[channelId] ?? 0),
  }
}

function goHome() {
  show((root) => {
    app.refresh = goHome
    const marks = getReadMarks()
    const contacts = listContacts().map((c) => ({
      ...c,
      online: isOnline(`direct:${c.userId}`),
      ...preview(`direct:${c.userId}`, marks),
    }))
    renderHome(root, {
      contacts,
      onAdd: () =>
        show((r) =>
          renderInvite(r, { me: app.me, myName: getName(), onSaved: paired, onBack: goHome }),
        ),
      onScan: () => show((r) => renderPaste(r, { onCode: openJoining, onBack: goHome })),
      onSettings: openSettings,
      onOpen: openChat,
    })
  })
}

async function openSettings() {
  const blocked = await Promise.all(
    listBlocked().map(async (userId) => ({ userId, words: await fingerprint(userId) })),
  )
  show((root) =>
    renderSettings(root, {
      name: getName(),
      words: app.words,
      blocked,
      version: VERSION,
      retentionDays: getRetentionDays(),
      canStore: Boolean(app.vault),
      onRetention: (days) => {
        setRetentionDays(days)
        applyRetention()
      },
      onForgetAll: forgetAllMessages,
      onChangeName: () =>
        show((r) => renderWelcome(r, { initialName: getName(), onDone: openSettings })),
      onUnblock: (userId) => (unblock(userId), openSettings()),
      onNet: () => show((r) => renderNetPanel(r, { onBack: openSettings })),
      onBack: goHome,
    }),
  )
}

function openFriend(contact) {
  show((root) =>
    renderFriend(root, {
      friend: contact,
      myWords: app.words,
      theirWords: app.wordsById.get(contact.userId) ?? '',
      onRename: (name) => {
        renameContact(contact.userId, name)
        openChat(getContact(contact.userId))
      },
      onRemove: () => forget(contact),
      onBack: () => openChat(contact),
    }),
  )
}

// Forget every message on this device, and stop carrying our own in our slots. Friends keep
// their own copies on their devices (we can't reach in there, by design).
async function forgetAllMessages() {
  setForgetCutoff('*', Date.now())
  app.seen.clear()
  await Promise.all([app.vault?.forgetAll().catch(() => {}), clearOwnSlots()])
}

// Remove = delete the contact + its secret, leave its room, drop the conversation, block.
async function forget(contact) {
  const channelId = `direct:${contact.userId}`
  removeContact(contact.userId)
  app.vault?.forgetChannel(channelId).catch(() => {})
  app.channels.delete(channelId)
  app.seen.delete(channelId)
  app.wordsById.delete(contact.userId)
  forgetReadMark(channelId)
  await leaveChannel(channelId)
  goHome()
}

function openChat(contact) {
  const channelId = `direct:${contact.userId}`
  show((root) => {
    app.refresh = renderChat(root, {
      me: { userId: app.me.userId },
      friend: { name: contact.name },
      getTimeline: () => {
        const posts = timeline(seenFor(channelId), Date.now(), getRetentionMs())
        if (posts.length) markRead(channelId, posts.at(-1).ts) // on screen = read
        return posts
      },
      isOnline: () => isOnline(channelId),
      onSend: (post) => postToChannel(channelId, getName(), post, getRetentionMs()),
      onInfo: () => openFriend(contact),
      onBack: goHome,
    })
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
