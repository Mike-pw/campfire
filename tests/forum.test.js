import { describe, expect, it } from 'vitest'
import { GROUP_SLOT_BUDGET, MAX_MEMBERS, TTL_MS } from '../src/config.js'
import {
  closeMembership,
  commentsFor,
  emptyGroupSlot,
  fitGroupSlot,
  makeComment,
  makeTopic,
  score,
  topicList,
  cleanGroupSlot,
  validateGroupSlot as validateShape,
} from '../src/forum.js'

// Rule C1: shape check + every post survives cleaning.
const validateGroupSlot = (value, now) =>
  validateShape(value, now) && cleanGroupSlot(value, now) === value

const NOW = 1_800_000_000_000
const uid = (c) => c.repeat(22)
const [A, B, C, X] = ['A', 'B', 'C', 'X'].map(uid)
const slot = (over = {}) => ({ ...emptyGroupSlot('Sam'), ...over })
const seenOf = (...posts) => new Map(posts.map((p) => [`${p.userId}:${p.id}`, p]))
const by = (userId, post) => ({ userId, ...post })

describe('making posts', () => {
  it('topics need a title; limits are in characters', () => {
    expect(makeTopic('  Saturday hike? ', '', NOW).body).toEqual({
      title: 'Saturday hike?',
      text: '',
    })
    expect(() => makeTopic('  ', 'x', NOW)).toThrow('Title needed')
    expect(() => makeTopic('🔥'.repeat(121), '', NOW)).toThrow('Title too long')
    expect(makeTopic('🔥'.repeat(120), '', NOW).body.title).toHaveLength(240) // UTF-16 units
  })

  it('comments must point at a topic key', () => {
    const t = by(A, makeTopic('t', '', NOW))
    expect(makeComment(`${A}:${t.id}`, 'yes', NOW).body.on).toBe(`${A}:${t.id}`)
    expect(() => makeComment('nope', 'yes', NOW)).toThrow('Bad topic')
    expect(() => makeComment(`${A}:${t.id}`, '  ', NOW)).toThrow('Empty comment')
  })
})

describe('validateGroupSlot', () => {
  const topic = makeTopic('Hike', 'Sat 9am', NOW)
  const comment = makeComment(`${A}:${topic.id}`, 'in!', NOW)

  it('accepts a well-formed slot', () => {
    expect(
      validateGroupSlot(
        slot({ posts: [topic, comment], admitted: [A, B], votes: { [`${A}:${topic.id}`]: 1 } }),
        NOW,
      ),
    ).toBe(true)
  })

  it('rejects extra or missing fields, bad votes, bad admitted lists', () => {
    expect(validateGroupSlot({ ...slot(), extra: 1 }, NOW)).toBe(false)
    const noVotes = slot()
    delete noVotes.votes
    expect(validateGroupSlot(noVotes, NOW)).toBe(false)
    expect(validateGroupSlot(slot({ votes: { [`${A}:${topic.id}`]: 2 } }), NOW)).toBe(false)
    expect(validateGroupSlot(slot({ votes: { 'not-a-key': 1 } }), NOW)).toBe(false)
    expect(validateGroupSlot(slot({ admitted: ['short'] }), NOW)).toBe(false)
    expect(validateGroupSlot(slot({ admitted: Array(MAX_MEMBERS + 1).fill(A) }), NOW)).toBe(false)
  })

  it('rejects malformed topics and comments', () => {
    const bad = [
      { ...topic, body: { title: '', text: '' } },
      { ...topic, body: { title: 'x'.repeat(121), text: '' } },
      { ...topic, body: { title: 'ok' } },
      { ...comment, body: { on: 'x', text: 'hi' } },
      { ...comment, body: { on: `${A}:${topic.id}`, text: '' } },
      { ...topic, ts: NOW - TTL_MS - 11 * 60 * 1000 },
    ]
    for (const p of bad) expect(validateGroupSlot(slot({ posts: [p] }), NOW)).toBe(false)
  })

  it('accepts unknown kinds for the future (small), and duplicate ids are rejected', () => {
    expect(
      validateGroupSlot(slot({ posts: [{ ...topic, kind: 'poll', body: { q: 1 } }] }), NOW),
    ).toBe(true)
    expect(validateGroupSlot(slot({ posts: [topic, topic] }), NOW)).toBe(false)
  })
})

