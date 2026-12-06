// The ONLY module that imports Trystero. Everything else uses the small interface below,
// so the networking library stays swappable.
import { getRelaySockets, joinRoom, scale } from 'trystero'
import { APP_ID, MAX_MEMBERS, MAX_SLOT_BYTES, RELAYS, TURN_CONFIG } from './config.js'
import { randomBase64url } from './crypto.js'
import { cleanSlot, prune, validate, withSingle } from './feed.js'
import { cleanGroupSlot, validateGroupSlot } from './forum.js'
import { nativeTurn } from './native.js'
import { read } from './store.js'

const MAX_ERRORS = 10
const rooms = new Map() // channel.id -> { room, channel }
const errors = [] // last MAX_ERRORS { at, code, channelId } — codes only, never secrets
const errorListeners = new Set()
let unexpectedPeers = 0

// ---- TURN (relay fallback) ------------------------------------------------------------------

// Short-lived TURN credentials from our Worker (worker/index.js). Direct connections are always
// tried first; TURN only forwards end-to-end-encrypted packets when no direct path exists.
let turn = { servers: TURN_CONFIG ?? [], fetchedAt: 0, status: 'not loaded' }
const TURN_REFRESH_MS = 12 * 60 * 60 * 1000 // credentials last 24 h; refresh at half-life

export async function ensureTurn() {
  if (turn.fetchedAt && Date.now() - turn.fetchedAt < TURN_REFRESH_MS) return
  try {
    let servers = await nativeTurn()
    if (servers === null) {
      const res = await fetch('/api/turn', { method: 'POST', signal: AbortSignal.timeout(5000) })
      if (!res.ok) throw new Error(String(res.status))
      const { iceServers } = await res.json()
      servers = Array.isArray(iceServers) ? iceServers : []
    }
    turn = {
      servers,
      fetchedAt: Date.now(),
      status: servers.length ? 'available' : 'not configured',
    }
  } catch {
    // Offline, local dev (no Worker) or Worker error: carry on with direct connections only.
    turn = { ...turn, status: 'unavailable' }
  }
}

// Hidden test switch: localStorage 'campfire.debug.relayOnly' = '1' forces every connection
// through TURN (proves the relay works; also hides your IP from the other device).
const relayOnly = () => read('campfire.debug.relayOnly') === '1'

// The relays in use: the built-in list plus up to MAX_EXTRA_RELAYS that friends recommended (D6),
// set once at startup before any room is joined.
let relayList = RELAYS
export function useExtraRelays(extra) {
  relayList = [...new Set([...RELAYS, ...extra])]
}
export const relaysInUse = () => relayList

// The relays this device can reach right now (to recommend to friends).
export function workingRelays() {
  const sockets = getRelaySockets()
  return relayList.filter((url) => (sockets[url] ?? sockets[`${url}/`])?.readyState === 1)
}

function roomConfig(password, relays = relayList, maxUsers = 2, relayThroughPeers = false) {
  // maxUsers 2 for pairing and 1:1 chats; groups and ceremonies allow up to MAX_MEMBERS.
  const config = { appId: APP_ID, password, maxUsers, relayConfig: { urls: relays } }
  // Groups: members who can't connect directly reach each other through members who can
  // (Trystero scale(): multi-hop, still signed + encrypted end to end). Spec v4 D1.
  if (relayThroughPeers) config.use = [scale()]
  if (turn.servers.length) config.turnConfig = turn.servers
  if (relayOnly()) config.rtcConfig = { iceTransportPolicy: 'relay' }
  return config
}

// What WebRTC actually chose for this connection, from its own stats.
async function pathType(connection) {
  if (!connection) return 'unknown'
  const stats = await connection.getStats().catch(() => null)
  if (!stats) return 'unknown'
  let pair = null
  stats.forEach((s) => {
    if (s.type === 'transport' && s.selectedCandidatePairId)
      pair = stats.get(s.selectedCandidatePairId)
  })
  if (!pair) stats.forEach((s) => s.type === 'candidate-pair' && s.nominated && (pair ??= s))
  if (!pair) return 'unknown'
  const types = [stats.get(pair.localCandidateId), stats.get(pair.remoteCandidateId)].map(
    (c) => c?.candidateType,
  )
  if (types.includes('relay')) return 'relayed (TURN)'
  if (types.every((t) => t === 'host')) return 'direct (local network)'
  return 'direct (through NAT)'
}

