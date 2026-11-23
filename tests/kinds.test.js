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

describe('groups: edits, unsends and mentions', async () => {
  const { applyChanges, makeMention, mentionsOf } = await import('../src/kinds.js')
  const { makeComment, makeTopic, validGroupBody } = await import('../src/forum.js')
  const opts = { validFor: validGroupBody }

  it('edits a topic and a comment, but a comment cannot be moved to another topic', () => {
    const t = by(ME, makeTopic('Gig', 'Fri 8pm', NOW - 5000))
    const c = by(SAM, makeComment(refOf(t), 'in!', NOW - 4000))
    const et = by(ME, makeEdit(t, { title: 'Gig moved', text: 'Sat 9pm' }, NOW - 3000))
    const ec = by(SAM, makeEdit(c, 'in for sure', NOW - 2000))
    const moved = by(SAM, {
      ...makeEdit(c, 'x', NOW - 1000),
      body: { re: refOf(c), body: { on: `${ME}:zzzzzzzzzzzz`, text: 'x' } },
    })
    const out = applyChanges([t, c, et, ec, moved], opts)
    expect(out.find((p) => p.kind === 'topic')).toMatchObject({
      body: { title: 'Gig moved', text: 'Sat 9pm' },
      edited: true,
    })
    expect(out.find((p) => p.kind === 'comment')).toMatchObject({
      body: { text: 'in for sure' },
      edited: true,
    })
    expect(out.some((p) => p.kind === 'edit')).toBe(false)
  })

  it('rejects an edit whose body is invalid for the kind', () => {
    const t = by(ME, makeTopic('Gig', '', NOW - 5000))
    const bad = by(ME, {
      ...makeEdit(t, { title: 'ok', text: '' }, NOW),
      body: { re: refOf(t), body: { title: '' } },
    })
    expect(applyChanges([t, bad], opts)[0].edited).toBeUndefined()
  })

  it('group replies may be up to 1000 characters; 1:1 replies 500', () => {
    const long = 'x'.repeat(800)
    expect(() => makeReply(`${SAM}:aaaaaaaaaaaa`, long, NOW, `${SAM}:bbbbbbbbbbbb`)).not.toThrow()
    expect(() => makeReply(`${SAM}:aaaaaaaaaaaa`, long, NOW)).toThrow()
  })

  it('finds mentions of me by members, newer than my last look', () => {
    const c = by(SAM, makeComment(`${ME}:aaaaaaaaaaaa`, '@Me look', NOW - 2000))
    const m = by(SAM, makeMention(c, [ME], NOW - 1000))
    expect(mentionsOf([c, m], ME, { since: 0, members: [ME, SAM] })).toEqual([refOf(c)])
    expect(mentionsOf([c, m], ME, { since: NOW, members: [ME, SAM] })).toEqual([])
    expect(mentionsOf([c, m], ME, { since: 0, members: [ME] })).toEqual([]) // not a member
    const forged = by(ME, makeMention(c, [ME], NOW - 500)) // can't mention on someone else's post
    expect(mentionsOf([c, forged], ME, { since: 0 })).toEqual([])
  })
})

