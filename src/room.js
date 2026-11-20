// The ONLY module that imports Trystero. Everything else uses the small interface below,
// so the networking library stays swappable.
import { joinRoom } from 'trystero'
import { APP_ID, RELAYS, TURN_CONFIG } from './config.js'
import { randomBase64url } from './crypto.js'

function roomConfig(password, maxUsers) {
  const config = { appId: APP_ID, password, maxUsers, relayConfig: { urls: RELAYS } }
  if (TURN_CONFIG) config.turnConfig = TURN_CONFIG
  return config
}

// TEMPORARY (M1): Trystero only exposes our persistent userId through a room, so join a
// throwaway room (random id + random password: nobody can find or decrypt it), read our
// identity, and leave. Replaced by the real per-contact rooms in M2.
export async function loadIdentity() {
  const room = joinRoom(roomConfig(randomBase64url(32), 2), randomBase64url(16))
  try {
    const self = await room.getSelf()
    return { userId: self.userId, peerId: self.peerId, persistence: self.identityPersistence }
  } finally {
    room.leave().catch(() => {})
  }
}
