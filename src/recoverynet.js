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
//
// Choosing (Mike, 2026-12-05): you can pick your recovery friends yourself, like a recovery
// contact. Then only they hold pieces. Friends who held one before are asked to delete it
// ('drop', repeated until they confirm), and the move secret is replaced, so a backup made
// before can no longer prove a move in a group. (An app that ignores 'drop' still has the old
// backup: holding moves for days, and "That's not me", are the backstop for that.)
import {
  backupFingerprint,
  cleanOldMoveSecrets,
  makeBackup,
  MAX_CHOSEN,
  newGeneration,
  newMoveSecret,
  thresholdFor,
  thresholdForChosen,
  validPiece,
} from './recovery.js'
import { USER_ID_RE } from './pairing.js'

const GEN = 'recovery-gen-v1'
const HELD = 'recovery-held-v1'
const MOVE = 'move-secret-v1'
const MOVE_OLD = 'move-secrets-old-v1' // the last few replaced move secrets
const CHOSEN = 'recovery-chosen-v1' // [userId] or null (everyone met in person)
const DROPS = 'recovery-drops-v1' // [userId]: asked to delete the piece they hold for me
// Even when nothing changed, hand out a fresh generation now and then (new key, fresh member
// lists, faces) so old pieces age out.
const REFRESH_MS = 30 * 24 * 60 * 60 * 1000

export function createRecoveryNet(deps) {
  let gen = null // { bid, ts, k, n, fp, pieces: { userId: piece }, acked: { userId: bid } }
  let held = {} // ownerUserId -> piece I keep for them
  let moveSecret = null
  let oldMoveSecrets = []
  let chosen = null
  let drops = []
  let loaded = null
  let busy = Promise.resolve()

  const load = () =>
    (loaded ??= (async () => {
      gen = (await deps.load(GEN).catch(() => null)) ?? null
      const h = await deps.load(HELD).catch(() => null)
      held = h && typeof h === 'object' ? h : {}
      const c = await deps.load(CHOSEN).catch(() => null)
      chosen = Array.isArray(c) ? c.filter((id) => USER_ID_RE.test(id)).slice(0, MAX_CHOSEN) : null
      const d = await deps.load(DROPS).catch(() => null)
      drops = Array.isArray(d) ? d.filter((id) => USER_ID_RE.test(id)) : []
      oldMoveSecrets = cleanOldMoveSecrets(await deps.load(MOVE_OLD).catch(() => null))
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
      const met = deps.friends().map((c) => c.userId)
      const ids = chosen ? met.filter((id) => chosen.includes(id)) : met
      const k = chosen ? thresholdForChosen(ids.length) : thresholdFor(ids.length)
      const now = deps.now()
      // Anyone who held a piece and no longer should: ask them to delete it, and replace the
      // move secret their copy of the backup carries.
      const gone = Object.keys(gen?.pieces ?? {}).filter((id) => !ids.includes(id))
      if (gone.length) {
        drops = [...new Set([...drops, ...gone])]
        await deps.save(DROPS, drops)
        oldMoveSecrets = cleanOldMoveSecrets([...oldMoveSecrets, moveSecret])
        await deps.save(MOVE_OLD, oldMoveSecrets)
        moveSecret = newMoveSecret()
        await deps.save(MOVE, moveSecret)
      }
      const backup = makeBackup(
        {
          me: deps.me(),
          contacts: deps.contacts(),
          groups: deps.groups(),
          moveSecret,
          oldMoveSecrets,
        },
        now,
      )
      const fp = fingerprintOf(backup, ids)
      if (!k) {
        if (gen) {
          gen = null
          await deps.save(GEN, null)
        }
        return
      }
      if (gen && gen.fp === fp && now - gen.ts < REFRESH_MS) return
      const made = await newGeneration(backup, ids, now, k)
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
      for (const id of [...ids, ...drops]) await offer(id)
    })

  // A friend is here: give them their piece of the current generation, unless they have it.
  async function offer(userId) {
    await load()
    if (drops.includes(userId)) await deps.send(userId, 'drop', { drop: true }).catch(() => false)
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

  // A friend no longer wants me to keep their piece (they chose others): delete it.
  async function onDrop(userId, data) {
    await load()
    if (data?.drop !== true || !held[userId]) {
      if (data?.drop === true) await deps.send(userId, 'ack', { dropped: true }).catch(() => false)
      return
    }
    const next = { ...held }
    delete next[userId]
    held = next
    await deps.save(HELD, held)
    await deps.send(userId, 'ack', { dropped: true }).catch(() => false)
  }

  async function onAck(userId, data) {
    await load()
    if (data?.dropped === true && drops.includes(userId)) {
      drops = drops.filter((id) => id !== userId)
      await deps.save(DROPS, drops)
      return
    }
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
    // Nobody left to ask once they're no longer a contact at all (no room to reach them in).
    const contactIds = new Set(deps.contacts().map((c) => c.userId))
    if (drops.some((id) => !contactIds.has(id))) {
      drops = drops.filter((id) => contactIds.has(id))
      await deps.save(DROPS, drops)
    }
    const kept = Object.fromEntries(Object.entries(held).filter(([id]) => friendIds.has(id)))
    if (Object.keys(kept).length === Object.keys(held).length) return
    held = kept
    await deps.save(HELD, held)
  }

  // For Settings: how protected you are, and how many friends you protect.
  function status() {
    const friends = deps.friends()
    const met = friends.length
    const picked = chosen ? friends.filter((c) => chosen.includes(c.userId)).length : met
    const k = chosen ? thresholdForChosen(picked) : thresholdFor(met)
    return {
      met,
      chosen: chosen ? [...chosen] : null,
      picked,
      k,
      waitingToForget: drops.length,
      needMore: k ? 0 : Math.max(0, 2 - picked),
      holders: gen ? Object.values(gen.acked).filter((b) => b === gen.bid).length : 0,
      holding: Object.keys(held).length,
    }
  }

  // Pick recovery friends (null = everyone met in person). Takes effect at once.
  async function choose(ids) {
    await load()
    if (ids !== null) {
      const met = new Set(deps.friends().map((c) => c.userId))
      const clean = [...new Set(ids)].filter((id) => met.has(id))
      if (!thresholdForChosen(clean.length)) throw new Error('Pick 2 to 7 friends')
      ids = clean
    }
    chosen = ids
    await deps.save(CHOSEN, chosen)
    await refresh()
  }

  return {
    load,
    refresh,
    choose,
    offer,
    onPiece,
    onDrop,
    onAck,
    tidy,
    status,
    heldFor: (userId) => held[userId] ?? null,
    moveSecret: () => moveSecret,
    oldMoveSecrets: () => [...oldMoveSecrets],
  }
}
