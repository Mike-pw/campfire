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
// A message stays in its neighbourhood: at most this many hops from its sender, so a phone's load
// depends on the people around it, not on how big the network is.
export const MAX_HOPS = 3
const OLD_APP_HOPS = 1 // older apps don't say; pass theirs on once more at most
const ME = 'me'
const HELD_RE = /^[A-Za-z0-9_-]{12}[0-9]$/ // id + hops left

export const validSync = (ids) =>
  Array.isArray(ids) &&
  ids.length <= MAX_CARRY &&
  ids.every((id) => typeof id === 'string' && HELD_RE.test(id))

export const validPass = (list) =>
  Array.isArray(list) &&
  list.length <= MAX_GIVE &&
  list.every((p) => Number.isInteger(p?.h) && p.h >= 0 && p.h <= 9 && validEnvelope(p.e))

const sizeOf = (e) => e.ct.length + 120
// A far-future expiry can't buy an envelope a better place.
const rank = (e, now) => Math.min(e.exp, now + KEEP_MS)

// Keep within limits. Mine first; then each neighbour in turn, so one that floods only
// pushes out its own. entries: Map id -> { env, from, hops }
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
  const newer = new Set() // people whose app counts hops (they sent a `sync`)

  // What I may hand on: only with hops left, and only my own until agreed.
  const offered = () =>
    [...entries.values()].filter((x) => x.hops > 0 && (deps.canRelay() || x.from === ME))
  const newest = () =>
    offered()
      .map((x) => x.env)
      .sort((a, b) => b.exp - a.exp)
      .slice(0, LEGACY_HAVE)
  const give = (room, userId, list) => {
    for (let i = 0; i < list.length; i += MAX_GIVE) {
      const part = list.slice(i, i + MAX_GIVE)
      if (newer.has(userId))
        deps.send(
          room,
          'pass',
          userId,
          part.map((x) => ({ h: x.hops - 1, e: x.env })),
        )
      else
        deps.send(
          room,
          'give',
          userId,
          part.map((x) => x.env),
        )
    }
  }
  // To everyone connected, once each even if we share several rooms.
  const forward = (list, except) => {
    const going = list.filter((x) => x.hops > 0)
    if (!going.length) return
    const done = new Set([deps.me(), except])
    for (const [room, userId] of deps.here()) {
      if (done.has(userId)) continue
      done.add(userId)
      give(room, userId, going)
    }
  }
  const offer = (room, userId) => {
    if (!userId || userId === deps.me()) return
    // `sync` is everything I hold; `have` is for older apps (newest only).
    deps.send(
      room,
      'sync',
      userId,
      [...entries.values()].map((x) => x.env.id + x.hops),
    )
    deps.send(
      room,
      'have',
      userId,
      newest().map((e) => e.id),
    )
  }
  const receive = async (userId, list) => {
    const fresh = []
    for (const { h, e } of list) {
      const hops = Math.min(h, MAX_HOPS - 1) // nobody can ask for a longer trip
      const held = entries.get(e.id)
      // A copy with more hops left (a shorter route) replaces the one I hold.
      if (held) {
        // Same id but different contents isn't the same message: keep what I have.
        if (held.from === ME || held.hops >= hops || held.env.ct !== e.ct) continue
      } else {
        await deps.deliver(e)
      }
      // Carried even when it was for me: a phone that stopped passing on its own mail would
      // show its neighbours which envelopes were its own.
      if (!deps.canRelay() || (entries.get(e.id)?.hops ?? -1) >= hops || !allowed(userId)) continue
      const entry = { env: held?.env ?? e, from: held?.from ?? userId, hops }
      entries.set(e.id, entry)
      fresh.push(entry)
    }
    if (!fresh.length) return
    entries = fairTrim(entries, deps.now())
    deps.changed(false)
    const kept = fresh.filter((x) => entries.has(x.env.id))
    if (kept.length) forward(kept, userId)
  }

  return {
    load(saved) {
      if (!Array.isArray(saved)) return
      const ok = saved.filter((s) => validEnvelope(s?.env) && typeof s.from === 'string')
      const list = ok.map((s) => {
        const hops = Number.isInteger(s.hops) ? Math.min(Math.max(s.hops, 0), MAX_HOPS) : 1
        return [s.env.id, { env: s.env, from: s.from, hops }]
      })
      entries = fairTrim(new Map(list), deps.now())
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
      const entry = { env, from: ME, hops: MAX_HOPS }
      entries.set(env.id, entry)
      entries = fairTrim(entries, deps.now())
      deps.changed(true)
      forward([entry], null)
    },
    // An older app's list. (Apps that count hops are answered through `sync`.)
    onHave(room, userId, ids) {
      if (!validHave(ids) || newer.has(userId)) return
      const pool = new Map(newest().map((e) => [e.id, e]))
      for (const chunk of missing(pool, ids)) deps.send(room, 'give', userId, chunk)
    },
    onSync(room, userId, ids) {
      if (!validSync(ids)) return
      newer.add(userId)
      const theirs = new Map(ids.map((s) => [s.slice(0, 12), Number(s[12])]))
      const lacking = offered().filter((x) => (theirs.get(x.env.id) ?? -1) < x.hops - 1)
      give(room, userId, lacking)
    },
    async onGive(userId, envs) {
      if (!validGive(envs)) return
      await receive(
        userId,
        envs.map((e) => ({ h: OLD_APP_HOPS, e })),
      )
    },
    async onPass(userId, list) {
      if (validPass(list)) await receive(userId, list)
    },
  }
}
