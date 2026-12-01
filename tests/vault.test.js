import { describe, expect, it } from 'vitest'
import {
  blind,
  newKey,
  newTagKey,
  openRecord,
  openTagged,
  recordKey,
  sealPost,
  sealTagged,
} from '../src/vault.js'

const CH = 'direct:' + 'b'.repeat(22)
const post = {
  userId: 'A'.repeat(22),
  id: 'post00000001',
  kind: 'text',
  ts: 1_800_000_000_000,
  body: 'meet at 7 🔥',
}

describe('vault encryption', () => {
  it('round-trips a post', async () => {
    const key = await newKey()
    const record = await sealPost(key, CH, post)
    expect(await openRecord(key, record)).toEqual(post)
  })

  it('stores no readable text: only channel, time and lookup key are in the clear', async () => {
    const key = await newKey()
    const record = await sealPost(key, CH, post)
    expect(Object.keys(record).sort()).toEqual(['channelId', 'ct', 'iv', 'k', 'ts'])
    expect(new TextDecoder().decode(record.ct)).not.toContain('meet')
    expect(record.k).toBe(recordKey(CH, post))
  })

  it('uses a fresh IV every time', async () => {
    const key = await newKey()
    const a = await sealPost(key, CH, post)
    const b = await sealPost(key, CH, post)
    expect(a.iv).not.toEqual(b.iv)
    expect(a.ct).not.toEqual(b.ct)
  })

  it('the key can never be exported', async () => {
    const key = await newKey()
    expect(key.extractable).toBe(false)
    await expect(crypto.subtle.exportKey('raw', key)).rejects.toThrow()
  })

  it('rejects tampered ciphertext', async () => {
    const key = await newKey()
    const record = await sealPost(key, CH, post)
    record.ct[0] ^= 1
    await expect(openRecord(key, record)).rejects.toThrow()
  })

  it('rejects a record moved to another conversation', async () => {
    const key = await newKey()
    const record = await sealPost(key, CH, post)
    const moved = {
      ...record,
      channelId: 'direct:' + 'c'.repeat(22),
      k: `direct:${'c'.repeat(22)}|${post.userId}:${post.id}`,
    }
    await expect(openRecord(key, moved)).rejects.toThrow()
  })

  it('rejects a record whose clear-text time was changed (retention bypass)', async () => {
    const key = await newKey()
    const record = await sealPost(key, CH, post)
    await expect(openRecord(key, { ...record, ts: record.ts + 1 })).rejects.toThrow()
  })

  it("can't be opened with another device's key", async () => {
    const record = await sealPost(await newKey(), CH, post)
    await expect(openRecord(await newKey(), record)).rejects.toThrow()
  })
})

describe('tagged records: the conversation is inside the encryption', () => {
  const keys = async () => [await newKey(), await newTagKey()]

  it('round-trips, and nothing in the clear names the friend or the author', async () => {
    const [key, tagKey] = await keys()
    const record = await sealTagged(key, tagKey, CH, post)
    expect(await openTagged(key, tagKey, record)).toEqual({ channelId: CH, post })
    expect(Object.keys(record).sort()).toEqual(['channelId', 'ct', 'iv', 'k', 'ts', 'v'])
    const clear = JSON.stringify({ k: record.k, channelId: record.channelId })
    expect(clear).not.toContain('b'.repeat(10)) // the friend's id
    expect(clear).not.toContain(post.userId.slice(0, 10))
    expect(clear).not.toContain('direct')
    expect(record.channelId).toBe(await blind(tagKey, CH)) // stable, so one chat can be found
  })

  it('the tag key can never be exported, and another device tags differently', async () => {
    const [, tagKey] = await keys()
    expect(tagKey.extractable).toBe(false)
    await expect(crypto.subtle.exportKey('raw', tagKey)).rejects.toThrow()
    expect(await blind(tagKey, CH)).not.toBe(await blind(await newTagKey(), CH))
  })

  it('rejects a record moved to another conversation, re-timed, or tampered', async () => {
    const [key, tagKey] = await keys()
    const record = await sealTagged(key, tagKey, CH, post)
    const other = await blind(tagKey, 'direct:' + 'c'.repeat(22))
    await expect(openTagged(key, tagKey, { ...record, channelId: other })).rejects.toThrow()
    await expect(openTagged(key, tagKey, { ...record, ts: record.ts - 1 })).rejects.toThrow()
    const ct = record.ct.slice()
    ct[0] ^= 1
    await expect(openTagged(key, tagKey, { ...record, ct })).rejects.toThrow()
  })

  it('one tag per post, so unsending one finds exactly it', async () => {
    const [key, tagKey] = await keys()
    const a = await sealTagged(key, tagKey, CH, post)
    const b = await sealTagged(key, tagKey, CH, { ...post, id: 'post00000002' })
    expect(a.k).not.toBe(b.k)
    expect(a.channelId).toBe(b.channelId)
    expect(a.k).toBe(await blind(tagKey, recordKey(CH, post)))
  })
})
