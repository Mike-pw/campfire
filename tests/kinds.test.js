import { describe, expect, it } from 'vitest'
import {
  conversation,
  latestPerAuthor,
  makeEdit,
  makeProfile,
  makeReacts,
  makeReply,
  makeUnsend,
  matches,
  MAX_REACTS,
  ownForReseed,
  refOf,
  validBody,
} from '../src/kinds.js'
import { makePost } from '../src/feed.js'

const NOW = 1_800_000_000_000
const DAY = 24 * 60 * 60 * 1000
const ME = 'M'.repeat(22)
const SAM = 'S'.repeat(22)
const by = (userId, post) => ({ userId, ...post })
const view = (posts) => conversation(posts, { me: ME, now: NOW, keepMs: 7 * DAY })

describe('reply', () => {
  it('quotes the message it answers', () => {
    const hi = by(SAM, makePost('Show Friday?', NOW - 3000))
    const re = by(ME, makeReply(refOf(hi), 'Yes!', NOW - 2000))
    const [, reply] = view([hi, re])
    expect(reply).toMatchObject({
      kind: 'reply',
      text: 'Yes!',
      quote: { userId: SAM, text: 'Show Friday?' },
    })
  })

  it('shows a gone quote when the original was unsent or is no longer kept', () => {
    const hi = by(SAM, makePost('oops', NOW - 3000))
    const re = by(ME, makeReply(refOf(hi), 'what?', NOW - 2000))
    const un = by(SAM, makeUnsend(hi, NOW - 1000))
    expect(view([hi, re, un]).map((m) => m.quote)).toEqual([{ gone: true }])
    expect(view([re])[0].quote).toEqual({ gone: true })
  })

  it('validates its body', () => {
    expect(validBody('reply', { re: `${SAM}:abcdefghijkl`, text: 'ok' })).toBe(true)
    expect(validBody('reply', { re: 'nope', text: 'ok' })).toBe(false)
    expect(validBody('reply', { re: `${SAM}:abcdefghijkl`, text: '' })).toBe(false)
    expect(validBody('reply', { re: `${SAM}:abcdefghijkl`, text: 'ok', extra: 1 })).toBe(false)
    expect(() => makeReply(`${SAM}:abcdefghijkl`, '   ', NOW)).toThrow()
  })
})

describe('edit', () => {
  it('replaces the text, newest edit wins, and marks it edited', () => {
    const hi = by(ME, makePost('Show at 8', NOW - 5000))
    const e1 = by(ME, makeEdit(hi, 'Show at 9', NOW - 4000))
    const e2 = by(ME, makeEdit(hi, 'Show at 10', NOW - 3000))
    expect(view([hi, e2, e1])[0]).toMatchObject({ text: 'Show at 10', edited: true })
  })

  it('only the author can edit', () => {
    const hi = by(SAM, makePost('mine', NOW - 5000))
    const forged = by(ME, makeEdit(hi, 'not yours', NOW - 4000))
    expect(view([hi, forged])[0]).toMatchObject({ text: 'mine', edited: false })
  })

  it('an edited reply keeps what it replies to', () => {
    const hi = by(SAM, makePost('hi', NOW - 5000))
    const re = by(ME, makeReply(refOf(hi), 'helo', NOW - 4000))
    const fix = by(ME, makeEdit(re, 'hello', NOW - 3000))
    expect(view([hi, re, fix])[1]).toMatchObject({
      text: 'hello',
      edited: true,
      quote: { text: 'hi' },
    })
    const moved = by(ME, {
      ...fix,
      id: 'zzzzzzzzzzzz',
      body: { re: refOf(re), body: { re: `${SAM}:xxxxxxxxxxxx`, text: 'x' } },
    })
    expect(view([hi, re, moved])[1].text).toBe('helo')
  })
})

