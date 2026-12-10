// Libraries (2026-12-08): notes a group keeps alive, even after the people who added lines leave.
import { describe, expect, it } from 'vitest'
import {
  KEEP_FRESH_MS,
  MAX_KEEP_LINES,
  keepPlan,
  lists,
  makeItems,
  makeKeep,
  makeKeepStop,
  makeList,
  singleId,
  validBody,
} from '../src/kinds.js'

const MAYA = 'M'.repeat(22)
const SAM = 'S'.repeat(22)
const JO = 'J'.repeat(22)
const DAY = 24 * 60 * 60 * 1000
const NOW = 1_800_000_000_000
const by = (userId, p) => ({ ...p, userId })

const header = by(MAYA, makeList('Shop hacks: welding', NOW - 20 * DAY, undefined, false, true))
const ref = `${MAYA}:${header.body.lid}`
const mayaLine = by(
  MAYA,
  makeItems(ref, null, { add: 'https://example.com/a tack jig' }, NOW - 19 * DAY),
)
const samLine = by(
  SAM,
  makeItems(ref, null, { add: 'https://example.com/b spool trick' }, NOW - 18 * DAY),
)
const all = [header, mayaLine, samLine]

const lib = (posts, members) => lists(posts, { members }).find((l) => l.key === ref)
const texts = (l) => l.items.map((i) => i.text)

describe('a library note', () => {
  it('is marked kept, and renames keep it', () => {
    expect(header.body.kept).toBe(true)
    expect(validBody('list', header.body)).toBe(true)
    expect(validBody('list', { ...header.body, kept: false })).toBe(false)
    const l = lib(all, [MAYA, SAM])
    expect(l.kept).toBe(true)
    expect(l.keepers).toEqual([])
    expect(texts(l)).toHaveLength(2)
    expect(l.fresh[SAM]).toBe(samLine.ts)
  })

  it('a plain note stays plain', () => {
    const plain = by(MAYA, makeList('Groceries', NOW))
    const l = lists([plain]).find((x) => x.title === 'Groceries')
    expect(l.kept).toBeUndefined()
  })
})