function recordError(code, channelId) {
  errors.unshift({ at: Date.now(), code, channelId })
  errors.length = Math.min(errors.length, MAX_ERRORS)
  errorListeners.forEach((fn) => fn(code, channelId))
}

export function onError(fn) {
  errorListeners.add(fn)
  return () => errorListeners.delete(fn)
}

// Trystero only exposes our persistent userId through a room, so join a throwaway room
// (random id + random password), read our identity, and leave. It gets NO relays: it never
// touches the network, so it can't leak anything or spam the console with socket warnings.
let identityP = null
export function loadIdentity() {
  identityP ??= (async () => {
    const room = joinRoom(roomConfig(randomBase64url(32), []), randomBase64url(16))
    try {
      const self = await room.getSelf()
      return { userId: self.userId, peerId: self.peerId, persistence: self.identityPersistence }
    } finally {
      room.leave().catch(() => {})
    }
  })()
  identityP.catch(() => (identityP = null))
  return identityP
}

// ---- 1:1 chat channels -------------------------------------------------------------------

// Strict peer check: in a 1:1 room only channel.peerUserId counts. Anyone else holding the room
// secret is ignored and counted (net panel "unexpected peers seen"). Group rooms: slots are
// shape-checked here; main.js only shows posts from members (membership can grow while a slot
// is already here, so the member filter can't be a one-time gate).
export function joinChannel(
  channel,
  {
    onPresence,
    onFeed,
    onCarryHave,
    onCarryGive,
    onVaultShare,
    onVaultGive,
    onBallotFwd,
    onBallotHold,
    onBallotPub,
    onEnvHave,
    onEnvSync,
    onEnvGive,
    onEnvPass,
    onRecPiece,
    onRecAck,
    onRecDrop,
    onMoveHello,
    onMoveSeen,
    onMoveNo,
    onMoveYes,
    onMoveCommit,
    onMbFresh,
    onGroupSlot,
    onGroupAct,
  },
) {
  if (rooms.has(channel.id)) return
  const isGroup = channel.type === 'group'
  const room = joinRoom(
    roomConfig(channel.password, relayList, isGroup ? MAX_MEMBERS : 2, isGroup),
    channel.roomId,
  )
  // 1:1 envelopes carried by friends (mailbox.js): in every room, so any friend can carry.
  const env = {
    have: room.makeAction('env:have'),
    sync: room.makeAction('env:sync'), // the whole list (D11); older apps only know `have`
    give: room.makeAction('env:give'),
    pass: room.makeAction('env:pass'), // like `give`, with hops left
  }
  env.have.onMessage((data, { userId }) => onEnvHave?.(userId, data))
  env.sync.onMessage((data, { userId }) => onEnvSync?.(userId, data))
  env.pass.onMessage((data, { userId }) => onEnvPass?.(userId, data))
  env.give.onMessage((data, { userId }) => onEnvGive?.(userId, data))
  // 1:1 only: recovery pieces you keep for each other (recovery.js), only from the friend.
  let direct = null
  if (!isGroup) {
    direct = {
      piece: room.makeAction('rec:piece'),
      ack: room.makeAction('rec:ack'),
      drop: room.makeAction('rec:drop'), // "delete the piece you keep for me" (not chosen)
      // The friend's new phone says "I moved" (from a new id, so not the usual peer check).
      mvhello: room.makeAction('mv:hello'),
      mvok: room.makeAction('mv:ok'),
      // "That's not me" (CAMPFIRE_V1.md 8b): a friend tells my old phone it saw me move; my old
      // phone can answer that it wasn't me.
      mvseen: room.makeAction('mv:seen'),
      mvno: room.makeAction('mv:no'),
      mvyes: room.makeAction('mv:yes'),
      // My commitment to my current move secret, kept by the friend (recovery.js pairScope).
      mvc: room.makeAction('mv:c'), // …or that it was them: the friend switches at once
      // Groups over friend links (CAMPFIRE_V1.md 8b, the network plan): a friend hands over their
      // group record (`g:slot`) and carries group traffic (`g:act`) for groups we share.
      gslot: room.makeAction('g:slot'),
      gact: room.makeAction('g:act'),
      // Fresh keys for carried copies (mailchain.js), while we're both online.
      mbfresh: room.makeAction('mb:fresh'),
    }
    direct.mvhello.onMessage((data, { userId }) => {
      if (userId !== channel.peerUserId) onMoveHello?.(userId, data)
    })
    const fromFriend =
      (fn) =>
      (data, { userId }) => {
        if (userId === channel.peerUserId) fn?.(userId, data)
      }
    direct.piece.onMessage(fromFriend(onRecPiece))
    direct.ack.onMessage(fromFriend(onRecAck))
    direct.drop.onMessage(fromFriend(onRecDrop))
    direct.mvseen.onMessage(fromFriend(onMoveSeen))
    direct.mvno.onMessage(fromFriend(onMoveNo)) // their old phone, about a move I'm holding
    direct.mvyes.onMessage(fromFriend(onMoveYes))
    direct.mvc.onMessage(fromFriend(onMoveCommit))
    direct.gslot.onMessage(fromFriend(onGroupSlot))
    direct.gact.onMessage(fromFriend(onGroupAct))
    direct.mbfresh.onMessage(fromFriend(onMbFresh))
  }
  // Carrying copies (spec v4 D2): inventories and missing posts, member to member.
  let carry = null
  if (isGroup) {
    carry = {
      have: room.makeAction('carry:have'),
      give: room.makeAction('carry:give'),
      // Vault: a holder's key piece (at creation), and a piece sent to whoever is opening it.
      vshare: room.makeAction('vault:share'),
      vgive: room.makeAction('vault:give'),
      // Secret ballots (pollnet.js): sealed hand-off to a relay, relay to holder, publication.
      bfwd: room.makeAction('bal:fwd'),
      bhold: room.makeAction('bal:hold'),
      bpub: room.makeAction('bal:pub'),
    }
    carry.have.onMessage((data, { userId }) => onCarryHave?.(userId, data))
    carry.give.onMessage((data, { userId }) => onCarryGive?.(userId, data))
    carry.vshare.onMessage((data, { userId }) => onVaultShare?.(userId, data))
    carry.vgive.onMessage((data, { userId }) => onVaultGive?.(userId, data))
    carry.bfwd.onMessage((data, { userId }) => onBallotFwd?.(userId, data))
    carry.bhold.onMessage((data, { userId }) => onBallotHold?.(userId, data))
    carry.bpub.onMessage((data, { userId }) => onBallotPub?.(userId, data))
  }
  // One signed slot per person in this room. Initial value null = "nothing written yet": it is
  // never broadcast, so a fresh start can't overwrite anything. We only write on a real send.
  // Trystero 0.27 drops a user's slot when they go offline, and never hands your own old slot
  // back after you reopen (checked in state.mjs): vault.js keeps the posts, seedOwnSlot
  // re-publishes our own.
  const feed = room.makeUserState('feed', null, {
    maxBytes: MAX_SLOT_BYTES,
    // Strict peer check: only the two members' slots, and only well-formed ones.
    validate: (next, ctx) =>
      isGroup
        ? validateGroupSlot(next, Date.now())
        : channel.members.includes(ctx.userId) && validate(next),
  })
  feed.onChange(
    (value, ctx) => {
      if (!value || (!isGroup && !channel.members.includes(ctx.userId))) return
      // Each post is checked on its own (rule C1): a bad one is dropped, the rest still count.
      const now = Date.now()
      onFeed(ctx.userId, isGroup ? cleanGroupSlot(value, now) : cleanSlot(value, now))
    },
    { replay: true },
  )
  rooms.set(channel.id, { room, channel, feed, carry, env, direct })
  room.onUserJoin(({ userId }) => {
    if (isGroup) {
      if (!channel.members.includes(userId)) unexpectedPeers++ // may be a brand-new member
      return onPresence(true, userId)
    }
    if (userId !== channel.peerUserId) {
      unexpectedPeers++
      recordError('unexpected-peer', channel.id)
      return
    }
    onPresence(true)
  })
  room.onUserLeave(({ userId }) => {
    if (isGroup || userId === channel.peerUserId) onPresence(false)
  })
  room.onError((err) => recordError(err.code, channel.id))
}

