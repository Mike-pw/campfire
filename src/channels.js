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

// Short-lived room where two phones meet to pair. Only holders of pairSecret can find it.
export async function pairingChannel(pairSecret) {
  const [roomId, password] = await Promise.all([
    derive('campfire/pair-room/v1', pairSecret),
    derive('campfire/pair-pw/v1', pairSecret),
  ])
  return { id: 'pairing', type: 'pairing', roomId, password }
}