describe("plans (Let's meet)", async () => {
  const { makeEvent, makeRsvps, plans, upcoming, staleOwnPlans, mapUrl, ics, eventEnd } =
    await import('../src/kinds.js')
  const base = {
    title: 'Band show',
    start: NOW + DAY,
    tz: 'America/Winnipeg',
    place: 'The Rec Room',
  }

  it('builds and validates; bad fields are refused', () => {
    const e = makeEvent(base, NOW)
    expect(e.body).toMatchObject({ title: 'Band show', place: 'The Rec Room' })
    expect(e.body.link).toBeUndefined()
    expect(() => makeEvent({ ...base, title: ' ' }, NOW)).toThrow()
    expect(() => makeEvent({ ...base, link: 'javascript:alert(1)' }, NOW)).toThrow()
    expect(() => makeEvent({ ...base, link: 'http://insecure.example' }, NOW)).toThrow()
    expect(() => makeEvent({ ...base, end: base.start - 1 }, NOW)).toThrow()
    expect(validBody('event', { ...e.body, extra: 1 })).toBe(false)
  })

  it('newest version per author and eid wins; answers are tallied', () => {
    const v1 = by(ME, makeEvent(base, NOW - 3000))
    const v2 = by(ME, makeEvent({ ...base, title: 'Band show (moved)' }, NOW - 2000, v1.body.eid))
    const key = `${ME}:${v1.body.eid}`
    const a1 = by(SAM, makeRsvps({}, key, 'maybe', NOW - 1500))
    const a2 = by(SAM, makeRsvps(a1.body.on, key, 'yes', NOW - 1000))
    const mine = by(ME, makeRsvps({}, key, 'yes', NOW - 900))
    const [p] = plans([v1, v2, a1, a2, mine], { me: ME })
    expect(p).toMatchObject({ key, title: 'Band show (moved)', mine: 'yes' })
    expect(p.answers.yes.sort()).toEqual([ME, SAM].sort())
    expect(p.answers.maybe).toEqual([])
  })

  it("someone else can't edit my plan; non-members are ignored in groups", () => {
    const v1 = by(ME, makeEvent(base, NOW - 3000))
    const fake = by(SAM, makeEvent({ ...base, title: 'Hijacked' }, NOW - 2000, v1.body.eid))
    const list = plans([v1, fake], { me: ME })
    expect(list.find((e) => e.author === ME).title).toBe('Band show')
    expect(plans([v1, fake], { me: ME, members: [ME] }).length).toBe(1)
  })

  it('upcoming, re-sharing and map links', () => {
    const past = { start: NOW - 3 * DAY, tz: 'UTC', author: ME, ts: NOW - 4 * DAY }
    const soon = { start: NOW + DAY, tz: 'UTC', author: ME, ts: NOW - 4 * DAY, place: 'Café Ö' }
    expect(upcoming([past, soon], NOW)).toEqual([soon])
    expect(staleOwnPlans([past, soon], ME, NOW)).toEqual([soon])
    expect(eventEnd({ start: 0 })).toBe(3 * 60 * 60 * 1000)
    expect(mapUrl(soon, { native: true })).toBe('geo:0,0?q=Caf%C3%A9%20%C3%96')
    expect(mapUrl(soon)).toBe('https://www.openstreetmap.org/search?query=Caf%C3%A9%20%C3%96')
    expect(mapUrl({ ...soon, link: 'https://maps.example/p' })).toBe('https://maps.example/p')
  })

  it('makes a standard calendar entry', () => {
    const text = ics(
      { key: `${ME}:abcdefghijkl`, title: 'A; B, C', start: Date.UTC(2026, 0, 1, 20), tz: 'UTC' },
      NOW,
    )
    expect(text).toContain('BEGIN:VEVENT\r\n')
    expect(text).toContain(String.raw`SUMMARY:A\; B\, C` + '\r\n')
    expect(text).toContain('DTSTART:20260101T200000Z\r\n')
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true)
  })
})