// Append a post to our own slot. Builds from what our slot currently holds (never from an
// empty default once something is there), prunes, and lets Trystero sign + sync it.
export async function postToChannel(channelId, name, post, keepMs) {
  const entry = rooms.get(channelId)
  if (!entry) throw new Error('Not connected')
  const now = Date.now()
  await entry.feed.set((prev) => ({
    v: 1,
    name,
    posts: prune([...(prev?.posts ?? []), post], now, keepMs),
  }))
}

// Startup: put our own stored posts back into our slot, so a friend who comes online later
// still receives them (Trystero never hands our old slot back). Only with something to say:
// an empty slot is never written. Spec v3 D1.
export async function seedOwnSlot(channelId, name, posts, keepMs) {
  const entry = rooms.get(channelId)
  const kept = prune(posts, Date.now(), keepMs)
  if (!entry || !kept.length) return
  await entry.feed.set((prev) => ({
    v: 1,
    name,
    posts: prune([...(prev?.posts ?? []), ...kept], Date.now(), keepMs).filter(
      (p, i, all) => all.findIndex((q) => q.id === p.id) === i,
    ),
  }))
}

// 1:1: publish a one-per-person post ('got', 'reacts', 'profile'), replacing our previous one.
export async function setSingle(channelId, name, post, keepMs) {
  const entry = rooms.get(channelId)
  if (!entry) throw new Error('Not connected')
  await entry.feed.set((prev) => ({
    v: 1,
    name,
    posts: prune(withSingle(prev?.posts ?? [], post), Date.now(), keepMs),
  }))
}
export const setGot = setSingle