describe('unsend', () => {
  it('hides the message; only its author can unsend', () => {
    const a = by(ME, makePost('regret', NOW - 3000))
    const b = by(SAM, makePost('keep', NOW - 2000))
    expect(view([a, b, by(ME, makeUnsend(a, NOW))]).map((m) => m.text)).toEqual(['keep'])
    expect(view([a, b, by(ME, makeUnsend(b, NOW))]).map((m) => m.text)).toEqual(['regret', 'keep'])
  })
})

describe('reactions', () => {
  it('counts the newest reactions per person and marks mine', () => {
    const hi = by(SAM, makePost('🔥 show', NOW - 5000))
    const ref = refOf(hi)
    const mine1 = by(ME, makeReacts({}, ref, '👍', NOW - 4000))
    const mine2 = by(ME, makeReacts(mine1.body.on, ref, '❤️', NOW - 3000))
    const sams = by(SAM, makeReacts({}, ref, '❤️', NOW - 2000))
    expect(view([hi, mine1, mine2, sams])[0].reactions).toEqual([
      { emoji: '❤️', count: 2, mine: true },
    ])
  })

  it('clearing removes it; the list is capped', () => {
    const r = makeReacts({ [`${SAM}:aaaaaaaaaaaa`]: '👍' }, `${SAM}:aaaaaaaaaaaa`, '', NOW)
    expect(r.body.on).toEqual({})
    let on = {}
    for (let i = 0; i < MAX_REACTS + 5; i++)
      on = makeReacts(on, `${SAM}:${String(i).padStart(12, 'a')}`, '👍', NOW).body.on
    expect(Object.keys(on).length).toBe(MAX_REACTS)
    expect(validBody('reacts', { on })).toBe(true)
    expect(validBody('reacts', { on: { bad: '👍' } })).toBe(false)
    expect(validBody('reacts', { on: { [`${SAM}:aaaaaaaaaaaa`]: 'a b' } })).toBe(false)
  })
})

describe('profile and one-per-person kinds', () => {
  it('keeps the newest per author', () => {
    const p1 = by(ME, makeProfile('🦊', 3, NOW - 2000))
    const p2 = by(ME, makeProfile('🌲', 5, NOW - 1000))
    expect(latestPerAuthor([p2, p1], 'profile').get(ME).body).toEqual({ emoji: '🌲', color: 5 })
    expect(validBody('profile', { emoji: '🦊', color: 12 })).toBe(false)
    expect(validBody('profile', { emoji: '', color: 1 })).toBe(true) // '' = my initial again
    expect(validBody('profile', { emoji: 'a b', color: 1 })).toBe(false)
    expect(validBody('profile', { emoji: '👨‍👩‍👧‍👦', color: 0 })).toBe(true)
  })

  it('reseed keeps unsent messages out and only the newest one-per-person posts', () => {
    const a = by(ME, makePost('a', NOW - 5000))
    const b = by(ME, makePost('b', NOW - 4000))
    const un = by(ME, makeUnsend(b, NOW - 3000))
    const r1 = by(ME, makeReacts({}, `${SAM}:aaaaaaaaaaaa`, '👍', NOW - 2000))
    const r2 = by(ME, makeReacts({}, `${SAM}:aaaaaaaaaaaa`, '🔥', NOW - 1000))
    const theirs = by(SAM, makePost('x', NOW))
    const out = ownForReseed([a, b, un, r1, r2, theirs], ME)
    expect(out.map((p) => p.kind).sort()).toEqual(['reacts', 'text', 'unsend'])
    expect(out.find((p) => p.kind === 'reacts').body.on).toEqual({ [`${SAM}:aaaaaaaaaaaa`]: '🔥' })
    expect(out.every((p) => !('userId' in p))).toBe(true)
  })
})

describe('search', () => {
  it('ignores case and accents', () => {
    expect(matches('Café at the Rec Room', 'cafe')).toBe(true)
    expect(matches('Café', 'CAFÉ')).toBe(true)
    expect(matches('hello', '   ')).toBe(false)
    expect(matches('hello', 'bye')).toBe(false)
  })
})