describe('keeping', () => {
  it("Sam leaves: his line lives on through Jo's keep post", () => {
    // Jo keeps it: Maya's own line is fresh enough? No: 19 days old, so Jo carries both.
    const plan = keepPlan(lib(all, [MAYA, SAM, JO]), null, JO, NOW)
    expect(plan.body.lines.map((x) => x[2]).sort()).toEqual(texts(lib(all, [MAYA, SAM])).sort())
    const keep = by(JO, makeKeep(plan.body, NOW))
    expect(singleId(keep)).toBeTruthy()
    // Sam is no longer a member: his own post no longer counts, but Jo's copy does.
    const l = lib([...all, keep], [MAYA, JO])
    expect(texts(l)).toContain('https://example.com/b spool trick')
    expect(l.items.find((i) => i.by === SAM).keptCopy).toBe(true)
    expect(l.keepers).toEqual([JO])
  })

  it('people who are around carry their own lines; keepers carry the rest', () => {
    const freshSam = by(SAM, makeItems(ref, samLine.body, {}, NOW - DAY))
    const plan = keepPlan(lib([header, mayaLine, freshSam], [MAYA, SAM, JO]), null, JO, NOW)
    expect(plan.body.lines.map((x) => x[0])).toEqual([MAYA]) // Maya's copy is 19 days old
    expect(plan.snap.lines).toHaveLength(2) // the phone still keeps everything
  })

  it("the maker leaves: the library stays, under its keepers' title", () => {
    const keep = by(JO, makeKeep(keepPlan(lib(all, [MAYA, SAM, JO]), null, JO, NOW).body, NOW))
    const l = lib([...all, keep], [SAM, JO])
    expect(l.title).toBe('Shop hacks: welding')
    expect(l.kept).toBe(true)
    expect(texts(l)).toHaveLength(2)
  })

  it('an own copy beats a kept copy (edits show)', () => {
    const keep = by(JO, makeKeep(keepPlan(lib(all, [MAYA, SAM, JO]), null, JO, NOW).body, NOW))
    const iid = samLine.body.add[0][0]
    const edited = by(SAM, makeItems(ref, samLine.body, { edit: [iid, 'spool trick v2'] }, NOW))
    const l = lib([header, mayaLine, edited, keep], [MAYA, SAM, JO])
    expect(texts(l)).toContain('spool trick v2')
    expect(texts(l)).not.toContain('https://example.com/b spool trick')
  })

  it('a removed line stays removed, even after the person who removed it leaves', () => {
    const key = `${SAM}.${samLine.body.add[0][0]}`
    const removal = by(MAYA, makeItems(ref, mayaLine.body, { mark: [key, 'gone'] }, NOW - DAY))
    const before = by(
      JO,
      makeKeep(keepPlan(lib(all, [MAYA, SAM, JO]), null, JO, NOW - 2 * DAY).body, NOW - 2 * DAY),
    )
    // Jo's phone sees the removal and remembers it.
    const seen = lib([header, removal, samLine, before], [MAYA, SAM, JO])
    expect(texts(seen)).not.toContain('https://example.com/b spool trick')
    const plan = keepPlan(seen, null, JO, NOW)
    expect(plan.body.gone).toContain(key)
    expect(plan.body.lines.map((x) => `${x[0]}.${x[1]}`)).not.toContain(key)
    // Maya was around, so Jo wasn't carrying her line yet. Maya and Sam leave: Jo's next pass
    // carries Maya's line from what the phone kept, and the removed line doesn't come back.
    const left = lib([header, by(JO, makeKeep(plan.body, NOW))], [JO])
    const next = keepPlan(left, plan.snap, JO, NOW + DAY)
    const after = lib([header, by(JO, makeKeep(next.body, NOW + DAY))], [JO])
    expect(texts(after)).toEqual(['https://example.com/a tack jig'])
  })

  it('a snapshot brings back what the phone pruned', () => {
    const first = keepPlan(lib(all, [MAYA, SAM, JO]), null, JO, NOW - DAY)
    // Retention dropped every post; only Jo's own (new) keep post is left.
    const empty = lib([by(JO, makeKeep(first.body, NOW - DAY))], [JO])
    const again = keepPlan({ ...empty, items: [] }, first.snap, JO, NOW)
    expect(again.body.lines).toHaveLength(2)
  })

  it('over the limit, keepers carry different shares', () => {
    const many = { lines: [], gone: [] }
    for (let i = 0; i < 150; i++)
      many.lines.push([SAM, `line${String(i).padStart(8, '0')}`, `hack ${i}`, NOW - 10 * DAY + i])
    const l = { key: ref, title: 'Big', items: [], fresh: {}, gone: [] }
    const a = keepPlan(l, many, JO, NOW).body.lines.map((x) => x[1])
    const b = keepPlan(l, many, MAYA, NOW).body.lines.map((x) => x[1])
    expect(a).toHaveLength(MAX_KEEP_LINES)
    expect(new Set([...a, ...b]).size).toBeGreaterThan(MAX_KEEP_LINES)
    expect(validBody('keep', keepPlan(l, many, JO, NOW).body)).toBe(true)
  })

  it('stopping removes a keeper; the last one stopping lets it fade', () => {
    const keep = by(JO, makeKeep(keepPlan(lib(all, [MAYA, SAM, JO]), null, JO, NOW).body, NOW))
    const stop = by(JO, makeKeepStop(ref, 'Shop hacks: welding', NOW + 1))
    expect(validBody('keep', stop.body)).toBe(true)
    expect(lib([...all, keep, stop], [MAYA, SAM, JO]).keepers).toEqual([])
    expect(lib([keep, stop], [JO])).toBeUndefined() // nobody left who has it
  })

  it('keep posts are checked', () => {
    const ok = { list: ref, title: 'x', lines: [[SAM, 'abcdefghijkl', 'hi', 1]] }
    expect(validBody('keep', ok)).toBe(true)
    expect(validBody('keep', { ...ok, lines: [[SAM, 'abc', 'hi', 1]] })).toBe(false)
    expect(validBody('keep', { ...ok, stop: true })).toBe(false) // stop carries nothing
    expect(validBody('keep', { ...ok, gone: ['nope'] })).toBe(false)
    expect(validBody('keep', { ...ok, extra: 1 })).toBe(false)
    expect(KEEP_FRESH_MS).toBe(7 * DAY)
  })
})

describe('every shared note is kept alive (2026-12-10)', () => {
  const h = by(MAYA, makeList('Camp', NOW - 20 * DAY, 'campnote0001', false, false, { stay: true }))
  const cref = `${MAYA}:campnote0001`
  const sam = by(SAM, makeItems(cref, null, { add: 'Stove' }, NOW - 18 * DAY))

  it('a kept note is not a library, but carries keepers like one', () => {
    const l = lists([h, sam]).find((x) => x.key === cref)
    expect(l.kept).toBeUndefined()
    expect(l.stay).toBe(true)
    expect(l.keepers).toEqual([])
  })

  it('Sam leaves: Jo carries his line, and it stays an ordinary note', () => {
    const { body } = keepPlan(
      lists([h, sam]).find((x) => x.key === cref),
      null,
      JO,
      NOW,
    )
    expect(body.note).toBe(true)
    const keep = by(JO, makeKeep(body, NOW))
    // Sam's own post and Maya's header are gone; Jo's keep post is all that's left.
    const l = lists([keep]).find((x) => x.key === cref)
    expect(l.items.map((i) => i.text)).toEqual(['Stove'])
    expect([l.kept, l.stay]).toEqual([undefined, true])
  })
})