// 1:1 unsend: drop the post from our slot (so it stops reaching anyone) and say so.
export async function unsendFromChannel(channelId, name, targetId, unsend, keepMs) {
  const entry = rooms.get(channelId)
  if (!entry) throw new Error('Not connected')
  await entry.feed.set((prev) => ({
    v: 1,
    name,
    posts: prune(
      [...(prev?.posts ?? []).filter((p) => p.id !== targetId), unsend],
      Date.now(),
      keepMs,
    ),
  }))
}

// Send a carry message ('have' | 'give') to one member in a group room.
export async function sendCarry(channelId, kind, userId, data) {
  const entry = rooms.get(channelId)
  const target = entry?.room.getUsers()[userId]?.peerIds
  if (!entry?.carry || !target?.length) return
  await entry.carry[kind].send(data, { target })
}

// "Got it" to a friend's new phone (it's in our old room under its new id).
export async function sendMoveOk(channelId, newUserId) {
  const entry = rooms.get(channelId)
  const target = entry?.room.getUsers()[newUserId]?.peerIds
  if (!entry?.direct || !target?.length) return false
  await entry.direct.mvok.send({ ok: true }, { target })
  return true
}

// My old phone answers a friend: "That's not me" (the move to `to` wasn't mine).
export async function sendNotMe(channelId, to) {
  const entry = rooms.get(channelId)
  const target = entry?.room.getUsers()[entry.channel.peerUserId]?.peerIds
  if (!entry?.direct || !target?.length) return false
  await entry.direct.mvno.send({ to }, { target })
  return true
}

// Recovery ('piece' | 'ack') to the friend in a 1:1 room.
export async function sendDirect(channelId, kind, data) {
  const entry = rooms.get(channelId)
  const target = entry?.room.getUsers()[entry.channel.peerUserId]?.peerIds
  if (!entry?.direct || !target?.length) return false
  await entry.direct[kind].send(data, { target })
  return true
}

// Envelopes ('have' | 'give') to one person in any room.
export async function sendEnv(channelId, kind, userId, data) {
  const entry = rooms.get(channelId)
  const target = entry?.room.getUsers()[userId]?.peerIds
  if (!entry?.env || !target?.length) return
  await entry.env[kind].send(data, { target })
}

// Everyone online in each room right now: [[channelId, userId]] (not counting me).
export function everyoneHere() {
  const out = []
  for (const [channelId, { room, channel }] of rooms) {
    for (const userId of Object.keys(room.getUsers())) {
      if (
        channel.type === 'group' ? channel.members.includes(userId) : userId === channel.peerUserId
      )
        out.push([channelId, userId])
    }
  }
  return out
}

// Group slots: replace our own slot (callers build + sign it first).
export async function setOwnSlot(channelId, value) {
  const entry = rooms.get(channelId)
  if (!entry) return // not in that room (groups over friend links): friends carry it instead
  await entry.feed.set(value)
}