describe('shared lists', async () => {
  const {
    makeList,
    makeItems,
    lists,
    ownForReseed: reseed,
    singleId,
  } = await import('../src/kinds.js')

  it('everyone adds; the newest tick by anyone wins; removed items go', () => {
    const l = by(ME, makeList('Groceries', NOW - 9000))
    const ref = `${ME}:${l.body.lid}`
    const m1 = by(ME, makeItems(ref, null, { add: 'Milk' }, NOW - 8000))
    const m2 = by(ME, makeItems(ref, m1.body, { add: 'Eggs' }, NOW - 7000))
    const s1 = by(SAM, makeItems(ref, null, { add: 'Coffee' }, NOW - 6000))
    const milk = `${ME}.${m2.body.add[0][0]}`
    const eggs = `${ME}.${m2.body.add[1][0]}`
    const s2 = by(SAM, makeItems(ref, s1.body, { mark: [milk, 'done'] }, NOW - 5000))
    const m3 = by(ME, makeItems(ref, m2.body, { mark: [eggs, 'gone'] }, NOW - 4000))
    const [list] = lists([l, m1, m2, s1, s2, m3])
    expect(list.title).toBe('Groceries')
    expect(list.items.map((i) => [i.text, i.state])).toEqual([
      ['Milk', 'done'],
      ['Coffee', 'open'],
    ])
    const s3 = by(SAM, makeItems(ref, s2.body, { mark: [milk, 'open'] }, NOW - 3000))
    expect(lists([l, m2, s3, m3])[0].items[0].state).toBe('open')
  })

  it('renaming and closing; members only in groups; bad bodies refused', () => {
    const l = by(ME, makeList('Set list', NOW - 3000))
    const renamed = by(ME, makeList('Set list (Fri)', NOW - 2000, l.body.lid))
    expect(lists([l, renamed])[0].title).toBe('Set list (Fri)')
    const closed = by(ME, makeList('Set list (Fri)', NOW - 1000, l.body.lid, true))
    expect(lists([l, renamed, closed])).toEqual([])
    expect(lists([l], { members: [SAM] })).toEqual([])
    expect(() => makeList('  ', NOW)).toThrow()
    expect(
      validBody('items', { list: `${ME}:aaaaaaaaaaaa`, add: [['short', 'x', 1]], marks: {} }),
    ).toBe(false)
    expect(
      validBody('items', { list: `${ME}:aaaaaaaaaaaa`, add: [['aaaaaaaaaaaa', 'x']], marks: {} }),
    ).toBe(false)
  })

  it('one items post per person per list is kept on reseed', () => {
    const a1 = by(ME, makeItems(`${ME}:aaaaaaaaaaaa`, null, { add: 'x' }, NOW - 3000))
    const a2 = by(ME, makeItems(`${ME}:aaaaaaaaaaaa`, a1.body, { add: 'y' }, NOW - 2000))
    const b1 = by(ME, makeItems(`${ME}:bbbbbbbbbbbb`, null, { add: 'z' }, NOW - 1000))
    const out = reseed([a1, a2, b1], ME)
    expect(out.length).toBe(2)
    expect(out.map((p) => singleId({ ...p, userId: ME })).sort()).toEqual([
      `items|${ME}:aaaaaaaaaaaa`,
      `items|${ME}:bbbbbbbbbbbb`,
    ])
  })
})

describe('introductions', async () => {
  const { makeIntros } = await import('../src/kinds.js')
  it('both friends get the same introduction, each told about the other', () => {
    const a = { userId: 'A'.repeat(22), name: 'Sam' }
    const b = { userId: 'B'.repeat(22), name: 'Alex' }
    const { toA, toB } = makeIntros(a, b, NOW)
    expect(toA.body).toMatchObject({ who: b.userId, name: 'Alex' })
    expect(toB.body).toMatchObject({ who: a.userId, name: 'Sam' })
    expect(toA.body.iid).toBe(toB.body.iid)
    expect(toA.body.secret).toBe(toB.body.secret)
    expect(validBody('intro', toA.body)).toBe(true)
    expect(validBody('intro', { ...toA.body, who: 'nope' })).toBe(false)
  })
})

describe('relays shared by friends (D6)', async () => {
  const { makeRelays, recommendedRelays } = await import('../src/kinds.js')
  it('validates bare wss origins and ranks recommendations', () => {
    expect(validBody('relays', { urls: ['wss://relay.example.org'] })).toBe(true)
    for (const bad of ['ws://x.org', 'wss://x.org/path', 'wss://*.x.org', 'https://x.org']) {
      expect(validBody('relays', { urls: [bad] })).toBe(false)
    }
    const sam = [by(SAM, makeRelays(['wss://a.example', 'wss://built.in', 'wss://b.example'], NOW))]
    const alex = [by('X'.repeat(22), makeRelays(['wss://b.example'], NOW))]
    expect(recommendedRelays([sam, alex], ['wss://built.in'], 3)).toEqual([
      'wss://b.example',
      'wss://a.example',
    ])
    expect(recommendedRelays([sam, alex], ['wss://built.in'], 1)).toEqual(['wss://b.example'])
  })
})

