// Carry for all (CAMPFIRE_V1.md D11): the sealed envelopes (mailbox.js) this phone passes along
// for anyone on the network. Forwarded on arrival, so a message hops across phones that are
// already connected. No network or storage code here: everything is injected, so whole chains
// of phones can be unit-tested.
import { KEEP_MS, MAX_GIVE, missing, validEnvelope, validGive, validHave } from './mailbox.js'

const DAY = 24 * 60 * 60 * 1000
export const MAX_CARRY = 5000
export const MAX_CARRY_BYTES = 4 * 1024 * 1024
export const LEGACY_HAVE = 200 // older apps refuse longer `env:have` lists
export const BURST = 2000 // new envelopes accepted from one neighbour at once…
export const PER_HOUR = 1000 // …and how fast that allowance comes back
const ME = 'me'
const ID_RE = /^[A-Za-z0-9_-]{12}$/

export const validSync = (ids) =>
  Array.isArray(ids) &&
  ids.length <= MAX_CARRY &&
  ids.every((id) => typeof id === 'string' && ID_RE.test(id))

const sizeOf = (e) => e.ct.length + 120
// A far-future expiry can't buy an envelope a better place.
const rank = (e, now) => Math.min(e.exp, now + KEEP_MS)

// Keep within limits. Mine first; then each neighbour in turn, so one that floods only
// pushes out its own. entries: Map id -> { env, from }
export function fairTrim(entries, now, max = MAX_CARRY, maxBytes = MAX_CARRY_BYTES) {
  const bySource = new Map()
  for (const entry of entries.values()) {
    const { env, from } = entry
    if (env.exp <= now || env.exp > now + KEEP_MS + DAY) continue
    if (!bySource.has(from)) bySource.set(from, [])
    bySource.get(from).push(entry)
  }
  for (const list of bySource.values()) list.sort((a, b) => rank(b.env, now) - rank(a.env, now))
  const out = new Map()
  let size = 0
  const take = (entry) => {
    const n = sizeOf(entry.env)
    if (out.size >= max || size + n > maxBytes) return false
    out.set(entry.env.id, entry)
    size += n
    return true
  }
  for (const entry of bySource.get(ME) ?? []) if (!take(entry)) return out
  bySource.delete(ME)
  const lists = [...bySource.values()]
  for (let i = 0; lists.some((l) => i < l.length); i++)
    for (const l of lists) if (i < l.length && !take(l[i])) return out
  return out
}

// deps: canRelay() has this person agreed? · here() [[room, userId]] connected now ·
// send(room, kind, userId, data) · deliver(env) opens it if it's mine · changed() save soon ·
// me() my userId · now()
export function createRelayPool(deps) {
  let entries = new Map()
  const allowance = new Map() // userId -> { left, at }

  const allowed = (userId) => {
    const now = deps.now()
    const a = allowance.get(userId) ?? { left: BURST, at: now }
    a.left = Math.min(BURST, a.left + ((now - a.at) / 3_600_000) * PER_HOUR)
    a.at = now
    allowance.set(userId, a)
    if (a.left < 1) return false
    a.left -= 1
    return true
  }
  // What I may hand on: everything once agreed, otherwise only my own.
  const offered = () => {
    const pool = new Map()
    for (const [id, { env, from }] of entries) if (deps.canRelay() || from === ME) pool.set(id, env)
    return pool
  }
  const newest = () => [...offered().values()].sort((a, b) => b.exp - a.exp).slice(0, LEGACY_HAVE)
  const giveAll = (room, userId, envs) => {
    for (let i = 0; i < envs.length; i += MAX_GIVE)
      deps.send(room, 'give', userId, envs.slice(i, i + MAX_GIVE))
  }
  // To everyone connected, once each even if we share several rooms.
  const forward = (envs, except) => {
    const done = new Set([deps.me(), except])
    for (const [room, userId] of deps.here()) {
      if (done.has(userId)) continue
      done.add(userId)
      giveAll(room, userId, envs)
    }
  }
  const offer = (room, userId) => {
    if (!userId || userId === deps.me()) return
    // `sync` is the whole list; `have` is for older apps (newest only).
    deps.send(room, 'sync', userId, [...offered().keys()])
    deps.send(
      room,
      'have',
      userId,
      newest().map((e) => e.id),
    )
  }

  return {
    load(saved) {
      if (!Array.isArray(saved)) return
      const ok = saved.filter((s) => validEnvelope(s?.env) && typeof s.from === 'string')
      entries = fairTrim(new Map(ok.map((s) => [s.env.id, s])), deps.now())
    },
    dump: () => [...entries.values()],
    ids: () => [...entries.keys()],
    offer,
    // Both sides try again now and then, so anything refused for rate isn't lost.
    offerAll() {
      const done = new Set()
      for (const [room, userId] of deps.here()) {
        if (done.has(userId)) continue
        done.add(userId)
        offer(room, userId)
      }
    },
    addMine(env) {
      entries.set(env.id, { env, from: ME })
      entries = fairTrim(entries, deps.now())
      deps.changed(true)
      forward([env], null)
    },
    onHave(room, userId, ids) {
      if (!validHave(ids)) return
      const pool = new Map(newest().map((e) => [e.id, e]))
      for (const chunk of missing(pool, ids)) deps.send(room, 'give', userId, chunk)
    },
    onSync(room, userId, ids) {
      if (!validSync(ids)) return
      for (const chunk of missing(offered(), ids)) deps.send(room, 'give', userId, chunk)
    },
    async onGive(userId, envs) {
      if (!validGive(envs)) return
      const fresh = []
      for (const env of envs) {
        if (entries.has(env.id)) continue
        await deps.deliver(env)
        // Carried even when it was for me: a phone that stopped passing on its own mail would
        // show its neighbours which envelopes were its own.
        if (!deps.canRelay() || entries.has(env.id) || !allowed(userId)) continue
        entries.set(env.id, { env, from: userId })
        fresh.push(env)
      }
      if (!fresh.length) return
      entries = fairTrim(entries, deps.now())
      deps.changed(false)
      const kept = fresh.filter((e) => entries.has(e.id))
      if (kept.length) forward(kept, userId)
    },
  }
}
