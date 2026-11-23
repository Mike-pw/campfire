// Channel registry. A channel = one private room. POC creates only 'direct' (1:1) channels;
// 'group' / 'topic' are future types (docs/FUTURE.md). Every ID/password comes from derive().
import { derive } from './crypto.js'

export async function directChannel(myUserId, contact) {
  // Sorted so both friends derive the same room from the same secret.
  const [a, b] = [myUserId, contact.userId].sort()
  const [roomId, password] = await Promise.all([
    derive('campfire/chat-room/v1', contact.pairSecret, a, b),
    derive('campfire/chat-pw/v1', contact.pairSecret, a, b),
  ])
  return {
    id: `direct:${contact.userId}`,
    type: 'direct',
    roomId,
    password,
    members: [a, b],
    peerUserId: contact.userId,
    label: contact.name,
  }
}

// A private link between two members of a group who met in person (groups over friend links):
// its room comes from a secret only those two can work out (ballot.js linkSecret).
export async function linkChannel(gid, myUserId, peerUserId, secret) {
  const [a, b] = [myUserId, peerUserId].sort()
  const [roomId, password] = await Promise.all([
    derive('campfire/link-room/v1', secret, gid, a, b),
    derive('campfire/link-pw/v1', secret, gid, a, b),
  ])
  return {
    id: `link:${gid}:${peerUserId}`,
    type: 'direct',
    roomId,
    password,
    members: [a, b],
    peerUserId,
    label: '',
  }
}

// Short-lived room where two phones meet to pair. Only holders of pairSecret can find it.
export async function pairingChannel(pairSecret) {
  const [roomId, password] = await Promise.all([
    derive('campfire/pair-room/v1', pairSecret),
    derive('campfire/pair-pw/v1', pairSecret),
  ])
  return { id: 'pairing', type: 'pairing', roomId, password }
}

// A group's room. Everyone who holds the group secret derives the same room. The id is derived
// too, so every member names the group the same way (and it reveals nothing about the secret).
export async function groupKeys(secret) {
  const [roomId, password, idSource] = await Promise.all([
    derive('campfire/group-room/v1', secret),
    derive('campfire/group-pw/v1', secret),
    derive('campfire/group-id/v1', secret),
  ])
  return { roomId, password, id: idSource.slice(0, 16) }
}

export async function groupChannel(group) {
  const { roomId, password } = await groupKeys(group.secret)
  return {
    id: `group:${group.id}`,
    type: 'group',
    groupId: group.id,
    roomId,
    password,
    members: [...group.members], // main.js keeps this up to date as membership grows
    label: group.name,
  }
}

// Short-lived room where a new phone collects recovery pieces (or a whole backup from your old
// phone). Only holders of the code's session secret can find it.
export async function recoveryChannel(session) {
  const [roomId, password] = await Promise.all([
    derive('campfire/recover-room/v1', session),
    derive('campfire/recover-pw/v1', session),
  ])
  return { id: 'recovery', type: 'recovery', roomId, password }
}

// Short-lived room for a group ceremony (the group QR). Only holders of the code can find it.
export async function ceremonyChannel(code) {
  const [roomId, password] = await Promise.all([
    derive('campfire/ceremony-room/v1', code),
    derive('campfire/ceremony-pw/v1', code),
  ])
  return { id: 'ceremony', type: 'ceremony', roomId, password }
}