describe('moves in groups (mvc / moved)', async () => {
  const { makeMoveCommit, makeMoved, moveCommits, singleId, validBody } =
    await import('../src/kinds.js')
  const C = 'c'.repeat(43)
  const R = 'r'.repeat(43)
  const FROM = 'F'.repeat(22)

  it('accepts well-formed bodies only', () => {
    expect(validBody('mvc', makeMoveCommit(C, NOW).body)).toBe(true)
    expect(validBody('mvc', { c: 'short' })).toBe(false)
    expect(validBody('mvc', { c: C, extra: 1 })).toBe(false)
    expect(validBody('moved', makeMoved(FROM, R, C, NOW).body)).toBe(true)
    expect(validBody('moved', { from: 'nope', reveal: R, c: C })).toBe(false)
    expect(validBody('moved', { from: FROM, reveal: R })).toBe(false)
  })

  it('one per person, newest wins', () => {
    const a = { ...makeMoveCommit(C, NOW), userId: SAM }
    const b = { ...makeMoveCommit('d'.repeat(43), NOW + 1), userId: SAM }
    expect(singleId(a)).toBe(singleId(b))
    expect(moveCommits([b, a]).get(SAM)).toBe('d'.repeat(43))
  })
})

describe('notes: Text or List, and line order', async () => {
  const { lists, makeList, makeItems, makeNoteType, makeNoteOrder, TODO_PREFIX, validBody } =
    await import('../src/kinds.js')
  const header = by(ME, makeList('Trip', NOW - 9000))
  const ref = `${ME}:${header.body.lid}`
  const a = by(ME, makeItems(ref, null, { add: 'Tent' }, NOW - 8000))
  const b = by(ME, makeItems(ref, a.body, { add: 'Stove' }, NOW - 7000))
  const c = by(SAM, makeItems(ref, null, { add: 'Map' }, NOW - 6000))
  const keys = (l) => l.items.map((i) => i.body)

  it('a note is Text unless every line is a to-do or its maker says List', () => {
    expect(lists([header, b, c])[0].type).toBe('text')
    const todo = by(ME, makeItems(ref, null, { add: `${TODO_PREFIX}Tent` }, NOW - 8000))
    expect(lists([header, todo])[0].type).toBe('list')
    const typed = by(ME, makeNoteType(ref, 'list', NOW - 5000))
    expect(lists([header, b, c, typed])[0].type).toBe('list')
    // Only the maker decides.
    const other = by(SAM, makeNoteType(ref, 'text', NOW - 4000))
    expect(lists([header, b, c, typed, other])[0].type).toBe('list')
  })

  it('anyone can arrange lines; the newest order wins; new lines go after', () => {
    const [tent, stove, map] = lists([header, b, c])[0].items.map((i) => i.key)
    expect(keys(lists([header, b, c])[0])).toEqual(['Tent', 'Stove', 'Map'])
    const o1 = by(SAM, makeNoteOrder(ref, [map, tent], NOW - 5000))
    expect(keys(lists([header, b, c, o1])[0])).toEqual(['Map', 'Tent', 'Stove'])
    const o2 = by(ME, makeNoteOrder(ref, [stove, map, tent], NOW - 4000))
    expect(keys(lists([header, b, c, o1, o2])[0])).toEqual(['Stove', 'Map', 'Tent'])
  })

  it('in a List, done lines sink to the bottom', () => {
    const [tent] = lists([header, b, c])[0].items.map((i) => i.key)
    const done = by(SAM, makeItems(ref, c.body, { mark: [tent, 'done'] }, NOW - 3000))
    const typed = by(ME, makeNoteType(ref, 'list', NOW - 5000))
    expect(keys(lists([header, b, done, typed])[0])).toEqual(['Stove', 'Map', 'Tent'])
    expect(keys(lists([header, b, done])[0])).toEqual(['Tent', 'Stove', 'Map']) // Text: no sinking
  })

  it('rejects malformed type and order records', () => {
    expect(validBody('ntype', { list: ref, type: 'drawing' })).toBe(false)
    expect(validBody('norder', { list: ref, order: ['nope'] })).toBe(false)
    expect(validBody('norder', makeNoteOrder(ref, [], NOW).body)).toBe(true)
  })
})

