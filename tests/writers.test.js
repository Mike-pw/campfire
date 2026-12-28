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

describe('changing each other’s lines', () => {
  it('the newest change wins, and says who made it', () => {
    const { posts, ref } = note(null)
    const tent = `${MAYA}.${posts[1].body.add[0][0]}`
    const sam = posts[2]
    posts[2] = by(SAM, makeItems(ref, sam.body, { fix: [tent, 'Big tent'] }, NOW + 10))
    let it = lists(posts)[0].items.find((i) => i.key === tent)
    expect([it.text, it.editedBy, it.fixed]).toEqual(['Big tent', SAM, true])
    // Maya changes it back (as a change too, since someone else changed it): newest wins.
    posts[1] = by(MAYA, makeItems(ref, posts[1].body, { fix: [tent, 'Tent (2 people)'] }, NOW + 20))
    it = lists(posts)[0].items.find((i) => i.key === tent)
    expect([it.text, it.editedBy]).toEqual(['Tent (2 people)', null])
  })

  it('changes from someone who may not write are ignored', () => {
    const { posts, ref } = note('me')
    const tent = `${MAYA}.${posts[1].body.add[0][0]}`
    posts.push(by(JO, makeItems(ref, null, { fix: [tent, 'Hammock'] }, NOW + 10)))
    expect(texts(posts)).toEqual(['Tent'])
  })
})

describe('a note shared to another chat or group', () => {
  it('shows its maker’s copy, read only, and ignores anyone else’s', async () => {
    const { makeNoteShare } = await import('../src/kinds.js')
    const header = by(MAYA, makeList('Packing', NOW, 'packinglist1', false, false, { w: 'me' }))
    const ref = `${MAYA}:packinglist1`
    const share = by(
      MAYA,
      makeNoteShare(
        {
          list: ref,
          type: 'list',
          lines: [
            [`${SAM}.abcdefghijkl`, '[ ] Stove', true],
            [`${MAYA}.mnopqrstuvwx`, '[ ] Tent', false],
          ],
        },
        NOW + 1,
      ),
    )
    const fake = by(JO, makeNoteShare({ list: ref, type: 'text', lines: [] }, NOW + 2))
    const l = lists([header, share, fake])[0]
    expect(l.mirror).toBe(true)
    expect(l.type).toBe('list')
    expect(l.writers).toEqual([])
    expect(l.items.map((i) => [i.body, i.state, i.by])).toEqual([
      ['Tent', 'open', MAYA],
      ['Stove', 'done', SAM],
    ])
  })
})
