// Rides on plans (D8, CAMPFIRE_V1.md 5.4 `rides`).
import { describe, expect, it } from 'vitest'
import { lastDroveFor, makeRides, ridesFor, singleId, upNext, validBody } from '../src/kinds.js'

const A = 'A'.repeat(22)
const B = 'B'.repeat(22)
const C = 'C'.repeat(22)
const D = 'D'.repeat(22)
const PLAN = `${A}:plan00000001`
const AT = 1_800_000_000_000
const plan = (extra = {}) => ({
  key: PLAN,
  start: AT,
  answers: { yes: [], maybe: [], no: [] },
  ...extra,
})
const as = (userId, p) => ({ ...p, userId })

describe('rides: the format', () => {
  it('accepts driving, riding and needing a seat', () => {
    expect(validBody('rides', { plan: PLAN, at: AT, drive: { there: 3 } })).toBe(true)
    expect(validBody('rides', { plan: PLAN, at: AT, seat: { back: B } })).toBe(true)
    expect(validBody('rides', { plan: PLAN, at: AT, need: ['there', 'back'] })).toBe(true)
    expect(validBody('rides', { plan: PLAN, at: AT })).toBe(true) // nothing: I've cleared it
  })

  it('rejects nonsense', () => {
    const bad = [
      { plan: PLAN, at: AT, drive: { there: 0 } },
      { plan: PLAN, at: AT, drive: { there: 9 } },
      { plan: PLAN, at: AT, drive: { sideways: 2 } },
      { plan: PLAN, at: AT, drive: {} },
      { plan: PLAN, at: AT, seat: { there: 'nobody' } },
      { plan: PLAN, at: AT, need: ['there', 'there'] },
      { plan: PLAN, at: AT, need: [] },
      { plan: PLAN, at: AT, drive: { there: 2 }, need: ['there'] }, // both on one way
      { plan: PLAN, at: AT, drive: { there: 2 }, seat: { there: B } },
      { plan: PLAN, at: 'soon' },
      { plan: 'x', at: AT },
      { plan: PLAN, at: AT, extra: 1 },
    ]
    for (const b of bad) expect(validBody('rides', b), JSON.stringify(b)).toBe(false)
  })

  it('one post per person per date', () => {
    const a = makeRides(PLAN, AT, null, { need: 'there' }, 1)
    const b = makeRides(PLAN, AT + 1, null, { need: 'there' }, 1)
    expect(singleId(a)).toBe(`rides|${PLAN}@${AT}`)
    expect(singleId(a)).not.toBe(singleId(b))
  })

  it('doing one thing for a way replaces the last', () => {
    let r = makeRides(PLAN, AT, null, { need: 'there' }, 1)
    r = makeRides(PLAN, AT, r.body, { seat: ['there', B] }, 2)
    expect(r.body).toEqual({ plan: PLAN, at: AT, seat: { there: B } })
    r = makeRides(PLAN, AT, r.body, { drive: ['back', 4] }, 3)
    expect(r.body).toEqual({ plan: PLAN, at: AT, seat: { there: B }, drive: { back: 4 } })
    r = makeRides(PLAN, AT, r.body, { clear: 'there' }, 4)
    expect(r.body).toEqual({ plan: PLAN, at: AT, drive: { back: 4 } })
  })
})

