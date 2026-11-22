import { describe, expect, it } from 'vitest'
import {
  absorb,
  gotUpTo,
  makeGot,
  makePost,
  timeline,
  validate,
  withGot,
  withoutGot,
} from '../src/feed.js'

const now = 1_800_000_000_000

describe('"Delivered" (got posts)', () => {
  it('is a valid slot post that old clients accept as an unknown kind', () => {
    const slot = {
      v: 1,
      name: 'Sam',
      posts: [makePost('hi', now - 1000), makeGot(now - 5000, now)],
    }
    expect(validate(slot, now)).toBe(true)
  })

  it('reads the newest upTo and ignores malformed ones', () => {
    const slot = {
      posts: [
        makeGot(10, now),
        { ...makeGot(30, now), body: { upTo: '99' } },
        makeGot(20, now),
        makePost('x', now),
      ],
    }
    expect(gotUpTo(slot)).toBe(20)
    expect(gotUpTo(null)).toBe(0)
    expect(gotUpTo({ posts: 'nope' })).toBe(0)
  })

  it('keeps only one got in our own slot', () => {
    const text = makePost('hi', now)
    const posts = withGot([text, makeGot(1, now)], makeGot(2, now))
    expect(posts.filter((p) => p.kind === 'got').map((p) => p.body.upTo)).toEqual([2])
    expect(posts).toContain(text)
  })

  it('is never stored or shown as a message', () => {
    const seen = new Map()
    const slot = { v: 1, name: 'Sam', posts: [makePost('hi', now), makeGot(now, now)] }
    const fresh = absorb(seen, 'sam', withoutGot(slot))
    expect(fresh.map((p) => p.kind)).toEqual(['text'])
    expect(timeline(seen, now).length).toBe(1)
  })
})
