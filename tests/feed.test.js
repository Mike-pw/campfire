import { describe, expect, it } from 'vitest'
import {
  EXPIRY_GRACE_MS,
  MAX_FUTURE_MS,
  MAX_POSTS,
  MAX_SLOT_BYTES,
  MAX_TEXT,
  MAX_UNKNOWN_BODY,
  TTL_MS,
} from '../src/config.js'
import { absorb, makePost, merge, prune, timeline, validate } from '../src/feed.js'

const NOW = 1_800_000_000_000
const ALICE = 'A'.repeat(22)
const BOB = 'b'.repeat(22)
let n = 0
const id = () => `post${String(n++).padStart(8, '0')}` // 12 chars
const post = (over = {}) => ({ id: id(), kind: 'text', ts: NOW, body: 'hi', ...over })
const slot = (posts = [post()], over = {}) => ({ v: 1, name: 'Sam', posts, ...over })

describe('makePost', () => {
  it('builds a trimmed text post with a 12-char base64url id', () => {
    const p = makePost('  Pizza at 7?  ', NOW)
    expect(p).toMatchObject({ kind: 'text', ts: NOW, body: 'Pizza at 7?' })
    expect(p.id).toMatch(/^[A-Za-z0-9_-]{12}$/)
    expect(Object.keys(p).sort()).toEqual(['body', 'id', 'kind', 'ts'])
  })

  it('gives every post a fresh id', () => {
    expect(makePost('a', NOW).id).not.toBe(makePost('a', NOW).id)
  })

  it('rejects empty, whitespace-only and too-long text', () => {
    expect(() => makePost('', NOW)).toThrow('Empty')
    expect(() => makePost('  \n\t ', NOW)).toThrow('Empty')
    expect(() => makePost('x'.repeat(MAX_TEXT + 1), NOW)).toThrow('too long')
  })

  it('accepts exactly 500 characters, counting emoji as one', () => {
    expect(makePost('x'.repeat(MAX_TEXT), NOW).body).toHaveLength(MAX_TEXT)
    expect(() => makePost('🔥'.repeat(MAX_TEXT), NOW)).not.toThrow()
    expect(() => makePost('🔥'.repeat(MAX_TEXT + 1), NOW)).toThrow()
  })

  it('keeps RTL text and inner newlines', () => {
    expect(makePost('שלום\nעולם', NOW).body).toBe('שלום\nעולם')
  })
})

describe('prune', () => {
  it('drops posts older than 24 h', () => {
    const fresh = post({ ts: NOW - 1000 })
    const old = post({ ts: NOW - TTL_MS - 1 })
    expect(prune([old, fresh], NOW)).toEqual([fresh])
  })

  it(`keeps only the newest ${MAX_POSTS}`, () => {
    const posts = Array.from({ length: MAX_POSTS + 5 }, (_, i) => post({ ts: NOW - 10_000 + i }))
    const kept = prune(posts, NOW)
    expect(kept).toHaveLength(MAX_POSTS)
    expect(kept[0].ts).toBe(NOW - 10_000 + 5)
  })
})

describe('validate', () => {
  it('accepts a well-formed slot', () => {
    expect(validate(slot(), NOW)).toBe(true)
    expect(validate(slot([]), NOW)).toBe(true)
  })

  it('accepts a slot with ONE post just past TTL (within grace) — a stale post never rejects the slot', () => {
    const stale = post({ ts: NOW - TTL_MS - EXPIRY_GRACE_MS / 2 })
    const value = slot([stale, post()])
    expect(validate(value, NOW)).toBe(true)
    // …and merge() hides the stale one from the screen.
    expect(merge({ [BOB]: value }, NOW).map((p) => p.id)).toEqual([value.posts[1].id])
  })

  it('rejects a post older than TTL + grace', () => {
    expect(validate(slot([post({ ts: NOW - TTL_MS - EXPIRY_GRACE_MS - 1 })]), NOW)).toBe(false)
  })

  it('accepts clock skew up to 5 min ahead, rejects 10 min ahead', () => {
    expect(validate(slot([post({ ts: NOW + MAX_FUTURE_MS })]), NOW)).toBe(true)
    expect(validate(slot([post({ ts: NOW + 10 * 60 * 1000 })]), NOW)).toBe(false)
  })

  it('enforces the exact slot envelope', () => {
    expect(validate(null, NOW)).toBe(false)
    expect(validate([], NOW)).toBe(false)
    expect(validate({ ...slot(), extra: 1 }, NOW)).toBe(false)
    expect(validate({ v: 1, name: 'Sam' }, NOW)).toBe(false)
    expect(validate(slot(undefined, { v: 2 }), NOW)).toBe(false)
  })

  it('checks the name', () => {
    expect(validate(slot(undefined, { name: '   ' }), NOW)).toBe(false)
    expect(validate(slot(undefined, { name: 'x'.repeat(33) }), NOW)).toBe(false)
    expect(validate(slot(undefined, { name: 42 }), NOW)).toBe(false)
  })

  it('enforces the exact post envelope { id, kind, ts, body }', () => {
    const noBody = post()
    delete noBody.body
    expect(validate(slot([noBody]), NOW)).toBe(false)
    expect(validate(slot([{ ...post(), text: 'old field' }]), NOW)).toBe(false)
    expect(validate(slot([post({ id: 'short' })]), NOW)).toBe(false)
    expect(validate(slot([post({ ts: 1.5 })]), NOW)).toBe(false)
    expect(validate(slot([post({ ts: '1' })]), NOW)).toBe(false)
  })

  it('checks text bodies: 1..500 characters', () => {
    expect(validate(slot([post({ body: '' })]), NOW)).toBe(false)
    expect(validate(slot([post({ body: 'x'.repeat(MAX_TEXT) })]), NOW)).toBe(true)
    expect(validate(slot([post({ body: 'x'.repeat(MAX_TEXT + 1) })]), NOW)).toBe(false)
    expect(validate(slot([post({ body: { not: 'text' } })]), NOW)).toBe(false)
  })

  it('accepts unknown kinds with any JSON body up to 2 KB', () => {
    expect(validate(slot([post({ kind: 'reaction', body: { emoji: '🔥', to: 'x' } })]), NOW)).toBe(
      true,
    )
    const big = 'x'.repeat(MAX_UNKNOWN_BODY) // JSON adds quotes → over the limit
    expect(validate(slot([post({ kind: 'event', body: big })]), NOW)).toBe(false)
  })

  it('rejects malformed kind strings', () => {
    for (const kind of ['', 'Text', 'has space', 'x'.repeat(17), 'émoji', 42]) {
      expect(validate(slot([post({ kind })]), NOW), String(kind)).toBe(false)
    }
  })

  it('rejects duplicate ids and too many posts', () => {
    const p = post()
    expect(validate(slot([p, { ...p }]), NOW)).toBe(false)
    const many = Array.from({ length: MAX_POSTS + 1 }, () => post())
    expect(validate(slot(many), NOW)).toBe(false)
  })

  it(`rejects a slot over ${MAX_SLOT_BYTES} bytes`, () => {
    const fat = Array.from({ length: MAX_POSTS }, () => post({ body: '🔥'.repeat(MAX_TEXT) }))
    expect(validate(slot(fat), NOW)).toBe(false)
  })
})