// To a friend, over our 1:1 room: 'slot' (my record for a group we share) or 'act' (group
// traffic). Resolves true if they're here and it was sent.
export async function sendToFriend(friendId, kind, data, via = [], direct = true) {
  // Our 1:1 room first (unless told not to), then any private group link with them.
  for (const channelId of [...(direct ? [`direct:${friendId}`] : []), ...via]) {
    const entry = rooms.get(channelId)
    const target = entry?.room.getUsers()[friendId]?.peerIds
    if (!entry?.direct || !target?.length) continue
    await entry.direct[kind === 'slot' ? 'gslot' : 'gact'].send(data, { target })
    return true
  }
  return false
}

export const ownSlot = (channelId) => rooms.get(channelId)?.feed.get() ?? null
export const inRoom = (channelId) => rooms.has(channelId)

// Re-set our slot only if pruning would drop something (past retention or over the cap).
export async function pruneOwnSlots(keepMs) {
  const now = Date.now()
  for (const { feed } of rooms.values()) {
    const mine = feed.get() // own slot (or null if we haven't written yet)
    if (!mine) continue
    const kept = prune(mine.posts, now, keepMs)
    if (kept.length !== mine.posts.length) await feed.set({ ...mine, posts: kept }).catch(() => {})
  }
}

// "Forget all messages": empty our own slot everywhere we've written one.
export async function clearOwnSlots() {
  await Promise.all(
    [...rooms.values()].map(({ feed }) => {
      const mine = feed.get()
      return mine?.posts.length ? feed.set({ ...mine, posts: [] }).catch(() => {}) : null
    }),
  )
}

export async function leaveChannel(channelId) {
  const entry = rooms.get(channelId)
  if (!entry) return
  rooms.delete(channelId)
  await entry.room.leave().catch(() => {})
}

export function leaveAll() {
  for (const id of [...rooms.keys()]) leaveChannel(id)
}

export function isOnline(channelId) {
  const entry = rooms.get(channelId)
  return Boolean(entry && entry.room.getUsers()[entry.channel.peerUserId])
}

// Group rooms: which members are here right now (not counting us).
export function onlineMembers(channelId) {
  const entry = rooms.get(channelId)
  if (!entry) return []
  const users = entry.room.getUsers()
  return entry.channel.members.filter((id) => users[id])
}

export function channelIds() {
  return [...rooms.keys()]
}

// Snapshot for the net panel. Pings only the expected peer.
export async function getNetInfo() {
  const self = await loadIdentity().catch(() => null)
  const channels = await Promise.all(
    [...rooms.values()].map(async ({ room, channel }) => {
      const peers = Object.entries(room.getPeers())
        .filter(([, info]) =>
          channel.type === 'group'
            ? channel.members.includes(info.userId)
            : info.userId === channel.peerUserId,
        )
        .map(async ([peerId, info]) => ({
          path: info.direct ? await pathType(info.connection) : `via ${info.hops} hops`,
          state: info.connection?.connectionState ?? 'relayed',
          pingMs: await room.ping(peerId).catch(() => null),
        }))
      return { channelId: channel.id, label: channel.label, peers: await Promise.all(peers) }
    }),
  )
  // Which signaling relays this device can actually reach right now (1 = OPEN).
  const sockets = getRelaySockets()
  const relays = relayList.map((url) => {
    const socket = sockets[url] ?? sockets[`${url}/`]
    const state = !socket ? 'not connected' : socket.readyState === 1 ? 'connected' : 'connecting'
    return { url, state }
  })
  const turnStatus = relayOnly() ? `${turn.status} (relay-only test mode)` : turn.status
  return { self, relays, turn: turnStatus, channels, errors: [...errors], unexpectedPeers }
}

// For the uptime log: how many signaling relays are open, and how many rooms have someone in
// them right now. Counts only.
export function connectivity() {
  const sockets = Object.values(getRelaySockets())
  let rooms_ = 0
  for (const { room, channel } of rooms.values()) {
    const users = room.getUsers()
    const here =
      channel.type === 'group'
        ? channel.members.some((id) => users[id])
        : Boolean(users[channel.peerUserId])
    if (here) rooms_++
  }
  return { relays: sockets.filter((s) => s?.readyState === 1).length, roomsWithSomeone: rooms_ }
}

