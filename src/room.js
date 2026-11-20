// The ONLY module that imports Trystero. Everything else uses the small interface below,
// so the networking library stays swappable.
import { getRelaySockets, joinRoom } from 'trystero'
import { APP_ID, RELAYS, TURN_CONFIG } from './config.js'
import { randomBase64url } from './crypto.js'

const MAX_ERRORS = 10
const rooms = new Map() // channel.id -> { room, channel }
const errors = [] // last MAX_ERRORS { at, code, channelId } — codes only, never secrets
const errorListeners = new Set()
let unexpectedPeers = 0

function roomConfig(password, relays = RELAYS) {
  // maxUsers 2: every POC room (pairing or 1:1 chat) holds exactly two people.
  const config = { appId: APP_ID, password, maxUsers: 2, relayConfig: { urls: relays } }
  if (TURN_CONFIG) config.turnConfig = TURN_CONFIG
  return config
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

// Strict peer check: only channel.peerUserId counts. Anyone else holding the room secret is
// ignored and counted (net panel "unexpected peers seen").
export function joinChannel(channel, { onPresence }) {
  if (rooms.has(channel.id)) return
  const room = joinRoom(roomConfig(channel.password), channel.roomId)
  rooms.set(channel.id, { room, channel })
  room.onUserJoin(({ userId }) => {
    if (userId !== channel.peerUserId) {
      unexpectedPeers++
      recordError('unexpected-peer', channel.id)
      return
    }
    onPresence(true)
  })
  room.onUserLeave(({ userId }) => {
    if (userId === channel.peerUserId) onPresence(false)
  })
  room.onError((err) => recordError(err.code, channel.id))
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

export function channelIds() {
  return [...rooms.keys()]
}

// Snapshot for the net panel. Pings only the expected peer.
export async function getNetInfo() {
  const self = await loadIdentity().catch(() => null)
  const channels = await Promise.all(
    [...rooms.values()].map(async ({ room, channel }) => {
      const peers = Object.entries(room.getPeers())
        .filter(([, info]) => info.userId === channel.peerUserId)
        .map(async ([peerId, info]) => ({
          direct: info.direct,
          hops: info.hops,
          state: info.connection?.connectionState ?? 'relayed',
          pingMs: await room.ping(peerId).catch(() => null),
        }))
      return { channelId: channel.id, label: channel.label, peers: await Promise.all(peers) }
    }),
  )
  // Which signaling relays this device can actually reach right now (1 = OPEN).
  const sockets = getRelaySockets()
  const relays = RELAYS.map((url) => {
    const socket = sockets[url] ?? sockets[`${url}/`]
    const state = !socket ? 'not connected' : socket.readyState === 1 ? 'connected' : 'connecting'
    return { url, state }
  })
  return { self, relays, channels, errors: [...errors], unexpectedPeers }
}

// ---- Pairing -----------------------------------------------------------------------------

// Two phones meet in a room derived from the one-time pairSecret. The scanner passes
// expectUserId (the inviter's userId from the QR) and ignores anyone else.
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
    if (partner?.userId === userId) onHello(typeof data?.name === 'string' ? data.name : '')
  })
  confirm.onMessage((data, { userId }) => {
    if (partner?.userId === userId && data?.ok === true) onConfirm()
  })
  room.onError((err) => {
    recordError(err.code, channel.id)
    onRoomError(err.code)
  })

  return {
    sendHello: (name) => hello.send({ name }, { target: partner.peerId }),
    sendConfirm: () => confirm.send({ ok: true }, { target: partner.peerId }),
    leave: () => room.leave().catch(() => {}),
  }
}
