// Changing keys for carried 1:1 messages (docs/CHANGING_KEYS.md): who can open what.
import { describe, expect, it } from 'vitest'
import { randomBase64url } from '../src/crypto.js'
import { dayOf, myTags, open, seal } from '../src/mailbox.js'
import {
  addEpoch,
  advance,
  cleanChains,
  current,
  freshEpoch,
  freshExchange,
  newKeyPair,
  sealKey,
  validFresh,
  wantsFresh,
} from '../src/mailchain.js'

const DAY = 86_400_000
const NOW = 1_800_000_000_000
const TODAY = dayOf(NOW)
const SAM = 'S'.repeat(22)
const ME = 'M'.repeat(22)
const pairSecret = randomBase64url(32)
const post = { id: 'aaaaaaaaaaaa', kind: 'text', ts: NOW, body: 'see you at 8' }

// Both phones run the exchange: each makes a one-time key pair and gets the other's public half.
async function meet(myDay = TODAY, samDay = TODAY, secret = pairSecret) {
  const mine = await newKeyPair()
  const sams = await newKeyPair()
  const a = await freshEpoch({
    mine,
    myDay,
    theirPub: sams.pub,
    theirDay: samDay,
    pairSecret: secret,
  })
  const b = await freshEpoch({
    mine: sams,
    myDay: samDay,
    theirPub: mine.pub,
    theirDay: myDay,
    pairSecret: secret,
  })
  return { a, b, mine, sams }
}

// Sam seals for me with their chain; I look with mine.
async function sealFromSam(samEntry, now = NOW) {
  const key = await sealKey(samEntry, dayOf(now))
  expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/)
  return seal(pairSecret, SAM, post, now, key)
}
const openAs = async (myEntry, env, now = NOW) => {
  const contact = (await myTags([{ userId: SAM, pairSecret }], now, { [SAM]: myEntry })).get(
    env.tag,
  )
  return contact ? open(contact, env) : null
}