describe('repeating plans and plan sections', async () => {
  const { makeEvent, occurrence, planSections, ics, rrule, validBody } =
    await import('../src/kinds.js')
  const at = (y, m, d, h = 19) => new Date(y, m - 1, d, h).getTime()
  const plan = (fields) => ({
    key: `${ME}:${'e'.repeat(12)}`,
    author: ME,
    ...makeEvent({ title: 'Band practice', tz: 'UTC', ...fields }, NOW).body,
  })

  it('accepts only the known repeats', () => {
    expect(validBody('event', makeEvent({ title: 'x', start: NOW, tz: 'UTC' }, NOW).body)).toBe(
      true,
    )
    expect(makeEvent({ title: 'x', start: NOW, tz: 'UTC', every: 'week' }, NOW).body.every).toBe(
      'week',
    )
    expect(makeEvent({ title: 'x', start: NOW, tz: 'UTC', every: 'daily' }, NOW).body.every).toBe(
      undefined,
    )
  })

  it('weekly and fortnightly plans move to their next date, keeping the time', () => {
    const e = plan({ start: at(2026, 1, 1), end: at(2026, 1, 1, 21), every: 'week' })
    const next = occurrence(e, at(2026, 1, 20, 12))
    expect(new Date(next.start).getDate()).toBe(22)
    expect(new Date(next.start).getHours()).toBe(19)
    expect(next.end - next.start).toBe(2 * 60 * 60 * 1000)
    expect(next.seriesStart).toBe(e.start)
    const two = occurrence({ ...e, every: '2weeks' }, at(2026, 1, 20, 12))
    expect(new Date(two.start).getDate()).toBe(29)
    // While one is on, it's that one.
    expect(new Date(occurrence(e, at(2026, 1, 22, 20)).start).getDate()).toBe(22)
  })

  it('monthly on the 31st lands on the last day of shorter months; yearly keeps the date', () => {
    const e = plan({ start: at(2026, 1, 31), every: 'month' })
    expect(new Date(occurrence(e, at(2026, 2, 10)).start).getDate()).toBe(28)
    expect(new Date(occurrence(e, at(2026, 3, 5)).start).getDate()).toBe(31)
    const y = plan({ start: at(2020, 6, 15), allDay: true, every: 'year' })
    const next = occurrence(y, at(2026, 7, 1))
    expect([new Date(next.start).getFullYear(), new Date(next.start).getMonth() + 1]).toEqual([
      2027, 6,
    ])
  })

  it('one-off plans stay as they are', () => {
    const e = plan({ start: at(2026, 1, 1) })
    expect(occurrence(e, at(2026, 5, 1))).toBe(e)
  })

  it('sorts plans into now, today, this week and later', () => {
    const now = at(2026, 3, 10, 18)
    const list = [
      plan({ title: 'On now', start: now - 3600_000, end: now + 3600_000 }),
      plan({ title: 'Tonight', start: at(2026, 3, 10, 21) }),
      plan({ title: 'Friday', start: at(2026, 3, 13) }),
      plan({ title: 'Next month', start: at(2026, 4, 10) }),
      plan({ title: 'Yesterday', start: at(2026, 3, 9, 12), end: at(2026, 3, 9, 13) }),
      plan({ title: 'Weekly', start: at(2026, 1, 6, 19), every: 'week' }), // Tuesdays
    ].map((e, i) => ({ ...e, key: `${ME}:${String(i).repeat(12)}` }))
    const s = planSections(list, now)
    const titles = (k) => s[k].map((e) => e.title)
    expect(titles('now')).toEqual(['On now'])
    expect(titles('today')).toEqual(['Weekly', 'Tonight']) // the weekly one is at 7, tonight at 9
    expect(titles('week')).toEqual(['Friday'])
    expect(titles('later')).toEqual(['Next month'])
  })

  it('goes into calendars as a series (RRULE)', () => {
    expect(rrule({ every: '2weeks' })).toBe('FREQ=WEEKLY;INTERVAL=2')
    expect(rrule({})).toBe('')
    const file = ics(plan({ start: at(2026, 1, 6), every: 'month' }), NOW)
    expect(file).toContain('RRULE:FREQ=MONTHLY')
    expect(ics(plan({ start: at(2026, 1, 6) }), NOW)).not.toContain('RRULE')
  })
})

