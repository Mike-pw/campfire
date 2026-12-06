import { beforeEach, describe, expect, it } from 'vitest'
import { randomBase64url } from '../src/crypto.js'
import {
  applyMove,
  undoGroupMove,
  getGroup,
  listGroups,
  parseWelcome,
  removeGroup,
  saveGroup,
  welcomeFor,
} from '../src/groups.js'

const [HOST, ME, OTHER] = ['H', 'M', 'O'].map((c) => c.repeat(22))

beforeEach(() => {
  const mem = new Map()
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  }
})

const group = (over = {}) => ({
  id: 'abcdefghijklmnop',
  name: 'Hikers',
  secret: randomBase64url(32),
  createdBy: HOST,
  members: [HOST, ME],
  names: { [HOST]: 'Hana', [ME]: 'Me' },
  addedAt: 1,
  ...over,
})

describe('group records', () => {
  it('saves, lists, replaces and removes', () => {
    saveGroup(group())
    expect(listGroups()).toHaveLength(1)
    saveGroup(group({ name: 'Hikers 2' }))
    expect(getGroup('abcdefghijklmnop').name).toBe('Hikers 2')
    removeGroup('abcdefghijklmnop')
    expect(listGroups()).toEqual([])
  })

  it('rejects broken records and cleans names', () => {
    expect(() => saveGroup(group({ secret: 'short' }))).toThrow()
    expect(() => saveGroup(group({ members: [ME] }))).toThrow() // creator must be a member
    const saved = saveGroup(group({ names: { [HOST]: 'Ha‮na', [OTHER]: 'not a member' } }))
    expect(saved.names).toEqual({ [HOST]: 'Hana' })
  })
})

describe('welcome', () => {
  it('round-trips what the host sends', () => {
    const g = group()
    const parsed = parseWelcome(welcomeFor(g), { hostUserId: HOST, myUserId: ME }, 5)
    expect(parsed).toMatchObject({ name: 'Hikers', secret: g.secret, createdBy: HOST, addedAt: 5 })
  })

  it('hands over members’ ballot keys for first links, members only and well-formed', () => {
    const g = group()
    const key = randomBase64url(32)
    const w = welcomeFor(g, { [HOST]: key, [OTHER]: key, [ME]: 'short' })
    expect(w.bkeys).toEqual({ [HOST]: key }) // OTHER isn't a member; ME's is malformed
    const parsed = parseWelcome(w, { hostUserId: HOST, myUserId: ME }, 5)
    expect(parsed.bkeys).toEqual({ [HOST]: key })
    expect(parseWelcome({ ...w, bkeys: 'x' }, { hostUserId: HOST, myUserId: ME }).bkeys).toEqual({})
    expect(saveGroup({ ...g, bkeys: { [HOST]: key, [OTHER]: key } }).bkeys).toEqual({ [HOST]: key })
  })

  it("rejects a welcome that doesn't include me or the host, or is malformed", () => {
    const g = welcomeFor(group())
    expect(() => parseWelcome(g, { hostUserId: OTHER, myUserId: ME })).toThrow()
    expect(() => parseWelcome(g, { hostUserId: HOST, myUserId: OTHER })).toThrow()
    expect(() => parseWelcome({ ...g, secret: 'x' }, { hostUserId: HOST, myUserId: ME })).toThrow()
    expect(() => parseWelcome({ ...g, v: 2 }, { hostUserId: HOST, myUserId: ME })).toThrow()
    expect(() => parseWelcome(null, { hostUserId: HOST, myUserId: ME })).toThrow()
  })
})

describe('vouch invites', () => {
  it('include the invitee and parse like a ceremony welcome (inviter = host)', async () => {
    const { inviteFor } = await import('../src/groups.js')
    const FRIEND = 'F'.repeat(22)
    const invite = inviteFor(group(), FRIEND)
    expect(invite.members).toContain(FRIEND)
    const parsed = parseWelcome(invite, { hostUserId: ME, myUserId: FRIEND })
    expect(parsed.members).toEqual([HOST, ME, FRIEND])
  })

  it('stay under the 2 KB post limit even for a full group', async () => {
    const { inviteFor } = await import('../src/groups.js')
    const many = Array.from(
      { length: 19 },
      (_, i) => `${String(i).padStart(2, '0')}${'m'.repeat(20)}`,
    )
    const names = Object.fromEntries(many.map((id) => [id, 'A very long name indeed!!']))
    const big = group({ members: [HOST, ...many.slice(0, 18)], names })
    const invite = inviteFor(big, 'Z'.repeat(22))
    expect(new TextEncoder().encode(JSON.stringify(invite)).length).toBeLessThanOrEqual(2048)
  })
})