describe('merge / timeline', () => {
  it('flattens, sorts by time then id, and tags each post with its author', () => {
    const a = post({ ts: NOW - 2000, body: 'first' })
    const b = post({ ts: NOW - 1000, body: 'second' })
    const out = merge({ [BOB]: slot([b]), [ALICE]: slot([a]) }, NOW)
    expect(out.map((p) => [p.userId, p.body])).toEqual([
      [ALICE, 'first'],
      [BOB, 'second'],
    ])
  })

  it('breaks timestamp ties by id (stable on every device)', () => {
    const x = { ...post(), id: 'zzzzzzzzzzzz' }
    const y = { ...post(), id: 'aaaaaaaaaaaa' }
    expect(merge({ [BOB]: slot([x, y]) }, NOW).map((p) => p.id)).toEqual([y.id, x.id])
  })

  it('never renders unknown kinds', () => {
    const value = slot([post({ kind: 'reaction', body: { e: '🔥' } }), post({ body: 'shown' })])
    expect(validate(value, NOW)).toBe(true)
    expect(merge({ [BOB]: value }, NOW).map((p) => p.body)).toEqual(['shown'])
  })

  it('dedupes by userId + id', () => {
    const p = post()
    const seen = new Map()
    absorb(seen, BOB, slot([p]))
    absorb(seen, BOB, slot([p]))
    expect(timeline(seen, NOW)).toHaveLength(1)
  })

  it("keeps a friend's messages after their slot disappears (memory retention)", () => {
    const seen = new Map()
    absorb(seen, BOB, slot([post({ body: 'see you at 7' })]))
    absorb(seen, BOB, null) // Trystero evicted Bob's slot when he went offline
    expect(timeline(seen, NOW).map((p) => p.body)).toEqual(['see you at 7'])
  })

  it('a newer slot from the same person adds to what was seen, never erases it', () => {
    const seen = new Map()
    const older = post({ ts: NOW - 5000, body: 'older' })
    absorb(seen, BOB, slot([older]))
    absorb(seen, BOB, slot([post({ body: 'newer' })])) // after Bob reopened: fresh slot
    expect(timeline(seen, NOW).map((p) => p.body)).toEqual(['older', 'newer'])
  })

  it('hides posts past TTL', () => {
    const seen = new Map()
    absorb(seen, BOB, slot([post({ ts: NOW - TTL_MS - 1 })]))
    expect(timeline(seen, NOW)).toEqual([])
  })

  it('returns only new posts, so only those get stored', () => {
    const seen = new Map()
    const a = post()
    expect(absorb(seen, BOB, slot([a])).map((p) => p.id)).toEqual([a.id])
    const b = post()
    expect(absorb(seen, BOB, slot([a, b])).map((p) => p.id)).toEqual([b.id])
    expect(absorb(seen, BOB, slot([a, b]))).toEqual([])
  })

  it('keeps forgotten posts forgotten (cutoff), even if a friend still carries them', () => {
    const seen = new Map()
    const old = post({ ts: NOW - 1000 })
    const fresh = post({ ts: NOW })
    absorb(seen, BOB, slot([old, fresh]), NOW - 1000)
    expect(timeline(seen, NOW).map((p) => p.id)).toEqual([fresh.id])
  })

  it('shows only what your retention setting allows', () => {
    const day = 24 * 60 * 60 * 1000
    const seen = new Map()
    absorb(seen, BOB, slot([post({ ts: NOW - 2 * day, body: 'two days' }), post({ body: 'now' })]))
    expect(timeline(seen, NOW, day).map((p) => p.body)).toEqual(['now'])
    expect(timeline(seen, NOW, 7 * day).map((p) => p.body)).toEqual(['two days', 'now'])
  })

  it('prunes your own slot to your retention', () => {
    const day = 24 * 60 * 60 * 1000
    const kept = prune([post({ ts: NOW - 2 * day }), post()], NOW, day)
    expect(kept).toHaveLength(1)
  })

  it('accepts posts up to 30 days old, never older', () => {
    expect(TTL_MS).toBe(30 * 24 * 60 * 60 * 1000)
    expect(validate(slot([post({ ts: NOW - 29 * 24 * 60 * 60 * 1000 })]), NOW)).toBe(true)
  })
})
