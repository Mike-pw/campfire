import './styles.css'
import { registerSW } from 'virtual:pwa-register'
import { directChannel, groupChannel, groupKeys } from './channels.js'
import { CANONICAL_ORIGIN, MAX_MEMBERS } from './config.js'
import {
  getContact,
  listBlocked,
  listContacts,
  removeContact,
  renameContact,
  unblock,
} from './contacts.js'
import { randomBase64url } from './crypto.js'
import { absorb, timeline } from './feed.js'
import {
  closeMembership,
  commentsFor,
  emptyGroupSlot,
  fitGroupSlot,
  makeComment,
  makeTopic,
  topicList,
} from './forum.js'
import { getGroup, listGroups, removeGroup, saveGroup } from './groups.js'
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
  onlineMembers,
  postToChannel,
  pruneOwnSlots,
  clearOwnSlots,
  seedOwnSlot,
  updateOwnSlot,
} from './room.js'
import {
  forgetCutoff,
  forgetReadMark,
  getName,
  getReadMarks,
  getRetentionDays,
  getRetentionMs,
  markRead,
  read,
  setForgetCutoff,
  setRetentionDays,
  write,
} from './store.js'
import { el } from './ui/dom.js'
import { renderCeremonyHost, renderCeremonyJoin, renderStartGroup } from './ui/ceremony.js'
import { renderChat } from './ui/chat.js'
import { renderFriend } from './ui/friend.js'
import { renderGroup, renderGroupInfo, renderNewTopic, renderTopic } from './ui/group.js'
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
  // group id -> { slots: Map userId -> latest slot, votes: Map userId -> {topicKey: ±1} }
  groups: new Map(),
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
  screen().replaceChildren(
    el('div', { class: 'empty' }, el('p', { class: 'muted', text }), ...extra),
  )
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
    if (fresh && app.me) openCode(fresh)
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
    setTimeout(() => !anyoneHere(channelId) && showBanner(errCode), 4000)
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
  await Promise.all([...listContacts().map(connect), ...listGroups().map(connectGroup)])
  setInterval(applyRetention, PRUNE_EVERY_MS)
  if (code && openCode(code)) return
  goHome()
}

// A scanned code: add a friend (#pair=) or join a group ceremony (#join=). Never echoes it.
function openCode(raw) {
  let code
  try {
    code = parsePairCode(raw)
  } catch {
    return false
  }
  if (code.type === 'join') openCeremonyJoin(code)
  else openJoining(code)
  return true
}

