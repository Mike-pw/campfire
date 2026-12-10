import { describe, expect, it } from 'vitest'
import { randomBase64url } from '../src/crypto.js'
import {
  MAX_POOL,
  missing,
  myTags,
  open,
  seal,
  trim,
  validEnvelope,
  validGive,
} from '../src/mailbox.js'

const NOW = 1_800_000_000_000
const DAY = 86_400_000
const SAM = 'S'.repeat(22)
const ME = 'M'.repeat(22)
const pairSecret = randomBase64url(32)
const post = { id: 'aaaaaaaaaaaa', kind: 'text', ts: NOW, body: 'see you at 8' }

describe('1:1 envelopes carried by friends', () => {
  it('only the two friends can open them; the tag means nothing to carriers', async () => {
    const env = await seal(pairSecret, SAM, post, NOW)
    expect(validEnvelope(env)).toBe(true)
    expect(JSON.stringify(env)).not.toContain('see you')
    expect(JSON.stringify(env)).not.toContain(SAM)
    const tags = await myTags([{ userId: SAM, pairSecret }], NOW)
    const contact = tags.get(env.tag)
    expect(contact?.userId).toBe(SAM)
    expect(await open(contact, env)).toEqual({ from: SAM, post })
    const stranger = { userId: SAM, pairSecret: randomBase64url(32) }
    expect(await open(stranger, env)).toBeNull()
    expect(await open(contact, { ...env, tag: 'x'.repeat(22) })).toBeNull() // tag is bound in
  })

  it('size shows nothing about a message: short and long look alike', async () => {
    const sizes = new Set()
    for (const body of ['ok', 'é🔥'.repeat(20), 'x'.repeat(300)]) {
      const env = await seal(pairSecret, SAM, { ...post, body }, NOW)
      expect(validEnvelope(env)).toBe(true)
      sizes.add(env.ct.length)
      expect((await open({ userId: SAM, pairSecret }, env)).post.body).toBe(body)
    }
    expect(sizes.size).toBe(1)
    const big = await seal(pairSecret, SAM, { ...post, body: 'x'.repeat(8000) }, NOW)
    expect(validEnvelope(big)).toBe(true)
  })

  it('a different "from" inside is refused (no one can pose as another friend)', async () => {
    const env = await seal(pairSecret, ME, post, NOW)
    expect(await open({ userId: SAM, pairSecret }, env)).toBeNull()
  })

  it('tags change daily; recipients look a week back', async () => {
    const a = await seal(pairSecret, SAM, post, NOW)
    const b = await seal(pairSecret, SAM, post, NOW + DAY)
    expect(a.tag).not.toBe(b.tag)
    const tags = await myTags([{ userId: SAM, pairSecret }], NOW + 6 * DAY)
    expect(tags.has(a.tag)).toBe(true)
  })

  it('the pool stays small and fresh; missing() finds what a peer lacks', async () => {
    const pool = new Map()
    for (let i = 0; i < MAX_POOL + 20; i++) {
      const e = await seal(pairSecret, SAM, post, NOW + i)
      pool.set(e.id, e)
    }
    const old = { ...(await seal(pairSecret, SAM, post, NOW - 30 * DAY)) }
    pool.set(old.id, old)
    const kept = trim(pool, NOW + 1000)
    expect(kept.size).toBe(MAX_POOL)
    expect(kept.has(old.id)).toBe(false)
    const chunks = missing(kept, [...kept.keys()].slice(0, 150))
    expect(chunks.flat().length).toBe(50)
    expect(chunks.every(validGive)).toBe(true)
  })
})