describe('fitGroupSlot', () => {
  it('drops posts past retention and keeps the slot under budget, oldest first', () => {
    const big = Array.from({ length: 50 }, (_, i) => makeTopic('t', 'x'.repeat(1999), NOW - 50 + i))
    const fitted = fitGroupSlot(slot({ posts: big }), NOW)
    expect(new TextEncoder().encode(JSON.stringify(fitted)).length).toBeLessThanOrEqual(
      GROUP_SLOT_BUDGET,
    )
    expect(fitted.posts.at(-1)).toEqual(big.at(-1))
    expect(validateGroupSlot(fitted, NOW)).toBe(true)
    const day = 24 * 60 * 60 * 1000
    const old = makeTopic('old', '', NOW - 2 * day)
    expect(fitGroupSlot(slot({ posts: [old] }), NOW, day).posts).toEqual([])
  })

  it('forgets votes on topics that are gone', () => {
    const v = { [`${A}:aaaaaaaaaaaa`]: 1, [`${B}:bbbbbbbbbbbb`]: -1 }
    const fitted = fitGroupSlot(slot({ votes: v }), NOW, TTL_MS, new Set([`${A}:aaaaaaaaaaaa`]))
    expect(fitted.votes).toEqual({ [`${A}:aaaaaaaaaaaa`]: 1 })
  })
})

describe('closeMembership', () => {
  it('adds people vouched for by members, transitively', () => {
    const slots = new Map([
      [A, slot({ admitted: [B] })],
      [B, slot({ admitted: [C] })],
    ])
    expect(closeMembership([A], slots).sort()).toEqual([A, B, C].sort())
  })

  it("ignores lists from people who aren't members", () => {
    const slots = new Map([[X, slot({ admitted: [X, C] })]])
    expect(closeMembership([A], slots)).toEqual([A])
  })

  it('never grows past the member cap', () => {
    const many = Array.from(
      { length: MAX_MEMBERS + 10 },
      (_, i) => `${String(i).padStart(3, '0')}${'z'.repeat(19)}`,
    )
    const slots = new Map([
      [A, slot({ admitted: many.slice(0, MAX_MEMBERS) })],
      [many[0], slot({ admitted: many })],
    ])
    expect(closeMembership([A], slots).length).toBe(MAX_MEMBERS)
  })
})

describe('topics, votes, comments', () => {
  const t1 = by(A, { ...makeTopic('Older but loved', '', NOW - 5000) })
  const t2 = by(B, { ...makeTopic('Newest', '', NOW) })
  const k1 = `${A}:${t1.id}`
  const k2 = `${B}:${t2.id}`
  const c1 = by(B, makeComment(k1, 'yes', NOW - 100))
  const c2 = by(A, makeComment(k1, 'great', NOW - 50))
  const spam = by(X, makeTopic('Not a member', '', NOW))
  const seen = seenOf(t1, t2, c1, c2, spam)
  const votes = new Map([
    [A, { [k1]: 1 }],
    [B, { [k1]: 1, [k2]: -1 }],
    [X, { [k2]: 1 }], // not a member: doesn't count
  ])
  const members = [A, B]

  it('Top sorts by score, New by time; non-members are invisible', () => {
    const top = topicList(seen, votes, { members, now: NOW, sort: 'top' })
    expect(top.map((t) => t.body.title)).toEqual(['Older but loved', 'Newest'])
    expect(top[0]).toMatchObject({ up: 2, down: 0, score: 2, comments: 2 })
    expect(top[1]).toMatchObject({ up: 0, down: 1, score: -1 })
    const fresh = topicList(seen, votes, { members, now: NOW, sort: 'new' })
    expect(fresh.map((t) => t.body.title)).toEqual(['Newest', 'Older but loved'])
  })

  it('calm: newest first, helpful posts linger a little, doubts never bury', () => {
    const H = 60 * 60 * 1000
    const old = by(A, { ...makeTopic('Helpful tip, 10 h old', '', NOW - 10 * H) })
    const mid = by(B, { ...makeTopic('Chat, 4 h old', '', NOW - 4 * H) })
    const doubtedNew = by(A, { ...makeTopic('Doubted, 1 h old', '', NOW - 1 * H) })
    const ancient = by(B, { ...makeTopic('Loved, 5 days old', '', NOW - 120 * H) })
    const s2 = seenOf(old, mid, doubtedNew, ancient)
    const v = new Map([
      [A, { [`${A}:${old.id}`]: 1, [`${B}:${ancient.id}`]: 1, [`${A}:${doubtedNew.id}`]: -1 }],
      [B, { [`${A}:${old.id}`]: 1, [`${B}:${ancient.id}`]: 1, [`${A}:${doubtedNew.id}`]: -1 }],
    ])
    const calm = topicList(s2, v, { members, now: NOW, sort: 'calm', keepMs: 30 * 24 * H })
    expect(calm.map((t) => t.body.title)).toEqual([
      'Helpful tip, 10 h old', // 2 helpful = 12 h newer: above the 4 h chat
      'Doubted, 1 h old', // doubts don't push it down
      'Chat, 4 h old',
      'Loved, 5 days old', // the boost is capped: nothing stays on top forever
    ])
  })

  it('one vote per person: their current vote', () => {
    expect(score(votes, k2, members)).toEqual({ up: 0, down: 1, score: -1 })
    expect(score(votes, k2, [...members, X])).toEqual({ up: 1, down: 1, score: 0 })
  })

  it('comments are chronological and only for that topic', () => {
    expect(commentsFor(seen, k1, { members, now: NOW }).map((c) => c.body.text)).toEqual([
      'yes',
      'great',
    ])
    expect(commentsFor(seen, k2, { members, now: NOW })).toEqual([])
  })

  it('retention hides old topics', () => {
    const list = topicList(seen, votes, { members, now: NOW, keepMs: 1000 })
    expect(list.map((t) => t.body.title)).toEqual(['Newest'])
  })
})

