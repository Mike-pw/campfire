// Groups you belong to (localStorage), like contacts.js. Holds each group's secret (needed to
// reach its room), its member userIds and their last-seen names. Never holds post text.
import { GROUP_TYPES, MAX_GROUPS, MAX_MEMBERS } from './config.js'
import { SECRET_RE, USER_ID_RE } from './pairing.js'
import { POST_KEY_RE } from './signing.js'
import { normalizeName, readSecure, writeSecure } from './store.js'

const GROUPS_KEY = 'campfire.groups.v1'
const GROUP_ID_RE = /^[A-Za-z0-9_-]{16}$/
const COMMIT_RE = /^[A-Za-z0-9_-]{43}$/

const isUserIdList = (list, max) =>
  Array.isArray(list) &&
  list.length <= max &&
  list.every((id) => typeof id === 'string' && USER_ID_RE.test(id))

const isValidGroup = (g) =>
  g !== null &&
  typeof g === 'object' &&
  GROUP_ID_RE.test(g.id) &&
  SECRET_RE.test(g.secret) &&
  normalizeName(g.name) === g.name &&
  USER_ID_RE.test(g.createdBy) &&
  isUserIdList(g.members, MAX_MEMBERS) &&
  g.members.includes(g.createdBy) &&
  g.names !== null &&
  typeof g.names === 'object' &&
  Number.isSafeInteger(g.addedAt) &&
  (g.type === undefined || GROUP_TYPES.includes(g.type))

