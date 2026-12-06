// Tiny localStorage helpers. Only small, non-message data lives here: message text never
// does (on-device messages are encrypted in IndexedDB, see vault.js).
// Every access is wrapped: storage can be unavailable (private mode, blocked site data).
import { DEFAULT_RETENTION_DAYS, MAX_NAME, RETENTION_DAYS } from './config.js'

const NAME_KEY = 'campfire.name.v1'

export function read(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function write(key, value) {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

// ---- Kept encrypted: contacts' and groups' secrets, the blocked list, and who-and-when bookkeeping
// These used to live in localStorage as plain text. Now they're kept in memory while Campfire
// runs and saved encrypted in the on-device vault (vault.js: AES-GCM, a key the browser won't
// let anyone export). Callers read and write them synchronously, as before.
// Since 2026-11-30 also the small bookkeeping that names friends or groups (read marks,
// "Delivered", last talked, forget cutoffs, dismissed invites, an in-progress phone move): on its
// own it would show who you talk to and when, so it gets the same protection.
export const SECURE_KEYS = [
  'campfire.contacts.v1',
  'campfire.blocked.v1',
  'campfire.groups.v1',
  'campfire.read.v1',
  'campfire.delivered.v1',
  'campfire.activity.v1',
  'campfire.forgot.v1',
  'campfire.invites.dismissed.v1',
  'campfire.intros.dismissed.v1',
  'campfire.moving.v1',
  'campfire.moving-groups.v1',
  'campfire.mailchain.v1', // mailbox key chains (mailchain.js): secret
  'campfire.movecommits.v1', // friends' move commitments (moving.js)
  'campfire.myoldids.v1', // my ids on phones I moved from
]
const secureId = (key) => `secure:${key}`
let secure = null // Map key -> JSON string, once loaded from the vault
let saving = Promise.resolve()
let vaultRef = null

// Load the secrets from the vault. The first time, move them over from localStorage: write
// encrypted, read back to check, and only then delete the plain copy.
export async function useSecureStore(vault) {
  if (!vault) return false
  const loaded = new Map()
  for (const key of SECURE_KEYS) {
    let value = await vault.getShare(secureId(key)).catch(() => null)
    if (typeof value !== 'string') {
      const plain = read(key)
      if (plain !== null) {
        await vault.saveShare(secureId(key), plain)
        value = await vault.getShare(secureId(key)).catch(() => null)
        if (value !== plain) return false // couldn't keep it safely: leave everything as it was
        try {
          localStorage.removeItem(key)
        } catch {
          // nothing to remove
        }
      }
    }
    if (typeof value === 'string') loaded.set(key, value)
  }
  vaultRef = vault
  secure = loaded
  return true
}

// Wait until every change has been saved (e.g. before a restart).
export const secureSaved = () => saving

// Only keys in SECURE_KEYS are loaded at startup: anything else would be lost on restart.
const known = (key) => {
  if (!SECURE_KEYS.includes(key)) throw new Error(`Not a secure key: ${key}`)
}

export function readSecure(key) {
  known(key)
  if (!secure) return read(key) // not loaded (no vault in this browser, or before startup)
  return secure.get(key) ?? null
}

export function writeSecure(key, value) {
  known(key)
  if (!secure) return write(key, value)
  secure.set(key, value)
  saving = saving.then(() => vaultRef.saveShare(secureId(key), value)).catch(() => {})
  return true
}

// Control characters and bidi overrides could make a name render misleadingly next to its
// fingerprint, so they're stripped. Length is counted in code points (emoji count as one).
const UNSAFE_CHARS = /[\p{Cc}‎‏‪-‮⁦-⁩]/gu

export function normalizeName(raw) {
  if (typeof raw !== 'string') return null
  const name = raw.replace(UNSAFE_CHARS, '').trim()
  const length = [...name].length
  return length >= 1 && length <= MAX_NAME ? name : null
}

export function getName() {
  return normalizeName(read(NAME_KEY))
}

export function setName(raw) {
  const name = normalizeName(raw)
  if (!name) throw new Error('Invalid name')
  write(NAME_KEY, name)
  return name
}

// When you last looked at each conversation (channelId -> post timestamp). Timestamps only,
// never message text: used to show unread conversations in bold.
const READ_KEY = 'campfire.read.v1'

export function getReadMarks() {
  try {
    const marks = JSON.parse(readSecure(READ_KEY) ?? '{}')
    return marks && typeof marks === 'object' && !Array.isArray(marks) ? marks : {}
  } catch {
    return {}
  }
}

export function markRead(channelId, ts) {
  const marks = getReadMarks()
  if (!Number.isSafeInteger(ts) || (marks[channelId] ?? 0) >= ts) return
  writeSecure(READ_KEY, JSON.stringify({ ...marks, [channelId]: ts }))
}

export function forgetReadMark(channelId) {
  const marks = getReadMarks()
  delete marks[channelId]
  writeSecure(READ_KEY, JSON.stringify(marks))
}

// 1:1 "Delivered": how far each friend's phone has received my messages (channelId -> post
// timestamp, from their 'got'). Timestamps only. Says it reached their phone, not that they read it.
const DELIVERED_KEY = 'campfire.delivered.v1'

export function getDelivered(channelId) {
  try {
    const marks = JSON.parse(readSecure(DELIVERED_KEY) ?? '{}')
    const ts = marks && typeof marks === 'object' ? marks[channelId] : 0
    return Number.isSafeInteger(ts) ? ts : 0
  } catch {
    return 0
  }
}

// Returns true if this moved the mark forward.
export function markDelivered(channelId, ts) {
  if (!Number.isSafeInteger(ts) || getDelivered(channelId) >= ts) return false
  let marks = {}
  try {
    const parsed = JSON.parse(readSecure(DELIVERED_KEY) ?? '{}')
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) marks = parsed
  } catch {
    // start over
  }
  writeSecure(DELIVERED_KEY, JSON.stringify({ ...marks, [channelId]: ts }))
  return true
}

// How many days messages are kept on this device (1 / 7 / 30).
const RETENTION_KEY = 'campfire.retention.v1'
const DAY_MS = 24 * 60 * 60 * 1000

export function getRetentionDays() {
  const days = Number(read(RETENTION_KEY))
  return RETENTION_DAYS.includes(days) ? days : DEFAULT_RETENTION_DAYS
}

export const getRetentionMs = () => getRetentionDays() * DAY_MS

export function setRetentionDays(days) {
  if (!RETENTION_DAYS.includes(days)) throw new Error('Invalid retention')
  write(RETENTION_KEY, String(days))
}

// "Forget" cutoffs (channelId or '*' -> timestamp): posts at or before it are never shown or
// stored again, even if a friend's device still carries them. Timestamps only.
const FORGOT_KEY = 'campfire.forgot.v1'

function getForgot() {
  try {
    const value = JSON.parse(readSecure(FORGOT_KEY) ?? '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

export function forgetCutoff(channelId) {
  const all = getForgot()
  return Math.max(Number(all['*']) || 0, Number(all[channelId]) || 0)
}

export function setForgetCutoff(channelId, ts) {
  writeSecure(FORGOT_KEY, JSON.stringify({ ...getForgot(), [channelId]: ts }))
}

// When I last talked with each friend (userId -> ts), for Embers. Timestamps only. Kept apart
// from messages, which expire after 30 days at most.
const ACTIVITY_KEY = 'campfire.activity.v1'
export function getActivity() {
  try {
    const a = JSON.parse(readSecure(ACTIVITY_KEY) ?? '{}')
    return a && typeof a === 'object' && !Array.isArray(a) ? a : {}
  } catch {
    return {}
  }
}
export function touchActivity(userId, ts) {
  const a = getActivity()
  if (!Number.isSafeInteger(ts) || (a[userId] ?? 0) >= ts) return
  writeSecure(ACTIVITY_KEY, JSON.stringify({ ...a, [userId]: ts }))
}

// Relays friends recommended (D6), used from the next start in addition to the built-in list.
const RELAYS_KEY = 'campfire.relays.v1'
const RELAY_URL_RE = /^wss:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{1,5})?$/
export function getExtraRelays(max = 3) {
  try {
    const list = JSON.parse(read(RELAYS_KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((u) => RELAY_URL_RE.test(u)).slice(0, max) : []
  } catch {
    return []
  }
}
export const setExtraRelays = (list) => write(RELAYS_KEY, JSON.stringify(list))

// Your face (emoji + colour), or null for your initial. Published as a 'profile' post.
const FACE_KEY = 'campfire.face.v1'
export function getFace() {
  try {
    const f = JSON.parse(read(FACE_KEY) ?? 'null')
    return f && typeof f.emoji === 'string' && Number.isInteger(f.color) ? f : null
  } catch {
    return null
  }
}
export const setFace = (face) => write(FACE_KEY, JSON.stringify(face))

// Carry for all (D11): has this person agreed to pass sealed messages along for anyone?
// A new question, so the old "Carry for friends" setting doesn't count as a yes.
// One choice covers Campfire open and closed (v2: v1 asked about them separately).
const RELAY_KEY = 'campfire.relay-for-all.v2'
export const relayAsked = () => read(RELAY_KEY) !== null
export const agreedToRelay = () => read(RELAY_KEY) === '1'
export const setRelay = (on) => write(RELAY_KEY, on ? '1' : '0')
