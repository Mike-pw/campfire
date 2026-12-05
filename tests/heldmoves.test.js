// Holding a friend's move to a new phone (docs/CHANGING_KEYS.md): who decides, and when.
import { describe, expect, it } from 'vitest'
import {
  claimsFor,
  cleanHeld,
  dropClaim,
  dueMoves,
  holdMove,
  MOVE_HOLD_MS,
} from '../src/heldmoves.js'

const SAM = 'S'.repeat(22)
const NEW = 'N'.repeat(22)
const FAKE = 'F'.repeat(22)
const NOW = 1_800_000_000_000

describe('holding moves', () => {
  it('a move switches by itself only after the hold', () => {
    const held = holdMove({}, SAM, NEW, NOW)
    expect(dueMoves(held, NOW)).toEqual([])
    expect(dueMoves(held, NOW + MOVE_HOLD_MS - 1)).toEqual([])
    expect(dueMoves(held, NOW + MOVE_HOLD_MS)).toEqual([[SAM, NEW]])
  })

  it('the same claim again does not restart or add anything', () => {
    const once = holdMove({}, SAM, NEW, NOW)
    expect(holdMove(once, SAM, NEW, NOW + 1000)).toBe(once)
  })

  it('two different new phones: nothing switches by itself', () => {
    let held = holdMove({}, SAM, NEW, NOW)
    held = holdMove(held, SAM, FAKE, NOW + 1)
    expect(claimsFor(held, SAM)).toHaveLength(2)
    expect(dueMoves(held, NOW + 10 * MOVE_HOLD_MS)).toEqual([])
    // The old phone disputes one: the other can then go ahead after its own hold.
    held = dropClaim(held, SAM, FAKE)
    expect(dueMoves(held, NOW + MOVE_HOLD_MS)).toEqual([[SAM, NEW]])
    expect(dropClaim(held, SAM, NEW)).toEqual({})
  })

  it('keeps what a group needs with the claim (the new phone’s commitment)', () => {
    const held = holdMove({}, SAM, NEW, NOW, { c: 'abc', to: 'ignored', at: 0 })
    expect(claimsFor(held, SAM)).toEqual([{ c: 'abc', to: NEW, at: NOW }])
  })

  it('a flood of claims is capped', () => {
    let held = {}
    for (let i = 0; i < 10; i++) held = holdMove(held, SAM, String(i).repeat(22), NOW)
    expect(claimsFor(held, SAM)).toHaveLength(3)
  })

  it('keeps only well-formed records', () => {
    const held = cleanHeld({
      [SAM]: [{ to: NEW, at: NOW }, { to: 'x', at: NOW }, null],
      bad: [{ to: NEW, at: NOW }],
      [FAKE]: 'nope',
    })
    expect(held).toEqual({ [SAM]: [{ to: NEW, at: NOW }] })
    expect(cleanHeld(null)).toEqual({})
  })
})