describe('group types', () => {
  it('default to open; type travels in welcomes and invites', async () => {
    const { inviteFor } = await import('../src/groups.js')
    expect(saveGroup(group()).type).toBe('open')
    const sealed = saveGroup(group({ type: 'sealed' }))
    expect(parseWelcome(welcomeFor(sealed), { hostUserId: HOST, myUserId: ME }).type).toBe('sealed')
    expect(inviteFor(sealed, OTHER).type).toBe('sealed')
    expect(
      parseWelcome({ ...welcomeFor(sealed), type: 'weird' }, { hostUserId: HOST, myUserId: ME })
        .type,
    ).toBe('open')
  })
})

describe('a member moved to a new phone', () => {
  const NEW = 'N'.repeat(22)
  const C = 'c'.repeat(43)

  it('the new id takes the old one’s place, and the old id is remembered', () => {
    const g = saveGroup(
      group({
        createdBy: HOST,
        members: [HOST, ME, OTHER],
        keys: { [HOST]: 'k'.repeat(87) },
        commits: { [HOST]: 'h'.repeat(43) },
      }),
    )
    const moved = saveGroup(applyMove(g, HOST, NEW, C))
    expect(moved.members.sort()).toEqual([ME, NEW, OTHER].sort())
    expect(moved.createdBy).toBe(NEW)
    expect(moved.names[NEW]).toBe('Hana')
    expect(moved.keys[HOST]).toBeUndefined()
    expect(moved.commits).toEqual({ [NEW]: C })
    expect(moved.moved).toEqual({ [HOST]: NEW })
  })

  it('keeps only sane commitments and moves', () => {
    const g = saveGroup(
      group({
        commits: { [HOST]: 'h'.repeat(43), [OTHER]: 'o'.repeat(43), [ME]: 'bad' },
        moved: { [OTHER]: ME, junk: ME, [HOST]: OTHER },
      }),
    )
    expect(g.commits).toEqual({ [HOST]: 'h'.repeat(43) }) // members only, well-formed only
    expect(g.moved).toEqual({ [OTHER]: ME }) // only onto current members
  })
})

describe('stored groups this version can’t read', () => {
  it('are kept, not dropped, when another group is saved or removed', () => {
    saveGroup(group())
    const stored = JSON.parse(localStorage.getItem('campfire.groups.v1'))
    const odd = { id: 'qqqqqqqqqqqqqqqq', name: 'From a newer version', weird: true }
    localStorage.setItem('campfire.groups.v1', JSON.stringify([...stored, odd]))
    saveGroup(group({ id: 'bcdefghijklmnopq', name: 'Another' }))
    removeGroup('abcdefghijklmnop')
    const after = JSON.parse(localStorage.getItem('campfire.groups.v1'))
    expect(after.some((g) => g.id === 'qqqqqqqqqqqqqqqq')).toBe(true)
    expect(listGroups().map((g) => g.name)).toEqual(['Another'])
  })

  it('unreadable storage is never overwritten', () => {
    localStorage.setItem('campfire.groups.v1', '{not json')
    expect(() => saveGroup(group())).toThrow()
    expect(localStorage.getItem('campfire.groups.v1')).toBe('{not json')
  })
})

describe('"That\u2019s not me" in a group', () => {
  const NEW = 'N'.repeat(22)
  it('puts the old id back, remembers the refusal, and survives saving', () => {
    const g = saveGroup(group({ members: [HOST, ME, OTHER], commits: { [HOST]: 'h'.repeat(43) } }))
    const moved = saveGroup(applyMove(g, HOST, NEW, 'c'.repeat(43), 1234))
    expect(moved.movedAt).toEqual({ [HOST]: 1234 })
    const back = saveGroup(undoGroupMove(moved, HOST))
    expect(back.members.sort()).toEqual([HOST, ME, OTHER].sort())
    expect(back.createdBy).toBe(HOST)
    expect(back.names[HOST]).toBe('Hana')
    expect(back.names[NEW]).toBeUndefined()
    expect(back.moved).toEqual({})
    expect(back.refusedMoves).toEqual([`${HOST}>${NEW}`])
  })

  it('does nothing for someone who never moved', () => {
    const g = saveGroup(group())
    expect(undoGroupMove(g, ME)).toBe(g)
  })
})