describe('slot v2 (spec v4)', () => {
  const topic = makeTopic('Hike', '', NOW)
  it('accepts signed posts, keys, vote signature; still accepts v1 slots', () => {
    const v2 = {
      ...emptyGroupSlot('Sam'),
      keys: { [A]: 'k'.repeat(87) },
      vt: NOW,
      vsig: 's'.repeat(86),
      posts: [{ ...topic, sig: 's'.repeat(86) }],
    }
    expect(validateGroupSlot(v2, NOW)).toBe(true)
    const v1 = { v: 1, name: 'Sam', admitted: [], votes: {}, posts: [topic] }
    expect(validateGroupSlot(v1, NOW)).toBe(true)
  })

  it('rejects bad signatures, keys and vote times', () => {
    const base = emptyGroupSlot('Sam')
    expect(validateGroupSlot({ ...base, posts: [{ ...topic, sig: 'short' }] }, NOW)).toBe(false)
    expect(validateGroupSlot({ ...base, keys: { [A]: 'short' } }, NOW)).toBe(false)
    expect(validateGroupSlot({ ...base, keys: { nope: 'k'.repeat(87) } }, NOW)).toBe(false)
    expect(validateGroupSlot({ ...base, vt: NOW + 60 * 60 * 1000 }, NOW)).toBe(false)
    expect(validateGroupSlot({ ...base, vsig: 'x' }, NOW)).toBe(false)
    expect(
      validateGroupSlot({ v: 1, name: 'Sam', admitted: [], votes: {}, posts: [], keys: {} }, NOW),
    ).toBe(false)
  })

  it('carried posts must be signed, of any kind (rule C2: carry what you do not understand)', async () => {
    const { validCarriedPost } = await import('../src/forum.js')
    expect(validCarriedPost({ ...topic, sig: 's'.repeat(86) }, NOW)).toBe(true)
    expect(validCarriedPost(topic, NOW)).toBe(false)
    expect(validCarriedPost({ ...topic, kind: 'poll', body: {}, sig: 's'.repeat(86) }, NOW)).toBe(
      true,
    )
    expect(validCarriedPost({ ...topic, kind: 'poll', body: {} }, NOW)).toBe(false)
  })
})

