import { describe, expect, it } from 'vitest'
import { randomBase64url } from '../src/crypto.js'
import { KEEP_MS, open, seal, validHave } from '../src/mailbox.js'
import { BURST, createRelayPool, fairTrim, validSync } from '../src/relaypool.js'

const NOW = 1_800_000_000_000
const secret = randomBase64url(32)
const post = { id: 'aaaaaaaaaaaa', kind: 'text', ts: NOW, body: 'see you at 8' }
let n = 0
const env = (exp = NOW + KEEP_MS) => ({
  id: String(n++).padStart(12, '0'),
  tag: 't'.repeat(22),
  iv: 'i'.repeat(16),
  ct: 'c'.repeat(50),
  exp,
})

// Phones joined by links; messages are delivered by flush().
function network(names, links, refuses = []) {
  const queue = []
  const phones = {}
  const linked = new Set(links.flatMap(([a, b]) => [`${a}>${b}`, `${b}>${a}`]))
  let sent = 0
  for (const me of names) {
    phones[me] = { got: [] }
    phones[me].pool = createRelayPool({
      me: () => me,
      now: () => NOW,
      canRelay: () => !refuses.includes(me),
      here: () => names.filter((x) => linked.has(`${me}>${x}`)).map((x) => ['room', x]),
      send: (room, kind, to, data) => {
        sent++
        queue.push([me, to, kind, data])
      },
      deliver: async (e) => {
        if (me !== 'Zed') return
        const o = await open({ userId: 'Ana', pairSecret: secret }, e)
        if (o) phones[me].got.push(o.post.body)
      },
      changed: () => {},
    })
  }
  const flush = async () => {
    for (let i = 0; queue.length; i++) {
      if (i > 5000) throw new Error('forwarding never ends')
      const [from, to, kind, data] = queue.shift()
      if (kind === 'give') await phones[to].pool.onGive(from, data)
      if (kind === 'have') phones[to].pool.onHave('room', from, data)
      if (kind === 'sync') phones[to].pool.onSync('room', from, data)
    }
  }
  return { phones, flush, sent: () => sent }
}

describe('carry for all', () => {
  it('a message hops through strangers who cannot read it', async () => {
    const net = network(
      ['Ana', 'B', 'C', 'D', 'Zed'],
      [
        ['Ana', 'B'],
        ['B', 'C'],
        ['C', 'D'],
        ['D', 'Zed'],
      ],
    )
    net.phones.Ana.pool.addMine(await seal(secret, 'Ana', post, NOW))
    await net.flush()
    expect(net.phones.Zed.got).toEqual(['see you at 8'])
    expect(JSON.stringify(net.phones.C.pool.dump())).not.toContain('see you')
  })

  it('loops end, and a dead route is bypassed', async () => {
    const net = network(
      ['Ana', 'B', 'C', 'Zed'],
      [
        ['Ana', 'B'],
        ['B', 'C'],
        ['C', 'Ana'],
        ['B', 'Zed'],
        ['C', 'Zed'],
      ],
      ['B'],
    )
    net.phones.Ana.pool.addMine(await seal(secret, 'Ana', post, NOW))
    await net.flush()
    expect(net.phones.Zed.got).toEqual(['see you at 8'])
    expect(net.sent()).toBeLessThan(20)
  })

  it('without agreement nothing of others is carried, but your own still goes out', async () => {
    const net = network(
      ['Ana', 'B', 'Zed'],
      [
        ['Ana', 'B'],
        ['B', 'Zed'],
      ],
      ['B'],
    )
    net.phones.Ana.pool.addMine(await seal(secret, 'Ana', post, NOW))
    await net.flush()
    expect(net.phones.Zed.got).toEqual([])
    expect(net.phones.B.pool.ids()).toEqual([])
    net.phones.B.pool.addMine(env())
    await net.flush()
    expect(net.phones.Zed.pool.ids()).toHaveLength(1)
  })

  it('the recipient passes its own mail on like anyone else', async () => {
    const net = network(
      ['Ana', 'Zed', 'E'],
      [
        ['Ana', 'Zed'],
        ['Zed', 'E'],
      ],
    )
    net.phones.Ana.pool.addMine(await seal(secret, 'Ana', post, NOW))
    await net.flush()
    expect(net.phones.E.pool.ids()).toHaveLength(1)
  })

  it('phones that meet later catch up', async () => {
    const net = network(['Ana', 'Zed'], [['Ana', 'Zed']])
    net.phones.Ana.pool.load([{ env: await seal(secret, 'Ana', post, NOW), from: 'me' }])
    net.phones.Zed.pool.offer('room', 'Ana')
    await net.flush()
    expect(net.phones.Zed.got).toEqual(['see you at 8'])
  })

  it('a flooding neighbour only pushes out its own; mine are kept; far expiry buys nothing', () => {
    const all = new Map()
    const add = (from, count, exp) => {
      for (let i = 0; i < count; i++) {
        const e = env(exp)
        all.set(e.id, { env: e, from })
      }
    }
    add('flood', 500, NOW + KEEP_MS + 1000)
    add('quiet', 20)
    add('me', 10, NOW + 1000)
    const kept = [...fairTrim(all, NOW, 100).values()]
    const count = (f) => kept.filter((x) => x.from === f).length
    expect([count('me'), count('quiet'), count('flood')]).toEqual([10, 20, 70])
  })

  it('one neighbour is limited; another is unaffected', async () => {
    const net = network(['A', 'Bad', 'Ok'], [])
    for (let i = 0; i < BURST + 100; i += 20)
      await net.phones.A.pool.onGive(
        'Bad',
        Array.from({ length: 20 }, () => env()),
      )
    expect(net.phones.A.pool.ids()).toHaveLength(BURST)
    await net.phones.A.pool.onGive('Ok', [env()])
    expect(net.phones.A.pool.ids()).toHaveLength(BURST + 1)
  })

  it('older apps still get a list they accept', () => {
    const net = network(['A', 'B'], [])
    const sent = []
    const p = createRelayPool({
      me: () => 'A',
      now: () => NOW,
      canRelay: () => true,
      here: () => [],
      send: (r, kind, u, d) => sent.push([kind, d]),
      deliver: async () => {},
      changed: () => {},
    })
    p.load(Array.from({ length: 1000 }, () => ({ env: env(), from: 'x' })))
    p.offer('room', 'old')
    const byKind = Object.fromEntries(sent)
    expect(validHave(byKind.have)).toBe(true)
    expect(validSync(byKind.sync)).toBe(true)
    expect(byKind.sync).toHaveLength(1000)
    expect(net.sent()).toBe(0)
  })
})