describe('claiming lines ("I’ll bring it")', async () => {
  const { lists, makeList, makeItems, makeClaims, validBody } = await import('../src/kinds.js')
  const header = by(ME, makeList('Bring: Potluck', NOW - 9000))
  const ref = `${ME}:${header.body.lid}`
  const items = by(ME, makeItems(ref, null, { add: '[ ] Salad' }, NOW - 8000))
  const more = by(ME, makeItems(ref, items.body, { add: '[ ] Chips' }, NOW - 7000))
  const [salad, chips] = lists([header, more])[0].items.map((i) => i.key)

  it('shows who took each line, in the order they took it; letting go removes you', () => {
    const sam1 = by(SAM, makeClaims(ref, null, chips, true, NOW - 5000))
    const me1 = by(ME, makeClaims(ref, null, chips, true, NOW - 4000))
    const l = lists([header, more, sam1, me1])[0]
    expect(l.items.find((i) => i.key === chips).claimedBy).toEqual([SAM, ME])
    expect(l.items.find((i) => i.key === salad).claimedBy).toEqual([])
    const me2 = by(ME, makeClaims(ref, me1.body.on, chips, false, NOW - 3000))
    expect(lists([header, more, sam1, me1, me2])[0].items[1].claimedBy).toEqual([SAM])
  })

  it('in groups, only members’ claims count; malformed ones are ignored', () => {
    const stranger = by('Z'.repeat(22), makeClaims(ref, null, salad, true, NOW - 5000))
    const l = lists([header, more, stranger], { members: [ME, SAM] })[0]
    expect(l.items[0].claimedBy).toEqual([])
    expect(validBody('claims', { list: ref, on: { nope: 1 } })).toBe(false)
  })
})

describe('special days', async () => {
  const { isSpecialDay, memoriesId, validBody, makeList } = await import('../src/kinds.js')
  it('are yearly, all-day plans; their Memories note id never clashes with the plan’s', () => {
    expect(isSpecialDay({ allDay: true, every: 'year' })).toBe(true)
    expect(isSpecialDay({ allDay: true, every: 'month' })).toBe(false)
    expect(isSpecialDay({ every: 'year' })).toBe(false)
    const eid = 'abcDEF123_-x'
    expect(memoriesId(eid)).not.toBe(eid)
    expect(validBody('list', makeList('Memories: x', NOW, memoriesId(eid)).body)).toBe(true)
  })
})

describe('Find a day (open availability)', async () => {
  const { findDays, makeFindDay, makeAvailability, validBody } = await import('../src/kinds.js')
  const D = 24 * 60 * 60 * 1000
  const opts = [NOW + 3 * D, NOW + D, NOW + 2 * D]
  const fd = by(ME, makeFindDay({ title: 'Cabin weekend', opts, allDay: true, tz: 'UTC' }, NOW))
  const ref = `${ME}:${fd.body.fid}`

  it('lists options in date order with who can make each, best first by yes then maybe', () => {
    const sam = by(SAM, makeAvailability(ref, null, NOW + D, 'maybe', NOW + 1))
    const sam2 = by(SAM, makeAvailability(ref, sam.body.on, NOW + 2 * D, 'yes', NOW + 2))
    const me = by(ME, makeAvailability(ref, null, NOW + 2 * D, 'yes', NOW + 3))
    const [f] = findDays([fd, sam, sam2, me], { me: ME })
    expect(f.opts.map((o) => o.at)).toEqual([NOW + D, NOW + 2 * D, NOW + 3 * D])
    expect(f.opts[1]).toMatchObject({ yes: [SAM, ME], maybe: [], mine: 'yes' })
    expect(f.opts[0].maybe).toEqual([SAM])
    expect(f.best).toBe(NOW + 2 * D)
    expect(f.answered).toBe(2)
  })

  it('no answers yet: no best; the organiser can record the day chosen', () => {
    expect(findDays([fd], { me: ME })[0].best).toBeNull()
    const done = by(
      ME,
      makeFindDay(
        { title: 'Cabin weekend', opts, allDay: true, tz: 'UTC', closed: true, chosen: NOW + D },
        NOW + 9,
        fd.body.fid,
      ),
    )
    expect(findDays([fd, done], { me: ME })[0]).toMatchObject({ closed: true, chosen: NOW + D })
  })

  it('needs a name and two options; rejects malformed answers', () => {
    expect(() => makeFindDay({ title: '', opts, allDay: true, tz: 'UTC' }, NOW)).toThrow()
    expect(() => makeFindDay({ title: 'x', opts: [NOW], allDay: true, tz: 'UTC' }, NOW)).toThrow()
    expect(validBody('favail', { find: ref, on: { [NOW]: 'sure' } })).toBe(false)
  })
})

