// Getting secret ballots from voters to everyone without anyone learning who voted what
// (CAMPFIRE_V1.md 5.5). Two hops: the voter seals the ballot for a holder member (only the holder
// can open it) and hands it to a relay member (who can't read it). The holder keeps it until the
// poll closes, then everyone shares the ballots they hold; any member can count them.
//
// So: the relay knows *someone* sent something, not what; the holder knows a vote, not whose. Only
// the two together could link them. In a two-person group there's no hiding anyway: one hop.
// Everything here talks to the outside through the functions passed in (testable without a network).
import { castBallot, openSealed, sealFor, tally, verifyBallot } from './ballot.js'

const RESEND_MS = 6 * 60 * 60 * 1000 // re-send my ballot along a new path while the poll is open
const KEEP_AFTER_MS = 24 * 60 * 60 * 1000
const MAX_RELAY = 500
const USER_RE = /^[0-9A-Za-z]{22}$/
const REF_RE = /^[0-9A-Za-z]{22}:[A-Za-z0-9_-]{12}$/
const B64_RE = /^[A-Za-z0-9_-]+$/
const sealedOk = (d) =>
  d &&
  typeof d.e === 'string' &&
  d.e.length === 43 &&
  B64_RE.test(d.e) &&
  typeof d.iv === 'string' &&
  d.iv.length === 16 &&
  B64_RE.test(d.iv) &&
  typeof d.ct === 'string' &&
  d.ct.length <= 16_000 &&
  B64_RE.test(d.ct)
// Unpredictable choice of relay and holder (predictable paths would weaken the anonymity).
const pick = (list) =>
  list.length ? list[crypto.getRandomValues(new Uint32Array(1))[0] % list.length] : undefined
const same = (a, b) => a.ki === b.ki && a.n === b.n

export const emptyState = () => ({ mine: {}, relay: [], hold: {}, got: {}, sent: {}, pub: {} })

