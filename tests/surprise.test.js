import { describe, expect, it } from 'vitest'
import { newBallotKey, openSealed, sealFor } from '../src/ballot.js'
import {
  makeSealed,
  makeSurpriseKeys,
  makeSurpriseReveal,
  surpriseSpaces,
  validBody,
} from '../src/kinds.js'
import {
  MAX_SURPRISE_MEMBERS,
  newSurpriseKey,
  openInner,
  replaceTag,
  sealInner,
} from '../src/surprise.js'

const id = (n) => `u${String(n).padStart(3, '0')}`.padEnd(22, 'x')
const LINDA = id(999)
const NOW = 1_800_000_000_000
const by = (userId, post) => ({ userId, ...post })

describe('surprise spaces', () => {
  it('a key sealed for 30 members fits in one post, and each member can open theirs', async () => {
    const members = Array.from({ length: MAX_SURPRISE_MEMBERS }, (_, i) => [id(i), newBallotKey()])
    const space = newSurpriseKey()
    const keys = {}
    for (const [userId, k] of members) keys[userId] = await sealFor(k.pub, { key: space.key })
    const post = makeSurpriseKeys({ for: LINDA, kid: space.kid, until: NOW + 1, keys }, NOW)
    expect(validBody('skeys', post.body)).toBe(true)
    expect(new TextEncoder().encode(JSON.stringify(post.body)).length).toBeLessThan(8192)
    const [userId, k] = members[7]
    expect((await openSealed(k.secret, keys[userId])).key).toBe(space.key)
  })

  it('posts inside open only with the key, and only for that person and space', async () => {
    const space = newSurpriseKey()
    const inner = { id: 'aaaaaaaaaaaa', kind: 'text', ts: NOW, body: 'Cake from the bakery?' }
    const sealed = await sealInner(space, LINDA, inner)
    expect(JSON.stringify(sealed)).not.toContain('Cake')
    expect(await openInner(space, LINDA, sealed)).toEqual(inner)
    expect(await openInner(newSurpriseKey(), LINDA, sealed)).toBeNull()
    expect(await openInner(space, id(1), sealed)).toBeNull()
    const outer = makeSealed(LINDA, space.kid, sealed, null, NOW)
    expect(validBody('sealed', outer.body)).toBe(true)
  })

  it('one-per-person posts inside replace each other by a tag only key holders know', async () => {
    const space = newSurpriseKey()
    const a = await replaceTag(space, 'claims|list-ref')
    expect(a).toBe(await replaceTag(space, 'claims|list-ref'))
    expect(a).not.toBe(await replaceTag(newSurpriseKey(), 'claims|list-ref'))
  })

  it('lists spaces; nobody can make one for themselves; the reveal shows up', async () => {
    const space = newSurpriseKey()
    const keys = { [id(1)]: await sealFor(newBallotKey().pub, { key: space.key }) }
    const mine = by(id(1), makeSurpriseKeys({ for: LINDA, kid: space.kid, until: NOW, keys }, NOW))
    const selfish = by(
      LINDA,
      makeSurpriseKeys({ for: LINDA, kid: 'bbbbbbbbbbbb', until: NOW, keys }, NOW),
    )
    const reveal = by(id(1), makeSurpriseReveal(LINDA, space.kid, space.key, NOW + 5))
    const spaces = surpriseSpaces([mine, selfish, reveal])
    expect(spaces).toHaveLength(1)
    expect(spaces[0]).toMatchObject({
      for: LINDA,
      kid: space.kid,
      author: id(1),
      revealed: space.key,
    })
    expect(validBody('skeys', { ...mine.body, keys: { [LINDA]: keys[id(1)] } })).toBe(false)
  })
})
