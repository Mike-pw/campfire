// V1 compatibility contract (CAMPFIRE_V1.md section 5). tests/fixtures/v1.json holds frozen,
// real V1 messages. If any of these tests fails, a change has broken old phones: fix the
// change, never the fixture.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cleanSlot, validate } from '../src/feed.js'
import { cleanGroupSlot, validateGroupSlot, validCarriedPost } from '../src/forum.js'
import { postBytes, verify, votesBytes } from '../src/signing.js'

const V1 = JSON.parse(readFileSync(new URL('./fixtures/v1.json', import.meta.url), 'utf8'))
const { now, groupId, author, pub, direct, group } = V1

describe('V1 fixtures stay readable forever (rule C3)', () => {
  it('1:1 slot: every post is kept', () => {
    expect(validate(direct)).toBe(true)
    expect(cleanSlot(direct, now)).toBe(direct)
  })

  it('group slot: every post is kept', () => {
    expect(validateGroupSlot(group, now)).toBe(true)
    expect(cleanGroupSlot(group, now)).toBe(group)
  })

  it('every signed post still verifies (signature bytes are frozen)', async () => {
    for (const post of group.posts) {
      expect(await verify(pub, postBytes(groupId, author, post), post.sig), post.kind).toBe(true)
    }
  })

  it('votes signature still verifies', async () => {
    expect(await verify(pub, votesBytes(groupId, author, group.vt, group.votes), group.vsig)).toBe(
      true,
    )
  })

  it('a kind from a later version is accepted, verified and carried (rule C2)', async () => {
    const future = group.posts.find((p) => p.kind === 'future')
    expect(validCarriedPost(future, now)).toBe(true)
    expect(await verify(pub, postBytes(groupId, author, future), future.sig)).toBe(true)
  })

  it('covers every V1 kind', () => {
    const kinds = new Set([...direct.posts, ...group.posts].map((p) => p.kind))
    for (const k of [
      'text',
      'invite',
      'got',
      'topic',
      'comment',
      'seal',
      'dissolve',
      'vaultdef',
      'vaultnote',
    ]) {
      expect(kinds.has(k), k).toBe(true)
    }
  })
})