// Decrypt what this device kept, dropping anything past retention, forgotten, or belonging to
// a conversation that no longer exists.
async function loadStoredMessages() {
  app.vault = await openVault()
  if (!app.vault) return
  const keepFrom = Date.now() - getRetentionMs()
  await app.vault.pruneBefore(keepFrom).catch(() => {})
  const live = new Set([
    ...listContacts().map((c) => `direct:${c.userId}`),
    ...listGroups().map((g) => `group:${g.id}`),
  ])
  const stored = await app.vault.loadAll().catch(() => new Map())
  for (const [channelId, posts] of stored) {
    if (!live.has(channelId)) {
      app.vault.forgetChannel(channelId).catch(() => {})
      continue
    }
    const cutoff = forgetCutoff(channelId)
    const seen = seenFor(channelId)
    for (const p of posts) {
      if (p.ts < keepFrom || p.ts <= cutoff) continue
      if (p.kind === 'votes') gstate(channelId.slice(6)).votes.set(p.userId, p.body)
      else seen.set(`${p.userId}:${p.id}`, p)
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
  channel.handlers = channelHandlers(channel.id)
  channel.reseed = () => {
    const mine = myPosts(channel.id, ['text'])
    seedOwnSlot(channel.id, getName(), mine, getRetentionMs()).catch(() => {})
  }
  app.channels.set(channel.id, channel)
  joinChannel(channel, channel.handlers)
  channel.reseed()
}

// Our own stored posts in a channel, as slot posts (no userId).
const myPosts = (channelId, kinds) =>
  [...seenFor(channelId).values()]
    .filter((p) => p.userId === app.me.userId && kinds.includes(p.kind))
    .map(({ id, kind, ts, body }) => ({ id, kind, ts, body }))

// Is anyone else in this room right now? (1:1: the friend; group: any member.)
const anyoneHere = (channelId) =>
  channelId.startsWith('group:') ? onlineMembers(channelId).length > 0 : isOnline(channelId)

// Android drops WebRTC in the background. When we come back, give rooms 5 s to recover on
// their own, then leave and rejoin any that still have no friend in them.
function rejoinIfQuiet() {
  if (document.visibilityState !== 'visible') return
  setTimeout(async () => {
    await ensureTurn() // refresh credentials if they're getting old
    for (const channel of app.channels.values()) {
      if (anyoneHere(channel.id)) continue
      leaveChannel(channel.id).then(() => {
        joinChannel(channel, channel.handlers)
        channel.reseed() // a fresh room starts with our slot empty
      })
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
    ts: last.ts,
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
    const groups = listGroups().map((g) => ({
      id: g.id,
      name: g.name,
      members: g.members.length,
      here: onlineMembers(`group:${g.id}`).length,
      ...groupPreview(g, marks),
    }))
    renderHome(root, {
      contacts,
      groups,
      onStartGroup: () =>
        show((r) => renderStartGroup(r, { onCreate: createGroup, onBack: goHome })),
      onOpenGroup: openGroup,
      onAdd: () =>
        show((r) =>
          renderInvite(r, { me: app.me, myName: getName(), onSaved: paired, onBack: goHome }),
        ),
      onScan: () =>
        show((r) =>
          renderPaste(r, {
            onCode: (code) => (code.type === 'join' ? openCeremonyJoin(code) : openJoining(code)),
            onBack: goHome,
          }),
        ),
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
  for (const st of app.groups.values()) st.votes.clear()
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
      friend: { name: contact.name, userId: contact.userId },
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

// ---- Groups (spec v3 D4) -------------------------------------------------------------------

const gchan = (gid) => `group:${gid}`
const SORT_KEY = 'campfire.sort.v1'
const getSort = () => (read(SORT_KEY) === 'new' ? 'new' : 'top')

function gstate(gid) {
  if (!app.groups.has(gid)) app.groups.set(gid, { slots: new Map(), votes: new Map() })
  return app.groups.get(gid)
}

const nameIn = (group) => (userId) =>
  userId === app.me.userId ? 'You' : (group?.names[userId] ?? 'Someone')

async function connectGroup(group) {
  const channel = await groupChannel(group)
  channel.handlers = {
    onPresence: () => app.refresh(),
    onFeed: (userId, slot) => groupFeed(group.id, userId, slot),
  }
  channel.reseed = () => seedGroupSlot(group.id)
  app.channels.set(channel.id, channel)
  joinChannel(channel, channel.handlers)
  channel.reseed()
}

// Our slot = our stored topics/comments + our votes + everyone we know is a member (so a new
// member is recognised by others even when the host who let them in is offline). Always
// merged with what's already in the slot, never replacing it with less.
function groupSlotFrom(prev, gid, change = (slot) => slot) {
  const group = getGroup(gid)
  const base = prev ?? emptyGroupSlot(getName())
  const next = change({ ...base, name: getName(), admitted: group?.members ?? base.admitted })
  const live = new Set(groupTopics(gid).map((t) => t.key))
  return fitGroupSlot(next, Date.now(), getRetentionMs(), live)
}

function seedGroupSlot(gid) {
  const channelId = gchan(gid)
  const mine = myPosts(channelId, ['topic', 'comment'])
  const myVotes = gstate(gid).votes.get(app.me.userId) ?? {}
  updateOwnSlot(channelId, (prev) =>
    groupSlotFrom(prev, gid, (slot) => {
      const posts = [...slot.posts]
      for (const p of mine) if (!posts.some((q) => q.id === p.id)) posts.push(p)
      return { ...slot, votes: { ...myVotes, ...slot.votes }, posts }
    }),
  ).catch(() => {})
}

// A member's slot arrived. Learn new members and names, then take in posts and votes from
// members only. Slots from people we don't know yet wait in `slots` until someone vouches.
function groupFeed(gid, userId, slot) {
  const st = gstate(gid)
  st.slots.set(userId, slot)
  let group = getGroup(gid)
  if (!group) return
  const members = closeMembership(group.members, st.slots)
  const names = { ...group.names }
  for (const id of members) if (st.slots.get(id)?.name) names[id] = st.slots.get(id).name
  const grew = members.length !== group.members.length
  if (grew || JSON.stringify(names) !== JSON.stringify(group.names)) {
    group = saveGroup({ ...group, members, names })
    syncMembers(gid, group)
  }
  const channelId = gchan(gid)
  const cutoff = forgetCutoff(channelId)
  for (const id of grew ? members : members.includes(userId) ? [userId] : []) {
    const s = st.slots.get(id)
    if (!s) continue
    const fresh = absorb(seenFor(channelId), id, s, cutoff)
    if (fresh.length) app.vault?.save(channelId, fresh).catch(() => {})
    setVotes(gid, id, s.votes)
  }
  app.refresh()
}

function setVotes(gid, userId, votes) {
  const st = gstate(gid)
  if (JSON.stringify(st.votes.get(userId) ?? {}) === JSON.stringify(votes)) return
  st.votes.set(userId, votes)
  // Kept with the messages (encrypted), so scores survive while that member is offline.
  const record = { userId, id: 'votes', kind: 'votes', ts: Date.now(), body: votes }
  app.vault?.save(gchan(gid), [record]).catch(() => {})
}

function syncMembers(gid, group) {
  const channel = app.channels.get(gchan(gid))
  if (channel) channel.members.splice(0, channel.members.length, ...group.members)
  updateOwnSlot(gchan(gid), (prev) => groupSlotFrom(prev, gid)).catch(() => {})
}

function groupTopics(gid, sort = 'top') {
  const group = getGroup(gid)
  if (!group) return []
  return topicList(seenFor(gchan(gid)), gstate(gid).votes, {
    members: group.members,
    now: Date.now(),
    keepMs: getRetentionMs(),
    sort,
  })
}

// Home row: latest topic or comment; bold if it's someone else's and newer than our last look.
function groupPreview(group, marks) {
  const keepFrom = Date.now() - getRetentionMs()
  const members = new Set(group.members)
  let last = null
  for (const p of seenFor(gchan(group.id)).values()) {
    if (!['topic', 'comment'].includes(p.kind) || !members.has(p.userId) || p.ts < keepFrom)
      continue
    if (!last || p.ts > last.ts) last = p
  }
  if (!last) return { preview: '', unread: false }
  const text = (last.kind === 'topic' ? last.body.title : last.body.text).replace(/\s+/g, ' ')
  return {
    ts: last.ts,
    preview: `${nameIn(group)(last.userId)}: ${text.length > 60 ? `${text.slice(0, 60)}…` : text}`,
    unread: last.userId !== app.me.userId && last.ts > (marks[gchan(group.id)] ?? 0),
  }
}

function markGroupRead(gid) {
  let latest = 0
  for (const p of seenFor(gchan(gid)).values()) latest = Math.max(latest, p.ts)
  if (latest) markRead(gchan(gid), latest)
}

async function postToGroup(gid, post) {
  await updateOwnSlot(gchan(gid), (prev) =>
    groupSlotFrom(prev, gid, (slot) => ({ ...slot, posts: [...slot.posts, post] })),
  )
}

async function vote(gid, key, v) {
  await updateOwnSlot(gchan(gid), (prev) =>
    groupSlotFrom(prev, gid, (slot) => {
      const votes = { ...slot.votes }
      delete votes[key] // re-adding moves it to the end: newest votes are kept first
      if (v) votes[key] = v
      return { ...slot, votes }
    }),
  )
}

async function createGroup(name) {
  const secret = randomBase64url(32)
  const { id } = await groupKeys(secret)
  const group = saveGroup({
    id,
    name,
    secret,
    createdBy: app.me.userId,
    members: [app.me.userId],
    names: { [app.me.userId]: getName() },
    addedAt: Date.now(),
  })
  await connectGroup(group)
  openCeremonyHost(group.id)
}

function openCeremonyHost(gid) {
  show((root) =>
    renderCeremonyHost(root, {
      me: { userId: app.me.userId, words: app.words },
      myName: getName(),
      getGroup: () => getGroup(gid),
      admit: (userId, name) => {
        const group = getGroup(gid)
        if (!group.members.includes(userId) && group.members.length >= MAX_MEMBERS) {
          throw new Error('Group full')
        }
        const members = group.members.includes(userId) ? group.members : [...group.members, userId]
        const saved = saveGroup({ ...group, members, names: { ...group.names, [userId]: name } })
        syncMembers(gid, saved)
        return saved
      },
      onDone: () => openGroup(gid),
    }),
  )
}

function openCeremonyJoin(code) {
  show((root) =>
    renderCeremonyJoin(root, {
      me: { userId: app.me.userId, words: app.words },
      myName: getName(),
      code,
      onJoined: async (incoming) => {
        const existing = getGroup(incoming.id)
        const members = [...new Set([...(existing?.members ?? []), ...incoming.members])]
        const group = saveGroup({
          ...incoming,
          members,
          names: { ...incoming.names, ...existing?.names },
        })
        if (existing) syncMembers(group.id, group)
        else await connectGroup(group)
        openGroup(group.id)
      },
      onBack: goHome,
    }),
  )
}

function openGroup(gid) {
  const group = getGroup(gid)
  if (!group) return goHome()
  show((root) => {
    const refresh = renderGroup(root, {
      group,
      getMemberCount: () => getGroup(gid)?.members.length ?? 0,
      sort: getSort(),
      getTopics: () => groupTopics(gid, getSort()),
      getOnline: () => onlineMembers(gchan(gid)),
      myVote: (key) => gstate(gid).votes.get(app.me.userId)?.[key] ?? 0,
      onVote: (key, v) => vote(gid, key, v).catch(() => {}),
      nameOf: (id) => nameIn(getGroup(gid))(id),
      onSort: (sort) => (write(SORT_KEY, sort), openGroup(gid)),
      onNewTopic: () => openNewTopic(gid),
      onOpenTopic: (key) => openTopic(gid, key),
      onInfo: () => openGroupInfo(gid),
      onBack: goHome,
    })
    app.refresh = () => (refresh(), markGroupRead(gid))
    markGroupRead(gid)
  })
}

function openNewTopic(gid) {
  show((root) =>
    renderNewTopic(root, {
      groupName: getGroup(gid)?.name ?? '',
      onPost: async (title, text) => {
        await postToGroup(gid, makeTopic(title, text, Date.now()))
        openGroup(gid)
      },
      onBack: () => openGroup(gid),
    }),
  )
}

function openTopic(gid, key) {
  show((root) => {
    const opts = () => ({
      members: getGroup(gid).members,
      now: Date.now(),
      keepMs: getRetentionMs(),
    })
    app.refresh = renderTopic(root, {
      groupName: getGroup(gid)?.name ?? '',
      getTopic: () => groupTopics(gid).find((t) => t.key === key),
      getComments: () => commentsFor(seenFor(gchan(gid)), key, opts()),
      myVote: () => gstate(gid).votes.get(app.me.userId)?.[key] ?? 0,
      nameOf: (id) => nameIn(getGroup(gid))(id),
      onVote: (v) => vote(gid, key, v),
      onComment: (text) => postToGroup(gid, makeComment(key, text, Date.now())),
      onBack: () => openGroup(gid),
    })
    markGroupRead(gid)
  })
}

async function openGroupInfo(gid) {
  const group = getGroup(gid)
  const online = new Set(onlineMembers(gchan(gid)))
  const members = await Promise.all(
    group.members.map(async (id) => ({
      name: id === app.me.userId ? getName() : (group.names[id] ?? 'Someone'),
      words: await fingerprint(id),
      online: online.has(id),
      isMe: id === app.me.userId,
      userId: id,
    })),
  )
  show((root) =>
    renderGroupInfo(root, {
      group,
      members,
      onInvite: () => openCeremonyHost(gid),
      onLeave: () => leaveGroup(gid),
      onBack: () => openGroup(gid),
    }),
  )
}

async function leaveGroup(gid) {
  const channelId = gchan(gid)
  removeGroup(gid)
  app.channels.delete(channelId)
  app.seen.delete(channelId)
  app.groups.delete(gid)
  forgetReadMark(channelId)
  app.vault?.forgetChannel(channelId).catch(() => {})
  await leaveChannel(channelId)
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
