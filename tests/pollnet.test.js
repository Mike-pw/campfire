// A tiny simulated group: several phones, messages delivered between whoever is online.
import { describe, expect, it } from 'vitest'
import { newBallotKey } from '../src/ballot.js'
import { createPollNet } from '../src/pollnet.js'
import { makePoll, polls } from '../src/kinds.js'

const G = 'g1'
const ids = ['A', 'B', 'C', 'D'].map((c) => c.repeat(22))

function world(n, { online = null } = {}) {
  let now = 1_000_000
  const members = ids.slice(0, n)
  const keys = new Map(members.map((id) => [id, newBallotKey()]))
  const up = new Set(online ?? members)
  let posts = []
  const sent = [] // [from, kind, to, data]
  const nets = new Map()
  const queue = []
  for (const me of members) {
    nets.set(
      me,
      createPollNet({
        me,
        ballotKey: async () => keys.get(me),
        load: async () => null,
        save: () => {},
        send: async (gid, kind, to, data) => {
          sent.push([me, kind, to, data])
          if (up.has(to)) queue.push([to, kind, me, data])
        },
        online: () => [...up].filter((id) => id !== me),
        members: () => members,
        keys: () => new Map(members.map((id) => [id, keys.get(id).pub])),
        poll: (gid, ref) => polls(posts, { now }).find((p) => p.key === ref) ?? null,
        pollsOf: () => polls(posts, { now }),
        groups: () => [G],
        now: () => now,
        changed: () => {},
      }),
    )
  }
  const flush = async () => {
    while (queue.length) {
      const [to, kind, from, data] = queue.shift()
      const net = nets.get(to)
      if (kind === 'bfwd') await net.onFwd(G, from, data)
      if (kind === 'bhold') await net.onHold(G, from, data)
      if (kind === 'bpub') await net.onPub(G, from, data)
    }
  }
  const makeOne = (by, opts = ['Fri', 'Sat']) => {
    const p = {
      userId: by,
      ...makePoll(
        { q: 'When?', opts, closes: now + 1000 },
        members.map((id) => keys.get(id).pub),
        now,
      ),
    }
    posts = [...posts, p]
    return polls(posts, { now }).find((x) => x.key === `${by}:${p.body.pid}`)
  }
  return {
    nets,
    sent,
    flush,
    makeOne,
    up,
    advance: (ms) => (now += ms),
    poll: (ref) => polls(posts, { now }).find((p) => p.key === ref),
  }
}

describe('two-hop ballot delivery', () => {
  it('everyone votes; after closing, every phone counts the same totals', async () => {
    const w = world(4)
    const p = w.makeOne(ids[0])
    const choices = [['0'], ['1'], ['0'], ['0']]
    for (let i = 0; i < 4; i++) {
      await w.nets.get(ids[i]).vote(G, p, choices[i])
      await w.flush()
    }
    // Nothing is counted before the poll closes.
    expect(w.nets.get(ids[1]).results(w.poll(p.key))).toBeNull()
    w.advance(2000)
    for (const id of ids) await w.nets.get(id).tick()
    await w.flush()
    for (const id of ids) {
      const r = w.nets.get(id).results(w.poll(p.key))
      expect(r.voters, id).toBe(4)
      expect(Object.fromEntries(r.counts)).toEqual({ 0: 3, 1: 1 })
    }
  })

  it("the relay can't read the ballot, and the holder never hears from the voter directly", async () => {
    const w = world(4)
    const p = w.makeOne(ids[0])
    await w.nets.get(ids[0]).vote(G, p, ['1'])
    const [hop1] = w.sent.filter(([from]) => from === ids[0])
    expect(hop1[1]).toBe('bfwd')
    const relay = hop1[2]
    const holder = hop1[3].to
    expect(relay).not.toBe(holder)
    expect(JSON.stringify(hop1[3])).not.toContain('"choice"')
    await w.flush()
    const hop2 = w.sent.find(([, kind]) => kind === 'bhold')
    expect(hop2[0]).toBe(relay) // the holder receives it from the relay, never from the voter
    expect(hop2[2]).toBe(holder)
  })

  it('changing a vote: only the newest counts', async () => {
    const w = world(3)
    const p = w.makeOne(ids[0])
    await w.nets.get(ids[1]).vote(G, p, ['0'])
    await w.flush()
    w.advance(10)
    await w.nets.get(ids[1]).vote(G, p, ['1'])
    await w.flush()
    w.advance(2000)
    for (const id of ids.slice(0, 3)) await w.nets.get(id).tick()
    await w.flush()
    const r = w.nets.get(ids[2]).results(w.poll(p.key))
    expect(r.voters).toBe(1)
    expect(Object.fromEntries(r.counts)).toEqual({ 0: 0, 1: 1 })
  })

  it('a holder who was away gets the ballot from the relay when they come back', async () => {
    const w = world(3, { online: [ids[0], ids[1]] })
    const p = w.makeOne(ids[0])
    // Only B is online besides A: A can't make two hops with C offline as relay, so B relays to C.
    await w.nets.get(ids[0]).vote(G, p, ['0'])
    await w.flush()
    const fwd = w.sent.find(([, kind]) => kind === 'bfwd')
    expect(fwd[2]).toBe(ids[1])
    expect(fwd[3].to).toBe(ids[2])
    w.up.add(ids[2])
    await w.nets.get(ids[1]).onJoin(G, ids[2])
    await w.flush()
    w.advance(2000)
    for (const id of ids.slice(0, 3)) await w.nets.get(id).tick()
    await w.flush()
    expect(w.nets.get(ids[0]).results(w.poll(p.key)).voters).toBe(1)
  })
})