// Everything stored, readable or not. Records this version can't read (damaged, or written by a
// newer version) are kept as they are when others are saved, never silently dropped.
function loadAll() {
  try {
    const value = JSON.parse(readSecure(GROUPS_KEY) ?? '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return null // unreadable storage: don't overwrite it
  }
}

function load() {
  return (loadAll() ?? []).filter(isValidGroup)
}

// Write `list` (valid groups) back, keeping any stored records this version couldn't read.
function saveKeeping(list) {
  const all = loadAll()
  if (all === null) throw new Error('Storage unreadable')
  const unread = all.filter((g) => !isValidGroup(g))
  save([...unread, ...list])
}

function save(list) {
  if (!writeSecure(GROUPS_KEY, JSON.stringify(list))) throw new Error('Storage unavailable')
}

export const listGroups = () => load()
export const getGroup = (id) => load().find((g) => g.id === id) ?? null

// Insert or replace. Names are re-normalized; unknown/invalid ones are dropped.
export function saveGroup(group) {
  const names = {}
  for (const id of group.members) {
    const clean = normalizeName(group.names?.[id])
    if (clean) names[id] = clean
  }
  // Members' public post keys (spec v4 D2): public, so fine in localStorage.
  const keys = {}
  for (const id of group.members) {
    const pub = group.keys?.[id]
    if (typeof pub === 'string' && POST_KEY_RE.test(pub)) keys[id] = pub
  }
  // Members' move commitments (recovery.js): remembered so a member who lost their phone can
  // still prove a move long after their last post expired.
  const commits = {}
  for (const id of group.members) {
    const c = group.commits?.[id]
    if (typeof c === 'string' && COMMIT_RE.test(c)) commits[id] = c
  }
  // Members who moved to a new phone: old id -> new id (only new ids that are members), when
  // (for the "That's not me" window), and moves their old phone disputed ("<from>><to>").
  const moved = {}
  const movedAt = {}
  for (const [from, to] of Object.entries(group.moved ?? {}).slice(0, MAX_MEMBERS)) {
    if (USER_ID_RE.test(from) && USER_ID_RE.test(to) && group.members.includes(to)) {
      moved[from] = to
      const at = group.movedAt?.[from]
      if (Number.isSafeInteger(at)) movedAt[from] = at
    }
  }
  const refusedMoves = (Array.isArray(group.refusedMoves) ? group.refusedMoves : [])
    .filter((x) => typeof x === 'string' && /^[0-9A-Za-z]{22}>[0-9A-Za-z]{22}$/.test(x))
    .slice(-MAX_MEMBERS)
  // Members I met in person in this group (ceremony), and the host whose ceremony I joined.
  const inPerson = (Array.isArray(group.inPerson) ? group.inPerson : [])
    .filter((id) => typeof id === 'string' && USER_ID_RE.test(id))
    .slice(0, MAX_MEMBERS)
  const joinedVia =
    group.joinedVia &&
    USER_ID_RE.test(group.joinedVia.host) &&
    Number.isSafeInteger(group.joinedVia.at)
      ? { host: group.joinedVia.host, at: group.joinedVia.at }
      : undefined
  const next = {
    ...group,
    bkeys: cleanBkeys(group.bkeys, group.members),
    names,
    keys,
    commits,
    inPerson: [...new Set(inPerson)],
    ...(joinedVia ? { joinedVia } : {}),
    moved,
    movedAt,
    refusedMoves,
    type: GROUP_TYPES.includes(group.type) ? group.type : 'open',
  }
  if (!isValidGroup(next)) throw new Error('Invalid group')
  const others = load().filter((g) => g.id !== group.id)
  if (others.length >= MAX_GROUPS) throw new Error('Too many groups')
  saveKeeping([...others, next])
  return next
}

export function removeGroup(id) {
  saveKeeping(load().filter((g) => g.id !== id))
}

// A member moved to a new phone (CAMPFIRE_V1.md 5.4, checked by the caller): the new id takes
// the old one's place everywhere; the old id is remembered so it never comes back in.
export function applyMove(group, from, to, commit, now = Date.now()) {
  const swap = (id) => (id === from ? to : id)
  const names = { ...group.names }
  if (names[from] && !names[to]) names[to] = names[from]
  const keys = { ...group.keys }
  delete keys[from]
  const commits = { ...group.commits, [to]: commit }
  delete commits[from]
  return {
    ...group,
    members: [...new Set(group.members.map(swap))],
    createdBy: swap(group.createdBy),
    names,
    keys,
    commits,
    moved: { ...group.moved, [from]: to },
    movedAt: { ...group.movedAt, [from]: now },
  }
}

// Their old phone said "That's not me": the old id comes back, and that move is never accepted
// again in this group.
export function undoGroupMove(group, from) {
  const to = group.moved?.[from]
  if (!to) return group
  const swap = (id) => (id === to ? from : id)
  const names = { ...group.names }
  if (names[to] && !names[from]) names[from] = names[to]
  delete names[to]
  const keys = { ...group.keys }
  delete keys[to]
  const commits = { ...group.commits }
  delete commits[to]
  const moved = { ...group.moved }
  delete moved[from]
  const movedAt = { ...group.movedAt }
  delete movedAt[from]
  return {
    ...group,
    members: [...new Set(group.members.map(swap))],
    createdBy: swap(group.createdBy),
    names,
    keys,
    commits,
    moved,
    movedAt,
    refusedMoves: [...(group.refusedMoves ?? []), `${from}>${to}`],
  }
}

// What a new member receives from the host at the ceremony. Everything is re-checked: the
// sender is a verified host, but their app could still be buggy or modified.
export function parseWelcome(data, { hostUserId, myUserId }, now = Date.now()) {
  if (data === null || typeof data !== 'object' || data.v !== 1) throw new Error('Bad welcome')
  const { name, secret, createdBy, members, names, type } = data
  const clean = normalizeName(name)
  if (!clean || !SECRET_RE.test(secret) || !USER_ID_RE.test(createdBy)) {
    throw new Error('Bad welcome')
  }
  if (!isUserIdList(members, MAX_MEMBERS)) throw new Error('Bad welcome')
  if (!members.includes(createdBy) || !members.includes(hostUserId)) throw new Error('Bad welcome')
  if (!members.includes(myUserId)) throw new Error('Bad welcome')
  return {
    name: clean,
    secret,
    createdBy,
    members: [...new Set(members)],
    names: names !== null && typeof names === 'object' ? names : {},
    type: GROUP_TYPES.includes(type) ? type : 'open',
    bkeys: cleanBkeys(data.bkeys, members),
    addedAt: now,
  }
}

// Members' ballot keys learned in person (ceremony), by userId: links between members are
// built from them (ballot.js linkSecret). Groups don't use a shared room any more, so the
// first keys can't come from group posts: the host hands them over at the ceremony, and the
// joiner gives the host theirs. Later keys still come from members' signed `bkey` posts.
const BKEY_RE = /^[A-Za-z0-9_-]{43}$/
export function cleanBkeys(bkeys, members) {
  const out = {}
  if (bkeys === null || typeof bkeys !== 'object' || Array.isArray(bkeys)) return out
  for (const [id, pub] of Object.entries(bkeys).slice(0, MAX_MEMBERS)) {
    if (members.includes(id) && typeof pub === 'string' && BKEY_RE.test(pub)) out[id] = pub
  }
  return out
}

export const welcomeFor = (group, bkeys = {}) => ({
  v: 1,
  name: group.name,
  secret: group.secret,
  createdBy: group.createdBy,
  members: group.members,
  names: group.names,
  type: group.type ?? 'open',
  bkeys: cleanBkeys(bkeys, group.members), // older apps ignore it
})

// ---- Vouching (2026-11-21): bring a friend you've met in person into a group --------------
// The invite travels as a post of kind 'invite' in your 1:1 conversation with that friend
// (the private room you created face to face). It carries the same thing the ceremony hands
// over. Kept under the 8 KB limit for posts of other kinds: names are dropped if needed.
const MAX_INVITE_BYTES = 8000 // under MAX_UNKNOWN_BODY (8 KB); 150 members ≈ 4 KB
const bytes = (v) => new TextEncoder().encode(JSON.stringify(v)).length

export function inviteFor(group, inviteeUserId) {
  const members = group.members.includes(inviteeUserId)
    ? group.members
    : [...group.members, inviteeUserId]
  const full = { ...welcomeFor(group), members }
  return bytes(full) <= MAX_INVITE_BYTES ? full : { ...full, names: {} }
}