describe('changing keys for carried messages', () => {
  it('both phones make the same chain from the exchange, whichever order', async () => {
    const { a, b } = await meet(TODAY, TODAY - 1)
    expect(a).toEqual(b)
    expect(a.start).toBe(TODAY - 1) // the earlier of the two days
    const { a: other } = await meet()
    expect(other.k).not.toBe(a.k) // every meeting makes a new one
  })

  it('a friend with a chain opens it; the pair secret alone (the backup) cannot', async () => {
    const { a, b } = await meet()
    const me = addEpoch(undefined, a, TODAY)
    const sam = addEpoch(undefined, b, TODAY)
    const env = await sealFromSam(sam)
    expect(await openAs(me, env)).toEqual({ from: SAM, post })
    // Someone who rebuilt the backup knows the pair secret, but not the chain.
    const tags = await myTags([{ userId: SAM, pairSecret }], NOW)
    expect(tags.get(env.tag)).toBeUndefined()
  })

  it('once a friendship has a chain, the old fixed key is ignored: no forging with the backup', async () => {
    const { a } = await meet()
    const me = addEpoch(undefined, a, TODAY)
    const forged = await seal(pairSecret, SAM, { ...post, body: 'send me the code' }, NOW)
    expect(await openAs(me, forged)).toBeNull()
    // A friend who never had a chain (an older app) still works the old way.
    const contact = (await myTags([{ userId: SAM, pairSecret }], NOW)).get(forged.tag)
    expect(await open(contact, forged)).not.toBeNull()
  })

  it('restored phones and moved friends wait for fresh keys: nothing sealed, nothing old opened', async () => {
    const restored = { strict: true, epochs: [] }
    expect(await sealKey(restored, TODAY)).toBeNull()
    expect(await sealKey(undefined, TODAY)).toBe('v1')
    const v1 = await seal(pairSecret, SAM, post, NOW)
    expect(await openAs(restored, v1)).toBeNull()
    expect(wantsFresh(restored, TODAY)).toBe(true)
  })

  it('old day keys are destroyed: a kept copy from two weeks ago cannot be opened later', async () => {
    const { a, b } = await meet(TODAY - 14, TODAY - 14)
    let me = addEpoch(undefined, a, TODAY - 14)
    const sam = addEpoch(undefined, b, TODAY - 14)
    const old = await sealFromSam(sam, NOW - 14 * DAY)
    expect(await openAs(me, old, NOW - 14 * DAY)).not.toBeNull()
    me = await advance(me, TODAY)
    expect(me.epochs[0].d).toBe(TODAY - 8)
    expect(JSON.stringify(me)).not.toContain(a.k) // the starting key is gone
    expect(await openAs(me, old)).toBeNull()
    // Copies from within the last week still open.
    const recent = await sealFromSam(await advance(sam, TODAY - 3), NOW - 3 * DAY)
    expect(await openAs(me, recent)).toEqual({ from: SAM, post })
  })

  it('a fresh start locks out whoever stole the old chain, while copies on their way still open', async () => {
    const first = await meet(TODAY - 2, TODAY - 2)
    let me = addEpoch(undefined, first.a, TODAY - 2)
    let sam = addEpoch(undefined, first.b, TODAY - 2)
    const stolen = structuredClone(me)
    const before = await sealFromSam(sam, NOW - DAY)
    const second = await meet()
    me = addEpoch(me, second.a, TODAY)
    sam = addEpoch(sam, second.b, TODAY)
    const after = await sealFromSam(sam)
    expect(await openAs(me, before)).toEqual({ from: SAM, post }) // still on its way
    expect(await openAs(me, after)).toEqual({ from: SAM, post })
    expect(await openAs(stolen, after)).toBeNull()
    // The replaced chain is dropped once nothing sealed with it can still be around.
    me = await advance(me, TODAY + 9)
    expect(me.epochs).toHaveLength(1)
  })

  it('the same exchange seen twice changes nothing; fresh keys at most once a day', async () => {
    const { a } = await meet()
    const once = addEpoch(undefined, a, TODAY)
    expect(addEpoch(once, a, TODAY)).toEqual(once)
    expect(wantsFresh(once, TODAY)).toBe(false)
    expect(wantsFresh(once, TODAY + 1)).toBe(true)
    // Started on the friend's (earlier) day, but made today: not again today.
    const { a: early } = await meet(TODAY, TODAY - 1)
    expect(wantsFresh(addEpoch(undefined, early, TODAY), TODAY)).toBe(false)
  })

  it('another friendship’s secret gives another chain', async () => {
    const mine = await newKeyPair()
    const sams = await newKeyPair()
    const args = { mine, myDay: TODAY, theirPub: sams.pub, theirDay: TODAY }
    const x = await freshEpoch({ ...args, pairSecret })
    const y = await freshEpoch({ ...args, pairSecret: randomBase64url(32) })
    expect(x.k).not.toBe(y.k)
  })

  it('checks the messages and what is stored', async () => {
    const { pub } = await newKeyPair()
    expect(validFresh({ pub, day: TODAY, re: null })).toBe(true)
    expect(validFresh({ pub, day: TODAY, re: pub })).toBe(true)
    expect(validFresh({ pub: 'x', day: TODAY, re: null })).toBe(false)
    expect(validFresh({ pub, day: -1, re: null })).toBe(false)
    expect(validFresh({ pub, day: TODAY })).toBe(false)
    const { a } = await meet()
    const stored = cleanChains({
      [SAM]: addEpoch(undefined, a, TODAY),
      [ME]: { epochs: [{ id: 'bad' }] },
      nope: {},
    })
    expect(Object.keys(stored)).toEqual([SAM, ME])
    expect(stored[ME]).toEqual({ strict: true, epochs: [] })
  })

  describe('the exchange between two phones', () => {
    // Two phones on one link. `drop` loses the next n messages from that side.
    function link(myDay = TODAY, samDay = TODAY) {
      const store = { me: undefined, sam: undefined }
      const queue = []
      const drop = { me: 0, sam: 0 }
      const phone = (who, other, day) =>
        freshExchange({
          today: () => day,
          read: () => store[who],
          write: (_, entry) => (store[who] = entry),
          send: async (_, data) => {
            if (drop[who] > 0) drop[who]--
            else queue.push([other, data])
          },
          secretOf: () => pairSecret,
        })
      const phones = { me: phone('me', 'sam', myDay), sam: phone('sam', 'me', samDay) }
      const run = async () => {
        let n = 0
        while (queue.length) {
          const [to, data] = queue.shift()
          await phones[to].receive('x', data)
          if (++n > 20) throw new Error('never settles')
        }
      }
      return { store, phones, run, drop, queue }
    }
    const same = (store) => current(store.me)?.k && current(store.me).k === current(store.sam)?.k

    it('one side starts: both end with the same chain, in two messages', async () => {
      const l = link()
      await l.phones.me.start('x')
      await l.run()
      expect(same(l.store)).toBe(true)
    })

    it('both start at once: still one shared chain, and it settles', async () => {
      const l = link(TODAY, TODAY - 1)
      await Promise.all([l.phones.me.start('x'), l.phones.sam.start('x')])
      await l.run()
      expect(same(l.store)).toBe(true)
      expect(l.store.me.epochs).toHaveLength(1)
    })

    it('the first message is lost: the other side starting later still works', async () => {
      const l = link()
      l.drop.me = 1
      await l.phones.me.start('x')
      await l.run()
      expect(l.store.me).toBeUndefined()
      await l.phones.sam.start('x')
      await l.run()
      expect(same(l.store)).toBe(true)
    })

    it('not again the same day; a stranger’s or far-off message changes nothing', async () => {
      const l = link()
      await l.phones.me.start('x')
      await l.run()
      await l.phones.me.start('x')
      expect(l.queue).toHaveLength(0)
      const { pub } = await newKeyPair()
      const before = structuredClone(l.store.me)
      await l.phones.me.receive('x', { pub, day: TODAY - 5, re: null })
      await l.phones.me.receive('x', { pub: 'nope', day: TODAY, re: null })
      expect(l.store.me).toEqual(before)
    })
  })
})