// deps: {
//   me, ballotKey(): Promise<{ secret, pub }>, load(): Promise<state|null>, save(state),
//   send(gid, kind 'bfwd'|'bhold'|'bpub', userId, data), online(gid): userId[],
//   members(gid): userId[], keys(gid): Map userId -> ballot pub, poll(gid, pollRef): poll|null,
//   pollsOf(gid): poll[], groups(): gid[], now(), changed()
// }
export function createPollNet(deps) {
  let state = emptyState()
  let ready = deps
    .load()
    .then((s) => {
      if (s && typeof s === 'object') state = { ...emptyState(), ...s }
    })
    .catch(() => {})
  const save = () => deps.save(state)
  const addTo = (bucket, pollRef, ballot) => {
    const list = (bucket[pollRef] ??= [])
    if (list.some((b) => same(b, ballot))) return false
    list.push(ballot)
    return true
  }

  // Send my ballot along a fresh two-hop path (or one hop in a two-person group).
  async function dispatch(gid, pollRef) {
    const mine = state.mine[pollRef]
    const poll = deps.poll(gid, pollRef)
    if (!mine || !poll || poll.closed) return false
    const others = deps.members(gid).filter((id) => id !== deps.me)
    const keys = deps.keys(gid)
    const online = new Set(deps.online(gid))
    const holders = others.filter((id) => keys.get(id))
    if (!holders.length) return false
    if (others.length === 1) {
      const [b] = holders
      if (!online.has(b)) return false
      const sealed = await sealFor(keys.get(b), mine.ballot)
      await deps.send(gid, 'bhold', b, { poll: pollRef, ...sealed })
    } else {
      const relays = others.filter((id) => online.has(id))
      // The relay must be here now; the holder can be anyone else (the relay waits for them).
      const relay = pick(relays.filter((id) => holders.some((h) => h !== id)))
      if (!relay) return false
      const holder = pick(holders.filter((id) => id !== relay))
      const sealed = await sealFor(keys.get(holder), mine.ballot)
      await deps.send(gid, 'bfwd', relay, {
        to: holder,
        poll: pollRef,
        until: poll.closes,
        ...sealed,
      })
    }
    state.sent[pollRef] = deps.now()
    save()
    return true
  }

  // Share the ballots I hold for closed polls: with one person who just arrived, or (once per
  // poll, `onlyNew`) with everyone online when it closes.
  async function publish(gid, toUserId = null, onlyNew = false) {
    for (const poll of deps.pollsOf(gid)) {
      if (!poll.closed || (onlyNew && state.pub[poll.key])) continue
      if (onlyNew) {
        state.pub[poll.key] = true
        save()
      }
      const ballots = [...(state.hold[poll.key] ?? []), ...(state.got[poll.key] ?? [])]
      if (!ballots.length) continue
      const targets = toUserId ? [toUserId] : deps.online(gid).filter((id) => id !== deps.me)
      for (const id of targets) await deps.send(gid, 'bpub', id, { poll: poll.key, ballots })
    }
  }

  return {
    ready: () => ready,

    // Vote (or change my vote: a newer version with the same key image replaces the old one).
    async vote(gid, poll, choice) {
      await ready
      const { secret } = await deps.ballotKey()
      const prev = state.mine[poll.key]
      const ballot = castBallot({
        pollRef: poll.key,
        ring: poll.ring,
        choice,
        n: (prev?.ballot.n ?? 0) + 1,
        secret,
      })
      state.mine[poll.key] = { gid, ballot, choice }
      delete state.sent[poll.key]
      save()
      await dispatch(gid, poll.key)
      deps.changed()
    },

    myChoice: (pollRef) => state.mine[pollRef]?.choice ?? null,

    // Totals once a poll has closed (null before): one per key image, newest version counts.
    results(poll) {
      if (!poll.closed) return null
      const ballots = [...(state.hold[poll.key] ?? []), ...(state.got[poll.key] ?? [])]
      return tally(ballots, poll.ring, {
        options: poll.options.map((o) => o.key),
        multi: poll.multi,
      })
    },

    // I'm the relay: keep it for the holder and pass it on as soon as they're here.
    async onFwd(gid, from, data) {
      await ready
      if (!data || !USER_RE.test(data.to) || !REF_RE.test(data.poll) || !sealedOk(data)) return
      if (
        !Number.isSafeInteger(data.until) ||
        data.to === deps.me ||
        !deps.members(gid).includes(data.to)
      )
        return
      if (state.relay.length >= MAX_RELAY) state.relay.shift()
      const { to, poll, e, iv, ct, until } = data
      state.relay.push({ gid, to, poll, e, iv, ct, until })
      save()
      if (deps.online(gid).includes(to)) await this.onJoin(gid, to)
    },

    // I'm the holder: open it, keep it until the poll closes.
    async onHold(gid, from, data) {
      await ready
      if (!data || !REF_RE.test(data.poll) || !sealedOk(data)) return
      const poll = deps.poll(gid, data.poll)
      if (!poll) return
      try {
        const { secret } = await deps.ballotKey()
        const ballot = await openSealed(secret, data)
        if (ballot?.poll !== poll.key || !verifyBallot(ballot, poll.ring)) return
        if (addTo(state.hold, poll.key, ballot)) {
          if (poll.closed) delete state.pub[poll.key] // late arrival: share it too
          save()
        }
        if (poll.closed) await publish(gid, null, true)
      } catch {
        // not for me, or damaged: drop it
      }
    },

    // Someone shared ballots of a closed poll: keep the ones that verify.
    async onPub(gid, from, data) {
      await ready
      if (
        !data ||
        !REF_RE.test(data.poll) ||
        !Array.isArray(data.ballots) ||
        data.ballots.length > 400
      )
        return
      const poll = deps.poll(gid, data.poll)
      if (!poll) return
      let added = false
      for (const b of data.ballots) {
        if (b?.poll === poll.key && verifyBallot(b, poll.ring))
          added = addTo(state.got, poll.key, b) || added
      }
      if (added) {
        save()
        deps.changed()
      }
    },

    // Someone arrived: hand over what I relay for them, and share closed polls' ballots.
    async onJoin(gid, userId) {
      await ready
      const forThem = state.relay.filter((r) => r.gid === gid && r.to === userId)
      if (forThem.length) {
        state.relay = state.relay.filter((r) => !forThem.includes(r))
        save()
        for (const { poll, e, iv, ct } of forThem)
          await deps.send(gid, 'bhold', userId, { poll, e, iv, ct })
      }
      await publish(gid, userId)
      // A good moment to send my own pending ballots too.
      for (const [pollRef, m] of Object.entries(state.mine)) {
        if (m.gid === gid && !state.sent[pollRef]) await dispatch(gid, pollRef)
      }
    },

    // Every minute: send pending ballots, re-send old ones, publish closed polls, tidy up.
    async tick() {
      await ready
      const now = deps.now()
      for (const [pollRef, m] of Object.entries(state.mine)) {
        const sent = state.sent[pollRef]
        if (!sent || now - sent > RESEND_MS) await dispatch(m.gid, pollRef)
      }
      for (const gid of deps.groups()) await publish(gid, null, true)
      const before = state.relay.length
      state.relay = state.relay.filter((r) => r.until + KEEP_AFTER_MS > now)
      if (state.relay.length !== before) save()
    },
  }
}