// Diagnostic: can this device open a WebSocket to each relay at all? Independent of rooms, so
// it works with no friends. Opens, times the handshake, closes cleanly. Sends nothing.
export function testRelays(timeoutMs = 6000) {
  return Promise.all(
    relayList.map(
      (url) =>
        new Promise((resolve) => {
          const started = performance.now()
          let ws
          const done = (result) => {
            clearTimeout(timer)
            resolve({ url, result })
          }
          const timer = setTimeout(() => {
            ws?.close()
            done('unreachable (timeout)')
          }, timeoutMs)
          try {
            ws = new WebSocket(url)
          } catch {
            return done('blocked')
          }
          ws.onopen = () => {
            done(`reachable (${Math.round(performance.now() - started)} ms)`)
            ws.close()
          }
          ws.onerror = () => done('unreachable')
        }),
    ),
  )
}

// ---- Pairing -----------------------------------------------------------------------------

// Two phones meet in a room derived from the one-time pairSecret. The scanner passes
// expectUserId (the inviter's userId from the QR) and ignores anyone else.
// Living QR (spec v4 D4): a hello may carry the scanned frame, or tell the scanner its frame
// was stale. Only well-typed values get through.
function helloExtras(data) {
  const frame =
    data && Number.isSafeInteger(data.c) && typeof data.t === 'string' && data.t.length === 16
      ? { c: data.c, t: data.t }
      : null
  // A ceremony joiner's ballot key (groups.js cleanBkeys checks it before use).
  const bkey = typeof data?.bkey === 'string' && /^[A-Za-z0-9_-]{43}$/.test(data.bkey)
  return { frame, stale: data?.stale === true, bkey: bkey ? data.bkey : null }
}

export function startPairing(
  channel,
  { expectUserId, onPartner, onHello, onConfirm, onPartnerLeft, onMismatch, onError: onRoomError },
) {
  const room = joinRoom(roomConfig(channel.password), channel.roomId)
  const hello = room.makeAction('pair:hello')
  const confirm = room.makeAction('pair:confirm')
  let partner = null // { userId, peerId } — verified by Trystero's identity handshake

  room.onUserJoin(({ userId, peerId }) => {
    if (expectUserId && userId !== expectUserId) return onMismatch()
    if (partner) {
      if (partner.userId === userId) partner.peerId = peerId // same friend reconnected
      return
    }
    partner = { userId, peerId }
    onPartner(userId)
  })
  room.onUserLeave(({ userId }) => {
    if (partner?.userId === userId) onPartnerLeft()
  })
  hello.onMessage((data, { userId }) => {
    if (partner?.userId !== userId) return
    onHello(typeof data?.name === 'string' ? data.name : '', helloExtras(data))
  })
  confirm.onMessage((data, { userId }) => {
    if (partner?.userId === userId && data?.ok === true) onConfirm()
  })
  room.onError((err) => {
    recordError(err.code, channel.id)
    onRoomError(err.code)
  })

  return {
    sendHello: (name, extras = {}) => hello.send({ name, ...extras }, { target: partner.peerId }),
    sendConfirm: () => confirm.send({ ok: true }, { target: partner.peerId }),
    leave: () => room.leave().catch(() => {}),
  }
}

// ---- Recovery (CAMPFIRE_V1.md 5.4) -----------------------------------------------------------
// The room behind a new phone's recovery code. The new phone (target = null) only listens;
// a friend or your old phone (target = the new phone's id) sends to it once it's here.
// Actions: 'rec:give' (a sealed piece), 'rec:move' (the whole backup, from your old phone).
export function startRecoveryRoom(channel, { target = null, onGive, onMove, onArrive }) {
  const room = joinRoom(roomConfig(channel.password, relayList, 8), channel.roomId)
  const give = room.makeAction('rec:give')
  const move = room.makeAction('rec:move')
  give.onMessage((data, { userId }) => onGive?.(userId, data))
  move.onMessage((data, { userId }) => onMove?.(userId, data))
  room.onUserJoin(({ userId }) => {
    if (target && userId === target) onArrive?.()
  })
  room.onError((err) => recordError(err.code, channel.id))
  const send = async (action, data) => {
    const peers = room.getUsers()[target]?.peerIds
    if (!target || !peers?.length) return false
    await action.send(data, { target: peers })
    return true
  }
  return {
    sendGive: (data) => send(give, data),
    sendMove: (data) => send(move, data),
    leave: () => room.leave().catch(() => {}),
  }
}

