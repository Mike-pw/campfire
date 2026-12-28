// Sub-items and #tags in notes (2026-12-10): plain-text conventions, one level deep.
import { describe, expect, it } from 'vitest'
import {
  arrange,
  lineOf,
  lists,
  makeItems,
  makeList,
  makeNoteOrder,
  makeNoteType,
  settleOrder,
  tagsOf,
} from '../src/kinds.js'

const ME = 'M'.repeat(22)
const NOW = 1_800_000_000_000
const by = (userId, p) => ({ ...p, userId })

describe('lineOf', () => {
  it('reads sub-items after the to-do mark', () => {
    expect(lineOf('[ ] - Buy rods')).toEqual({
      todo: true,
      heading: false,
      sub: true,
      body: 'Buy rods',
    })
    expect(lineOf('- Buy rods')).toEqual({
      todo: false,
      heading: false,
      sub: true,
      body: 'Buy rods',
    })
    expect(lineOf('-5 degrees').sub).toBe(false)
    expect(lineOf('- ').sub).toBe(false)
    expect(lineOf('# Kitchen')).toMatchObject({ heading: true, sub: false, body: 'Kitchen' })
  })
})

const L = (key, text, state = 'open') => ({ key, text, state, ...lineOf(text) })

describe('arrange', () => {
  it('a "- " line belongs to the line above it', () => {
    const out = arrange(
      [L('a', 'Garage'), L('b', '- Tools'), L('c', '- Bikes'), L('d', 'Car')],
      'text',
    )
    expect(out.map((i) => [i.key, i.parent])).toEqual([
      ['a', null],
      ['b', 'a'],
      ['c', 'a'],
      ['d', null],
    ])
    expect(out[0].subs).toEqual({ done: 0, total: 2 })
  })

  it('a plain dashed list with nothing above stays plain, dash and all', () => {
    const out = arrange([L('a', '- eggs'), L('b', '- milk')], 'text')
    expect(out.every((i) => i.parent === null)).toBe(true)
    expect(out.map((i) => i.body)).toEqual(['- eggs', '- milk'])
  })

  it('headings start a new section: no parent across them', () => {
    const out = arrange([L('a', 'Pack'), L('h', '# Kitchen'), L('b', '- plates')], 'text')
    expect(out.find((i) => i.key === 'b').parent).toBeNull()
  })

  it('in a List, done parents sink with their sub-items; done sub-items sink inside', () => {
    const out = arrange(
      [
        L('a', '[ ] Welder', 'done'),
        L('a1', '[ ] - Rods'),
        L('b', '[ ] Grinder'),
        L('b1', '[ ] - Discs', 'done'),
        L('b2', '[ ] - Guard'),
      ],
      'list',
    )
    expect(out.map((i) => i.key)).toEqual(['b', 'b2', 'b1', 'a', 'a1'])
    expect(out[0].subs).toEqual({ done: 1, total: 2 })
  })
})

describe('settleOrder', () => {
  const shown = arrange(
    [L('a', 'A'), L('a1', '- a1'), L('a2', '- a2'), L('b', 'B'), L('c', 'C')],
    'text',
  )

  it('a parent takes its sub-items along', () => {
    expect(settleOrder(shown, ['a', 'b', 'c', 'a1', 'a2'].filter(Boolean), 'a')).toEqual([
      'a',
      'a1',
      'a2',
      'b',
      'c',
    ])
    expect(settleOrder(shown, ['b', 'c', 'a', 'a1', 'a2'], 'a')).toEqual([
      'b',
      'c',
      'a',
      'a1',
      'a2',
    ])
  })

  it("a parent dropped inside another's sub-items lands after them", () => {
    expect(settleOrder(shown, ['a', 'a1', 'c', 'a2', 'b'], 'c')).toEqual([
      'a',
      'a1',
      'a2',
      'c',
      'b',
    ])
  })

  it('a sub-item goes where it is dropped', () => {
    expect(settleOrder(shown, ['a', 'a2', 'a1', 'b', 'c'], 'a2')).toEqual([
      'a',
      'a2',
      'a1',
      'b',
      'c',
    ])
  })
})

describe('in a real note', () => {
  it('lists() shows parents, sub-items and progress', () => {
    const header = by(ME, makeList('Shop', NOW))
    const ref = `${ME}:${header.body.lid}`
    let mine = null
    const add = (t, at) => (mine = by(ME, makeItems(ref, mine?.body, { add: t }, at)))
    const posts = [header, by(ME, makeNoteType(ref, 'list', NOW))]
    posts.push(add('[ ] Welder', NOW + 1), add('[ ] Grinder', NOW + 2), add('[ ] - Discs', NOW + 3))
    // The sub-item was added last, then placed under Welder.
    const [w, g, d] = mine.body.add.map(([iid]) => `${ME}.${iid}`)
    posts.push(by(ME, makeNoteOrder(ref, [w, d, g], NOW + 4)))
    const l = lists(posts)[0]
    expect(l.items.map((i) => [i.body, i.parent !== null])).toEqual([
      ['Welder', false],
      ['Discs', true],
      ['Grinder', false],
    ])
    expect(l.items[0].subs).toEqual({ done: 0, total: 1 })
  })
})

describe('tags', () => {
  it('finds #tags, not headings or the middle of words', () => {
    expect(tagsOf('Tack jig #jig #MIG-welding.')).toEqual(['jig', 'mig-welding'])
    expect(tagsOf('# Kitchen')).toEqual([])
    expect(tagsOf('issue#5 and C#')).toEqual([])
    expect(tagsOf('#señor #über')).toEqual(['señor', 'über'])
  })
})
