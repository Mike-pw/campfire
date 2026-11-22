import { describe, expect, it } from 'vitest'
import { newPostKey, postBytes, sign, verify, votesBytes } from '../src/signing.js'

const G = 'abcdefghijklmnop'
const A = 'A'.repeat(22)
const B = 'B'.repeat(22)
const topic = {
  id: 'post00000001',
  kind: 'topic',
  ts: 1_800_000_000_000,
  body: { title: 'Hike', text: '9am' },
}

describe('post signatures', () => {
  it('a signed post verifies with the author key', async () => {
    const k = await newPostKey()
    const sig = await sign(k.privateKey, postBytes(G, A, topic))
    expect(await verify(k.pub, postBytes(G, A, topic), sig)).toBe(true)
  })

  it('the private key never leaves the browser', async () => {
    const k = await newPostKey()
    expect(k.privateKey.extractable).toBe(false)
    expect(k.pub).toMatch(/^[A-Za-z0-9_-]{87}$/)
  })

  it('any change breaks it: text, author, group, time, or another key', async () => {
    const k = await newPostKey()
    const other = await newPostKey()
    const sig = await sign(k.privateKey, postBytes(G, A, topic))
    const edited = { ...topic, body: { ...topic.body, text: '10am' } }
    expect(await verify(k.pub, postBytes(G, A, edited), sig)).toBe(false)
    expect(await verify(k.pub, postBytes(G, B, topic), sig)).toBe(false)
    expect(await verify(k.pub, postBytes('zzzzzzzzzzzzzzzz', A, topic), sig)).toBe(false)
    expect(await verify(k.pub, postBytes(G, A, { ...topic, ts: topic.ts + 1 }), sig)).toBe(false)
    expect(await verify(other.pub, postBytes(G, A, topic), sig)).toBe(false)
  })

  it('body field order does not matter; any other kind signs its canonical body (rule C2)', async () => {
    const reordered = { ...topic, body: { text: '9am', title: 'Hike' } }
    expect(postBytes(G, A, reordered)).toEqual(postBytes(G, A, topic))
    const poll = {
      ...topic,
      kind: 'poll',
      body: { q: 'When?', opts: ['Fri', 'Sat'], multi: false },
    }
    const shuffled = { ...poll, body: { multi: false, opts: ['Fri', 'Sat'], q: 'When?' } }
    expect(postBytes(G, A, shuffled)).toEqual(postBytes(G, A, poll))
    const k = await newPostKey()
    const sig = await sign(k.privateKey, postBytes(G, A, poll))
    expect(await verify(k.pub, postBytes(G, A, shuffled), sig)).toBe(true)
    const altered = { ...poll, body: { ...poll.body, opts: ['Fri', 'Sun'] } }
    expect(await verify(k.pub, postBytes(G, A, altered), sig)).toBe(false)
  })

  it('votes signature covers every vote and the time, in any key order', async () => {
    const k = await newPostKey()
    const votes = { [`${A}:aaaaaaaaaaaa`]: 1, [`${B}:bbbbbbbbbbbb`]: -1 }
    const sig = await sign(k.privateKey, votesBytes(G, A, 5, votes))
    const reordered = { [`${B}:bbbbbbbbbbbb`]: -1, [`${A}:aaaaaaaaaaaa`]: 1 }
    expect(await verify(k.pub, votesBytes(G, A, 5, reordered), sig)).toBe(true)
    expect(await verify(k.pub, votesBytes(G, A, 6, votes), sig)).toBe(false)
    expect(
      await verify(k.pub, votesBytes(G, A, 5, { ...votes, [`${B}:bbbbbbbbbbbb`]: 1 }), sig),
    ).toBe(false)
  })

  it('rejects garbage keys and signatures without throwing', async () => {
    expect(await verify('nope', new Uint8Array(1), 'x')).toBe(false)
  })
})

describe('circle records are signed too', () => {
  it('seal covers the member list (any order); dissolve is signable', async () => {
    const k = await newPostKey()
    const seal = { id: 'seal00000001', kind: 'seal', ts: 1, body: { members: [B, A] } }
    const sig = await sign(k.privateKey, postBytes(G, A, seal))
    expect(await verify(k.pub, postBytes(G, A, { ...seal, body: { members: [A, B] } }), sig)).toBe(
      true,
    )
    expect(await verify(k.pub, postBytes(G, A, { ...seal, body: { members: [A] } }), sig)).toBe(
      false,
    )
    expect(() => postBytes(G, A, { id: 'd', kind: 'dissolve', ts: 1, body: {} })).not.toThrow()
  })
})