// A restored phone tells a friend "I moved", in the 1:1 room it shared with them under its old
// id (`channel` = directChannel(oldId, friend)). Only the friend counts here.
// After a friend moved: keep an ear in our old room with their old phone for a while. If that
// phone shows up, tell it about the move (`seen`); if it answers "That's not me", undo it.
// `channel.peerUserId` = the friend's old id; only that phone counts.
export function joinWatchRoom(channel, { to, onNotMe }) {
  const room = joinRoom(roomConfig(channel.password, relayList, 2), channel.roomId)
  const seen = room.makeAction('mv:seen')
  const no = room.makeAction('mv:no')
  const tell = () => {
    const peers = room.getUsers()[channel.peerUserId]?.peerIds
    if (peers?.length) seen.send({ to }, { target: peers }).catch(() => {})
  }
  room.onUserJoin(({ userId }) => {
    if (userId === channel.peerUserId) tell()
  })
  no.onMessage((data, { userId }) => {
    if (userId === channel.peerUserId && data?.to === to) onNotMe()
  })
  const timer = setInterval(tell, 60_000)
  return {
    leave: () => {
      clearInterval(timer)
      room.leave().catch(() => {})
    },
  }
}

export function joinMoveRoom(channel, { onArrive, onOk }) {
  const room = joinRoom(roomConfig(channel.password, relayList, 3), channel.roomId)
  const hello = room.makeAction('mv:hello')
  const ok = room.makeAction('mv:ok')
  ok.onMessage((data, { userId }) => {
    if (userId === channel.peerUserId && data?.ok === true) onOk()
  })
  room.onUserJoin(({ userId }) => {
    if (userId === channel.peerUserId) onArrive()
  })
  return {
    sendHello: async (data) => {
      const peers = room.getUsers()[channel.peerUserId]?.peerIds
      if (!peers?.length) return false
      await hello.send(data, { target: peers })
      return true
    },
    leave: () => room.leave().catch(() => {}),
  }
}

// ---- Group ceremony (spec v3 D4) -----------------------------------------------------------
// The host shows a QR; everyone present scans it and lands in this short-lived room. Each
// person compares words with the host; when BOTH sides confirm, the host sends that person the
// group (name + secret + members) directly over the encrypted WebRTC channel.
// Action names: 'cer:hello' {name}, 'cer:ok' {ok}, 'cer:welcome' {group}.
export function startCeremony(channel, handlers) {
  const {
    hostUserId,
    isHost,
    onJoin,
    onLeave,
    onHello,
    onOk,
    onWelcome,
    onError: onRoomError,
  } = handlers
  const room = joinRoom(roomConfig(channel.password, relayList, MAX_MEMBERS + 1), channel.roomId)
  const hello = room.makeAction('cer:hello')
  const ok = room.makeAction('cer:ok')
  const welcome = room.makeAction('cer:welcome')
  const peers = new Map() // userId -> peerId (verified by Trystero's identity handshake)

  room.onUserJoin(({ userId, peerId }) => {
    // A scanner only deals with the host; the host deals with everyone who has the code.
    if (!isHost && userId !== hostUserId) return
    peers.set(userId, peerId)
    onJoin(userId)
  })
  room.onUserLeave(({ userId }) => {
    if (peers.delete(userId)) onLeave(userId)
  })
  hello.onMessage((data, { userId }) => {
    if (!peers.has(userId)) return
    onHello(userId, typeof data?.name === 'string' ? data.name : '', helloExtras(data))
  })
  ok.onMessage((data, { userId }) => {
    if (peers.has(userId) && data?.ok === true) onOk(userId)
  })
  welcome.onMessage((data, { userId }) => {
    if (!isHost && userId === hostUserId) onWelcome(data)
  })
  room.onError((err) => {
    recordError(err.code, channel.id)
    onRoomError(err.code)
  })

  const to = (userId) => ({ target: peers.get(userId) })
  return {
    sendHello: (userId, name, extras = {}) => hello.send({ name, ...extras }, to(userId)),
    sendOk: (userId) => ok.send({ ok: true }, to(userId)),
    sendWelcome: (userId, group) => welcome.send(group, to(userId)),
    leave: () => room.leave().catch(() => {}),
  }
}
