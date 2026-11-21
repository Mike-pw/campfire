import { describe, expect, it } from 'vitest'
import { newKey, openRecord, recordKey, sealPost } from '../src/vault.js'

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
