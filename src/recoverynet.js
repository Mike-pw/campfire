// Social recovery on the wire (CAMPFIRE_V1.md 5.4 "Recovery and moving phones"): handing your
// pieces to friends you met in person, and keeping theirs. The crypto is in recovery.js.
// Dependencies are injected so this is unit-tested without rooms or storage.
//
// deps = {
//   load(name) / save(name, value): encrypted on-device storage (vault shares),
//   me(): { userId, name, face }, friends(): contacts met in person, contacts(): all contacts,
//   groups(): groups, send(userId, kind, data): to that friend's 1:1 room if they're here
//   (resolves true if sent), now()
// }
import {
  backupFingerprint,
  makeBackup,
  newGeneration,
  newMoveSecret,
  thresholdFor,
  validPiece,
} from './recovery.js'

const GEN = 'recovery-gen-v1'
const HELD = 'recovery-held-v1'
const MOVE = 'move-secret-v1'
// Even when nothing changed, hand out a fresh generation now and then (new key, fresh member
// lists, faces) so old pieces age out.
const REFRESH_MS = 30 * 24 * 60 * 60 * 1000

export function createRecoveryNet(deps) {
  let gen = null // { bid, ts, k, n, fp, pieces: { userId: piece }, acked: { userId: bid } }
  let held = {} // ownerUserId -> piece I keep for them
  let moveSecret = null
  let loaded = null
  let busy = Promise.resolve()

  const load = () =>
    (loaded ??= (async () => {
      gen = (await deps.load(GEN).catch(() => null)) ?? null
      const h = await deps.load(HELD).catch(() => null)
      held = h && typeof h === 'object' ? h : {}
      moveSecret = await deps.load(MOVE).catch(() => null)
      if (typeof moveSecret !== 'string') {
        moveSecret = newMoveSecret()
        await deps.save(MOVE, moveSecret)
      }
    })())

  // One change at a time (a generation takes a moment to seal).
  const serial = (fn) => (busy = busy.then(fn, fn))

  const fingerprintOf = (backup, friendIds) =>
    JSON.stringify([backupFingerprint(backup), [...friendIds].sort()])

  // Recompute what friends should hold; hand out a new generation if it changed.
  const refresh = () =>
    serial(async () => {
      await load()
      const friends = deps.friends()
      const ids = friends.map((c) => c.userId)
      const now = deps.now()
      const backup = makeBackup(
        { me: deps.me(), contacts: deps.contacts(), groups: deps.groups(), moveSecret },
        now,
      )
      const fp = fingerprintOf(backup, ids)
      if (!thresholdFor(ids.length)) {
        if (gen) {
          gen = null
          await deps.save(GEN, null)
        }
        return
      }
      if (gen && gen.fp === fp && now - gen.ts < REFRESH_MS) return
      const made = await newGeneration(backup, ids, now)
      gen = {
        bid: made.bid,
        ts: made.ts,
        k: made.k,
        n: made.n,
        fp,
        pieces: Object.fromEntries(made.pieces),
        acked: {},
      }
      await deps.save(GEN, gen)
      for (const id of ids) await offer(id)
    })

  // A friend is here: give them their piece of the current generation, unless they have it.
  async function offer(userId) {
    await load()
    const piece = gen?.pieces[userId]
    if (!piece || gen.acked[userId] === gen.bid) return false
    return deps.send(userId, 'piece', piece).catch(() => false)
  }

  // A friend's piece for me to keep. Only from friends I met in person; newest wins.
  async function onPiece(userId, piece) {
    await load()
    if (!validPiece(piece) || !deps.friends().some((c) => c.userId === userId)) return
    const mine = held[userId]
    if (!mine || piece.ts > mine.ts || piece.bid === mine.bid) {
      held = { ...held, [userId]: piece }
      await deps.save(HELD, held)
    }
    await deps.send(userId, 'ack', { bid: piece.bid }).catch(() => false)
  }

  async function onAck(userId, data) {
    await load()
    if (!gen || data?.bid !== gen.bid || !gen.pieces[userId]) return
    if (gen.acked[userId] === gen.bid) return
    gen = { ...gen, acked: { ...gen.acked, [userId]: gen.bid } }
    await deps.save(GEN, gen)
  }

  // Forget pieces kept for people who are no longer friends (removed, or moved to a new id:
  // their new phone hands out a new generation).
  async function tidy() {
    await load()
    const friendIds = new Set(deps.friends().map((c) => c.userId))
    const kept = Object.fromEntries(Object.entries(held).filter(([id]) => friendIds.has(id)))
    if (Object.keys(kept).length === Object.keys(held).length) return
    held = kept
    await deps.save(HELD, held)
  }

  // For Settings: how protected you are, and how many friends you protect.
  function status() {
    const met = deps.friends().length
    const k = thresholdFor(met)
    return {
      met,
      k,
      needMore: k ? 0 : Math.max(0, 2 - met),
      holders: gen ? Object.values(gen.acked).filter((b) => b === gen.bid).length : 0,
      holding: Object.keys(held).length,
    }
  }

  return {
    load,
    refresh,
    offer,
    onPiece,
    onAck,
    tidy,
    status,
    heldFor: (userId) => held[userId] ?? null,
    moveSecret: () => moveSecret,
  }
}