describe('circles (sealed)', () => {
  it('seal and dissolve posts validate; malformed ones do not', async () => {
    const seal = { id: 'seal00000001', kind: 'seal', ts: NOW, body: { members: [A, B] } }
    const dissolve = { id: 'diss00000001', kind: 'dissolve', ts: NOW, body: {} }
    expect(validateGroupSlot(slot({ posts: [seal, dissolve] }), NOW)).toBe(true)
    expect(validateGroupSlot(slot({ posts: [{ ...seal, body: { members: ['x'] } }] }), NOW)).toBe(
      false,
    )
    expect(validateGroupSlot(slot({ posts: [{ ...dissolve, body: { why: 1 } }] }), NOW)).toBe(false)
  })

  it('only the creator seals; the first sealed member to leave afterwards ends it', async () => {
    const { circleState } = await import('../src/forum.js')
    const group = { type: 'sealed', createdBy: A }
    const fake = by(B, { id: 'seal0000000b', kind: 'seal', ts: NOW, body: { members: [B, X] } })
    const seal = by(A, {
      id: 'seal0000000a',
      kind: 'seal',
      ts: NOW + 1,
      body: { members: [A, B, C] },
    })
    const early = by(C, { id: 'diss0000000c', kind: 'dissolve', ts: NOW, body: {} })
    const outsider = by(X, { id: 'diss0000000x', kind: 'dissolve', ts: NOW + 5, body: {} })
    const left = by(B, { id: 'diss0000000b', kind: 'dissolve', ts: NOW + 9, body: {} })
    expect(circleState(seenOf(fake), group)).toEqual({ sealed: null, ended: null })
    expect(circleState(seenOf(fake, seal, early, outsider), group)).toEqual({
      sealed: [A, B, C],
      ended: null,
    })
    expect(circleState(seenOf(seal, left), group).ended).toEqual({ by: B, ts: NOW + 9 })
    expect(circleState(seenOf(seal, left), { ...group, type: 'open' }).sealed).toBeNull()
  })
})

describe('close circle', () => {
  it('joins only when everyone has met everyone', async () => {
    const { closeCircleMembers, notYetMet } = await import('../src/forum.js')
    // A created it and invited B then C. B hasn't met C.
    const met = new Map([
      [A, [A, B, C]],
      [B, [A, B]],
      [C, [A, C]],
    ])
    expect(closeCircleMembers(A, met)).toEqual([A, B])
    expect(notYetMet(C, [A, B], met)).toEqual([B])
    // B and C pair: both apps now list each other.
    met.set(B, [A, B, C])
    met.set(C, [A, B, C])
    expect(closeCircleMembers(A, met)).toEqual([A, B, C])
  })

  it('every phone reaches the same answer, whatever it saw first', async () => {
    const { closeCircleMembers } = await import('../src/forum.js')
    const evidence = [
      [A, [A, B, C]],
      [B, [A, B]],
      [C, [A, C]],
    ]
    const forward = closeCircleMembers(A, new Map(evidence))
    const backward = closeCircleMembers(A, new Map([...evidence].reverse()))
    expect(forward).toEqual(backward)
    expect(forward).toEqual([A, B]) // the creator invited B first
  })

  it('the newcomer must have met everyone too; unknown people never get in', async () => {
    const { closeCircleMembers } = await import('../src/forum.js')
    expect(closeCircleMembers(A, new Map([[A, [A, B]]]))).toEqual([A]) // B's app hasn't said
    expect(closeCircleMembers(A, new Map([[X, [A, X]]]))).toEqual([A])
  })
})

describe('vault records', () => {
  it('vaultdef and vaultnote validate; malformed ones do not', () => {
    const iv = 'a'.repeat(16)
    const def = {
      id: 'vdef00000001',
      kind: 'vaultdef',
      ts: NOW,
      body: { vault: 'vault0000001', holders: [A, B], iv, ct: 'c'.repeat(40) },
    }
    const note = {
      id: 'note00000001',
      kind: 'vaultnote',
      ts: NOW,
      body: { vault: 'vault0000001', iv, ct: 'c'.repeat(100) },
    }
    expect(validateGroupSlot(slot({ posts: [def, note] }), NOW)).toBe(true)
    expect(
      validateGroupSlot(slot({ posts: [{ ...def, body: { ...def.body, holders: [] } }] }), NOW),
    ).toBe(false)
    expect(
      validateGroupSlot(slot({ posts: [{ ...note, body: { ...note.body, iv: 'short' } }] }), NOW),
    ).toBe(false)
    expect(
      validateGroupSlot(
        slot({ posts: [{ ...note, body: { ...note.body, ct: 'x'.repeat(4000) } }] }),
        NOW,
      ),
    ).toBe(false)
  })
})