describe('chip in', async () => {
  const { chipIns, makeChipIn, makePledge, validBody } = await import('../src/kinds.js')
  const c = by(ME, makeChipIn({ title: 'Gift for Linda', goal: 20000, cur: 'CAD' }, NOW))
  const ref = `${ME}:${c.body.cid}`

  it('adds up pledges and what has been sent; newest pledge per person counts', () => {
    const sam1 = by(SAM, makePledge(ref, 5000, false, NOW + 1))
    const sam2 = by(SAM, makePledge(ref, 6000, true, NOW + 2))
    const me = by(ME, makePledge(ref, 4000, false, NOW + 3))
    const [x] = chipIns([c, sam1, sam2, me], { me: ME })
    expect(x).toMatchObject({ goal: 20000, cur: 'CAD', total: 10000, paid: 6000 })
    expect(x.pledges.map((p) => p.userId)).toEqual([SAM, ME])
    expect(x.mine).toMatchObject({ amount: 4000, paid: false })
  })

  it('a zero pledge is taking it back; amounts must be sane', () => {
    const back = by(SAM, makePledge(ref, 0, false, NOW + 5))
    expect(chipIns([c, back], { me: ME })[0].pledges).toEqual([])
    expect(validBody('pledge', { chip: ref, amount: -5, paid: false })).toBe(false)
    expect(() => makeChipIn({ title: 'x', goal: 0 }, NOW)).toThrow()
    expect(validBody('chip', { cid: c.body.cid, title: 'x', goal: 100, cur: 'dollars' })).toBe(
      false,
    )
  })
})

describe('draw records', async () => {
  const { draws, makeDraw, makeDrawCommit, makeDrawReveal, validBody } =
    await import('../src/kinds.js')
  const C = 'c'.repeat(43)
  const d = by(ME, makeDraw({ title: 'Who makes supper?', opts: ['Ana', 'Ben', 'Cal'] }, NOW))
  const ref = `${ME}:${d.body.did}`

  it('collects fingerprints and reveals per person (members only)', () => {
    const list = draws(
      [
        d,
        by(SAM, makeDrawCommit(ref, C, NOW + 1)),
        by('Z'.repeat(22), makeDrawCommit(ref, C, NOW + 1)),
        by(SAM, makeDrawReveal(ref, 'r'.repeat(43), NOW + 2)),
      ],
      { members: [ME, SAM] },
    )
    expect(list[0]).toMatchObject({ kind: 'winner', phase: 'open', pick: 1 })
    expect([...list[0].commits.keys()]).toEqual([SAM])
    expect(list[0].reveals.get(SAM)).toBe('r'.repeat(43))
  })

  it('who is taking part is frozen exactly when drawing starts; pick < options', () => {
    expect(validBody('draw', { ...d.body, phase: 'reveal' })).toBe(false) // needs who
    expect(validBody('draw', { ...d.body, phase: 'reveal', who: [SAM] })).toBe(true)
    expect(validBody('draw', { ...d.body, who: [SAM] })).toBe(false) // open: no who yet
    expect(validBody('draw', { ...d.body, pick: 3 })).toBe(false)
    expect(validBody('draw', { ...d.body, phase: 'reveal', who: [SAM], skip: [SAM] })).toBe(false)
  })
})

describe('pins', async () => {
  const { pins, makePin, validBody } = await import('../src/kinds.js')
  const ref = (n) => `${ME}:${String(n).repeat(12)}`
  it('anyone pins or unpins; the newest wins; 3 show, newest first; members only', () => {
    const posts = [
      by(ME, makePin(ref(1), 'post', true, NOW + 1)),
      by(SAM, makePin(ref(2), 'note', true, NOW + 2)),
      by(ME, makePin(ref(3), 'post', true, NOW + 3)),
      by(SAM, makePin(ref(4), 'post', true, NOW + 4)),
      by(SAM, makePin(ref(3), 'post', false, NOW + 5)), // unpinned by someone else
      by('Z'.repeat(22), makePin(ref(5), 'post', true, NOW + 6)), // not a member
    ]
    const shown = pins(posts, { members: [ME, SAM] })
    expect(shown.map((p) => p.on)).toEqual([ref(4), ref(2), ref(1)])
    expect(shown[1]).toMatchObject({ what: 'note', by: SAM })
    expect(validBody('pin', { on: ref(1), what: 'plan', pinned: true })).toBe(false)
  })
})