describe('rides: who goes with whom', () => {
  it('fills seats first come, first served; the rest need a seat', () => {
    const posts = [
      as(A, makeRides(PLAN, AT, null, { drive: ['there', 1] }, 1)),
      as(C, makeRides(PLAN, AT, null, { seat: ['there', A] }, 3)),
      as(B, makeRides(PLAN, AT, null, { seat: ['there', A] }, 2)),
      as(D, makeRides(PLAN, AT, null, { need: 'back' }, 4)),
    ]
    const r = ridesFor(posts, plan(), { me: C })
    expect(r.there.cars).toEqual([{ driver: A, seats: 1, riders: [B] }])
    expect(r.there.need).toEqual([C])
    expect(r.back).toEqual({ cars: [], need: [D] })
    expect(r.mine).toEqual({ plan: PLAN, at: AT, seat: { there: A } })
  })

  it('"Can\'t" frees the car: its riders need a seat again', () => {
    const posts = [
      as(A, makeRides(PLAN, AT, null, { drive: ['there', 3] }, 1)),
      as(B, makeRides(PLAN, AT, null, { seat: ['there', A] }, 2)),
    ]
    const r = ridesFor(posts, plan({ answers: { yes: [], maybe: [], no: [A] } }), { me: B })
    expect(r.there).toEqual({ cars: [], need: [B] })
  })

  it('"Can\'t" frees a seat too', () => {
    const posts = [
      as(A, makeRides(PLAN, AT, null, { drive: ['there', 1] }, 1)),
      as(B, makeRides(PLAN, AT, null, { seat: ['there', A] }, 2)),
      as(C, makeRides(PLAN, AT, null, { seat: ['there', A] }, 3)),
    ]
    const r = ridesFor(posts, plan({ answers: { yes: [], maybe: [], no: [B] } }), { me: C })
    expect(r.there.cars[0].riders).toEqual([C])
  })

  it('newest post per person wins; nobody rides in their own car', () => {
    const posts = [
      as(A, makeRides(PLAN, AT, null, { drive: ['there', 2] }, 1)),
      as(B, makeRides(PLAN, AT, null, { seat: ['there', A] }, 2)),
      as(B, makeRides(PLAN, AT, null, { need: 'there' }, 5)),
    ]
    expect(ridesFor(posts, plan(), { me: B }).there).toEqual({
      cars: [{ driver: A, seats: 2, riders: [] }],
      need: [B],
    })
  })

  it('a repeating plan: each date has its own rides', () => {
    const posts = [
      as(A, makeRides(PLAN, AT, null, { drive: ['there', 2] }, 1)),
      as(B, makeRides(PLAN, AT + 7 * 86_400_000, null, { drive: ['there', 2] }, 2)),
    ]
    const r = ridesFor(posts, plan({ every: 'week', start: AT + 7 * 86_400_000 }), { me: A })
    expect(r.there.cars.map((c) => c.driver)).toEqual([B])
    expect(r.mine).toBe(null)
  })

  it('a one-off plan keeps its rides when its date moves', () => {
    const posts = [as(A, makeRides(PLAN, AT, null, { drive: ['back', 2] }, 1))]
    expect(ridesFor(posts, plan({ start: AT + 3600_000 }), { me: A }).back.cars).toHaveLength(1)
  })

  it('only members count; a cancelled plan has no rides', () => {
    const posts = [as(A, makeRides(PLAN, AT, null, { drive: ['there', 2] }, 1))]
    expect(ridesFor(posts, plan(), { me: B, members: [B] }).there.cars).toEqual([])
    expect(ridesFor(posts, plan({ cancelled: true }), { me: A }).there.cars).toEqual([])
  })
})

describe('rides: up next to drive (no tally)', () => {
  it('suggests whoever going has driven least recently; never-driven first', () => {
    const week = 7 * 86_400_000
    const posts = [
      as(A, makeRides(PLAN, AT, null, { drive: ['there', 2] }, 1)),
      as(B, makeRides(PLAN, AT + week, null, { drive: ['there', 2] }, 2)),
    ]
    const last = lastDroveFor(posts, PLAN)
    expect(last).toEqual(
      new Map([
        [A, AT],
        [B, AT + week],
      ]),
    )
    expect(upNext([A, B, C], last)).toBe(C)
    expect(upNext([A, B], last)).toBe(A)
    expect(upNext([A, B], last, [A])).toBe(B) // already driving this time
    expect(upNext([], last)).toBe(null)
  })
})

describe('one plan (D13): a plan remembers the "Find a day" it came from', async () => {
  const { findOfPlan, planOfFind } = await import('../src/kinds.js')
  const find = { author: A, chosen: AT, key: `${A}:find00000001` }
  const open = { author: A, chosen: null, key: `${A}:find00000002` }
  it('matches by organiser and the chosen day', () => {
    expect(findOfPlan([open, find], { author: A, start: AT })).toBe(find)
    expect(findOfPlan([find], { author: B, start: AT })).toBe(null)
    // A repeating plan matches on its first date.
    expect(findOfPlan([find], { author: A, start: AT + 1, seriesStart: AT })).toBe(find)
    const p = { author: A, start: AT, key: PLAN }
    expect(planOfFind([p], find)).toBe(p)
    expect(planOfFind([p], open)).toBe(null)
  })
})
