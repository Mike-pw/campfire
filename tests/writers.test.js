// Who may write in a note (2026-12-10): everyone here, only its maker, or the people chosen.
import { describe, expect, it } from 'vitest'
import { lists, makeItems, makeList, makeNoteOrder, validBody } from '../src/kinds.js'

const MAYA = 'M'.repeat(22)
const SAM = 'S'.repeat(22)
const JO = 'J'.repeat(22)
const NOW = 1_800_000_000_000
const by = (userId, p) => ({ ...p, userId })

function note(w) {
  const header = by(MAYA, makeList('Packing', NOW, 'packinglist1', false, false, { w }))
  const ref = `${MAYA}:packinglist1`
  const line = (who, text, at) => by(who, makeItems(ref, null, { add: text }, at))
  const posts = [
    header,
    line(MAYA, 'Tent', NOW + 1),
    line(SAM, 'Stove', NOW + 2),
    line(JO, 'Kayak', NOW + 3),
  ]
  return { posts, ref }
}
const texts = (posts) => lists(posts)[0].items.map((i) => i.text)

describe('who may write', () => {
  it('everyone, by default', () => {
    const { posts } = note(null)
    expect(texts(posts)).toEqual(['Tent', 'Stove', 'Kayak'])
    expect(lists(posts)[0].writers).toBeNull()
  })

  it('only me: other people’s lines are ignored', () => {
    const { posts } = note('me')
    expect(texts(posts)).toEqual(['Tent'])
    expect(lists(posts)[0].writers).toEqual([MAYA])
  })

  it('the people chosen (and the maker)', () => {
    const { posts } = note([SAM])
    expect(texts(posts)).toEqual(['Tent', 'Stove'])
  })

  it('ticks and order from someone who may not write are ignored', () => {
    const { posts, ref } = note('me')
    const tent = `${MAYA}.${posts[1].body.add[0][0]}`
    posts.push(by(JO, makeItems(ref, null, { mark: [tent, 'done'] }, NOW + 5)))
    posts.push(by(JO, makeNoteOrder(ref, [tent], NOW + 6)))
    expect(lists(posts)[0].items[0].state).toBe('open')
  })

  it('the rule is checked', () => {
    const ok = (w) => validBody('list', { lid: 'packinglist1', title: 'x', w })
    expect(ok('me')).toBe(true)
    expect(ok([SAM, JO])).toBe(true)
    expect(ok([SAM, SAM])).toBe(false)
    expect(ok('everyone')).toBe(false)
    expect(ok(['nope'])).toBe(false)
  })
})
