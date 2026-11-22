// Messages kept on this device (spec v3 D1): IndexedDB, each post encrypted with AES-GCM.
//
// The key is generated here with extractable = false: the browser can use it, but no code
// (ours included) can ever read its bytes, and copying the storage files off the device gives
// only ciphertext. It does NOT protect against someone using your unlocked phone (documented).
//
// Stored in the clear per record: channel id, post time (for retention pruning) and a lookup
// key. Encrypted: who wrote it, the post id, kind and text. Never on a server; never in
// localStorage, sessionStorage, Cache Storage or logs.

import { newPostKey } from './signing.js'

const DB_NAME = 'campfire'
const DB_VERSION = 1
const encoder = new TextEncoder()
const decoder = new TextDecoder()

// ---- Pure crypto (unit-tested in Node) -----------------------------------------------------

export const recordKey = (channelId, post) => `${channelId}|${post.userId}:${post.id}`

export function newKey() {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

// post = { userId, id, kind, ts, body }. The record key is bound in as associated data, so a
// record copied to another slot or conversation fails to decrypt.
export async function sealPost(key, channelId, post) {
  const k = recordKey(channelId, post)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plain = encoder.encode(JSON.stringify(post))
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(k) },
    key,
    plain,
  )
  return { k, channelId, ts: post.ts, iv, ct: new Uint8Array(ct) }
}

export async function openRecord(key, record) {
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: record.iv, additionalData: encoder.encode(record.k) },
    key,
    record.ct,
  )
  const post = JSON.parse(decoder.decode(plain))
  if (recordKey(record.channelId, post) !== record.k || post.ts !== record.ts) {
    throw new Error('Record mismatch')
  }
  return post
}

// ---- IndexedDB -----------------------------------------------------------------------------

const done = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

const finished = (tx) =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })

function openDb() {
  const request = indexedDB.open(DB_NAME, DB_VERSION)
  request.onupgradeneeded = () => {
    const db = request.result
    db.createObjectStore('keys')
    const posts = db.createObjectStore('posts', { keyPath: 'k' })
    posts.createIndex('ts', 'ts')
    posts.createIndex('channelId', 'channelId')
  }
  return done(request)
}

// Returns a vault, or null if this browser can't store (private mode, blocked storage):
// the app then keeps messages in memory only, as before.
export async function openVault() {
  try {
    const db = await openDb()
    let key = await done(db.transaction('keys').objectStore('keys').get('main'))
    if (!key) {
      key = await newKey()
      await done(db.transaction('keys', 'readwrite').objectStore('keys').put(key, 'main'))
    }
    // This device's post-signing key (spec v4 D2): private half non-extractable.
    let postKey = await done(db.transaction('keys').objectStore('keys').get('post'))
    if (!postKey) {
      postKey = await newPostKey()
      await done(db.transaction('keys', 'readwrite').objectStore('keys').put(postKey, 'post'))
    }
    // Ask the browser not to evict our data under storage pressure (silent in Chrome).
    navigator.storage?.persist?.().catch(() => {})
    return { ...makeVault(db, key), ...makeShareStore(db, key), postKey }
  } catch {
    return null
  }
}

function makeVault(db, key) {
  const store = (mode) => {
    const tx = db.transaction('posts', mode)
    return { tx, posts: tx.objectStore('posts') }
  }

  // Cursor-delete inside one transaction (no awaits between requests).
  // `keep(record)`: records to leave alone (e.g. "Just me", which retention never deletes).
  const deleteWhere = (index, range, keep = () => false) => {
    const { tx, posts: os } = store('readwrite')
    os.index(index).openCursor(range).onsuccess = (event) => {
      const cursor = event.target.result
      if (!cursor) return
      if (!keep(cursor.value)) cursor.delete()
      cursor.continue()
    }
    return finished(tx)
  }

  return {
    // Encrypt first (async), then write in one transaction (IDB transactions can't await).
    async save(channelId, posts) {
      if (!posts.length) return
      const records = await Promise.all(posts.map((p) => sealPost(key, channelId, p)))
      const { tx, posts: os } = store('readwrite')
      for (const record of records) os.put(record)
      await finished(tx)
    },

    // channelId -> [post]; skips (and deletes) anything that fails to decrypt.
    async loadAll() {
      const records = await done(store('readonly').posts.getAll())
      const byChannel = new Map()
      const broken = []
      for (const record of records) {
        try {
          const post = await openRecord(key, record)
          if (!byChannel.has(record.channelId)) byChannel.set(record.channelId, [])
          byChannel.get(record.channelId).push(post)
        } catch {
          broken.push(record.k)
        }
      }
      if (broken.length) {
        const { tx, posts: os } = store('readwrite')
        for (const k of broken) os.delete(k)
        await finished(tx)
      }
      return byChannel
    },

    // Retention: delete everything older than `cutoff` (ms timestamp).
    // "Just me" (channel self:…) is personal and stays until you remove it.
    pruneBefore(cutoff) {
      return deleteWhere('ts', IDBKeyRange.upperBound(cutoff, true), (r) =>
        String(r.channelId).startsWith('self:'),
      )
    },

    // One post (unsend): its record key is channel + author + post id.
    async remove(channelId, userId, postId) {
      const { tx, posts: os } = store('readwrite')
      os.delete(recordKey(channelId, { userId, id: postId }))
      await finished(tx)
    },

    forgetChannel(channelId) {
      return deleteWhere('channelId', IDBKeyRange.only(channelId))
    },

    // "Forget all messages": everything except "Just me" (personal plans and notes, not messages).
    async forgetAll() {
      const { tx, posts: os } = store('readwrite')
      os.openCursor().onsuccess = (event) => {
        const cursor = event.target.result
        if (!cursor) return
        if (!String(cursor.value.channelId).startsWith('self:')) cursor.delete()
        cursor.continue()
      }
      await finished(tx)
    },
  }
}

// This device's pieces of group vault keys (one per vault it holds a piece of). Encrypted with
// the device key like messages, kept apart from them: never pruned by retention, never part of
// anything shared. Removed when the vault's group is removed.
function makeShareStore(db, key) {
  const id = (vaultId) => `share:${vaultId}`
  return {
    async saveShare(vaultId, share) {
      const record = await sealPost(key, 'vault-share', {
        userId: 'local',
        id: vaultId,
        kind: 'share',
        ts: 0,
        body: share,
      })
      await done(db.transaction('keys', 'readwrite').objectStore('keys').put(record, id(vaultId)))
    },
    async getShare(vaultId) {
      const record = await done(db.transaction('keys').objectStore('keys').get(id(vaultId)))
      if (!record) return null
      return (await openRecord(key, record)).body
    },
    async forgetShare(vaultId) {
      await done(db.transaction('keys', 'readwrite').objectStore('keys').delete(id(vaultId)))
    },
  }
}
