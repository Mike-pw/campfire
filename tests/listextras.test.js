// Better lists (D7): headings, ⭐ important, due dates (CAMPFIRE_V1.md 5.4 `iflags`).
import { describe, expect, it } from 'vitest'
import {
  HEADING_PREFIX,
  TODO_PREFIX,
  dayKey,
  dueLines,
  lineOf,
  lists,
  makeFlags,
  makeItems,
  makeList,
  makeNoteType,
  singleId,
  validBody,
} from '../src/kinds.js'

const ME = 'M'.repeat(22)
const SAM = 'S'.repeat(22)
const NOW = 1_800_000_000_000
const by = (userId, p) => ({ ...p, userId })

const header = by(ME, makeList('Move Grandma', NOW - 9000))
const ref = `${ME}:${header.body.lid}`
const typed = by(ME, makeNoteType(ref, 'list', NOW - 9000))
let mine = null
const add = (text, t) => (mine = by(ME, makeItems(ref, mine?.body, { add: text }, t)))
const posts = [
  header,
  typed,
  add(`${HEADING_PREFIX}Kitchen`, NOW - 8000),
  add(`${TODO_PREFIX}Pack plates`, NOW - 7900),
  add(`${TODO_PREFIX}Pack pans`, NOW - 7800),
  add(`${HEADING_PREFIX}Garage`, NOW - 7700),
  add(`${TODO_PREFIX}Sort tools`, NOW - 7600),
]
const items = (ps) => lists(ps)[0].items
const keyOf = (ps, body) => items(ps).find((i) => i.body === body).key

describe('headings', () => {
  it('"# " starts a heading; "# " alone is just text', () => {
    expect(lineOf('# Kitchen')).toEqual({ todo: false, heading: true, sub: false, body: 'Kitchen' })
    expect(lineOf('# ')).toEqual({ todo: false, heading: false, sub: false, body: '# ' })
    expect(lineOf('[ ] # not a heading').heading).toBe(false)
  })

  it('done lines sink within their heading, not past the next one', () => {
    const plates = keyOf([mine, header, typed], 'Pack plates')
    const done = by(SAM, makeItems(ref, null, { mark: [plates, 'done'] }, NOW - 5000))
    expect(items([header, typed, mine, done]).map((i) => i.body)).toEqual([
      'Kitchen',
      'Pack pans',
      'Pack plates',
      'Garage',
      'Sort tools',
    ])
  })

  it('a note of to-dos and headings is still a List without a type', () => {
    expect(lists([header, mine])[0].type).toBe('list')
  })
})

describe('⭐ and due dates', () => {
  it('anyone sets them; the newest per line wins; {} clears', () => {
    const pans = keyOf(posts, 'Pack pans')
    const f1 = by(SAM, makeFlags(ref, null, pans, { star: true, due: '2027-01-15' }, NOW - 4000))
    expect(items([...posts, f1]).find((i) => i.key === pans)).toMatchObject({
      star: true,
      due: '2027-01-15',
    })
    const f2 = by(ME, makeFlags(ref, null, pans, { due: '2027-01-20' }, NOW - 3000))
    expect(items([...posts, f1, f2]).find((i) => i.key === pans)).toMatchObject({
      star: false,
      due: '2027-01-20',
    })
    const f3 = by(SAM, makeFlags(ref, f1.body, pans, {}, NOW - 2000))
    expect(items([...posts, f1, f2, f3]).find((i) => i.key === pans)).toMatchObject({
      star: false,
      due: null,
    })
    expect(singleId(f1)).toBe(`iflags|${ref}`)
  })

  it('rejects bad flags', () => {
    const k = keyOf(posts, 'Pack pans')
    for (const v of [
      [{ star: false }, 1],
      [{ due: '2027-13-01' }, 1],
      [{ due: '15/01/2027' }, 1],
      [{ colour: 'red' }, 1],
      [{}, 'now'],
      [{}],
    ]) {
      expect(validBody('iflags', { list: ref, on: { [k]: v } }), JSON.stringify(v)).toBe(false)
    }
    expect(validBody('iflags', { list: ref, on: { [k]: [{}, 1] } })).toBe(true)
  })

  it('lines due today or before, not done, show up (most overdue first)', () => {
    const pans = keyOf(posts, 'Pack pans')
    const tools = keyOf(posts, 'Sort tools')
    const plates = keyOf(posts, 'Pack plates')
    let f = by(ME, makeFlags(ref, null, pans, { due: '2027-01-15' }, NOW - 4000))
    f = by(ME, makeFlags(ref, f.body, tools, { due: '2027-01-10' }, NOW - 3900))
    f = by(ME, makeFlags(ref, f.body, plates, { due: '2027-02-01' }, NOW - 3800))
    const all = lists([...posts, f])
    expect(dueLines(all, '2027-01-15').map((x) => x.item.body)).toEqual(['Sort tools', 'Pack pans'])
    const done = by(SAM, makeItems(ref, null, { mark: [tools, 'done'] }, NOW - 3000))
    expect(dueLines(lists([...posts, f, done]), '2027-01-15').map((x) => x.item.body)).toEqual([
      'Pack pans',
    ])
  })

  it('dayKey is the phone’s own calendar day', () => {
    expect(dayKey(new Date(2027, 0, 5, 23, 59).getTime())).toBe('2027-01-05')
  })
})
