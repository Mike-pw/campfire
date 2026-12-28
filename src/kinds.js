// V1 post kinds (CAMPFIRE_V1.md section 5.4): what each new kind may contain, and how a
// conversation is shown once replies, edits, unsends and reactions are applied.
// PURE functions only (no DOM, no Trystero), so every rule is unit-tested.
//
// Envelope checks (id, kind, ts, size) happen in feed.js / forum.js. Here, a post that doesn't
// fit its kind's rules is simply ignored: never shown, never applied (rule C1).
import { MAX_COMMENT, MAX_MEMBERS, MAX_TEXT, MAX_TITLE, MAX_TOPIC_TEXT } from './config.js'
import { randomBase64url } from './crypto.js'

export const REF_RE = /^[0-9A-Za-z]{22}:[A-Za-z0-9_-]{12}$/ // "<authorUserId>:<postId>"
export const SHOWN_KINDS = ['text', 'reply'] // kinds that appear as messages in a 1:1 chat
// One-per-person kinds: each author keeps only their newest (by ts) in a conversation.
export const SINGLE_KINDS = [
  'got',
  'reacts',
  'profile',
  'rsvps',
  'bkey',
  'relays',
  'mvc',
  'moved',
  'iam',
  'pkey',
]
export const REACTIONS = ['❤️', '😂', '👍', '😮', '😢', '🔥'] // offered in the app; any emoji is accepted
export const MAX_REACTS = 40
export const MAX_MENTIONS = 20
export const MAX_RSVPS = 100
export const MAX_ITEMS = 100 // items one person adds to one list
export const MAX_MARKS = 300
export const MAX_FIXES = 100 // other people's lines one person has changed, per note
const STATES = ['open', 'done', 'gone']
// How a plan can repeat (iCalendar RRULE: weekly, every 2 weeks, monthly, yearly).
export const REPEATS = ['week', '2weeks', 'month', 'year']
// One-per-person-per-thing kinds: newest per author AND key (e.g. my items in each list).
export const KEYED_SINGLES = {
  items: (b) => b?.list,
  popts: (b) => b?.poll,
  ntype: (b) => b?.list, // a note's type (its maker's newest counts)
  claims: (b) => b?.list, // the lines I've taken on in one note ("I'll bring it")
  favail: (b) => b?.find, // my answers to one "Find a day"
  pledge: (b) => b?.chip, // what I'm putting in to one chip-in
  dcommit: (b) => b?.draw, // my fingerprint for one draw
  dreveal: (b) => b?.draw, // my revealed number for one draw
  skeys: (b) => (b ? `${b.for}.${b.kid}` : undefined), // a surprise space's key, sealed per member
  skey: (b) => (b ? `${b.for}.${b.kid}` : undefined), // that key, published after the day
  sealed: (b) => b?.tag, // a post inside a surprise space (one-per-person ones carry a tag)
  present: (b) => b?.sid, // who was at one of my ceremonies (I hosted it)
  pin: (b) => b?.on, // a post or note pinned to the top of a group (or unpinned)
  cpiece: (b) => b?.cap, // my piece of a time capsule's key, released after its date
  norder: (b) => b?.list, // a note's line order (anyone's newest counts)
  rides: (b) => (b ? `${b.plan}@${b.at}` : undefined), // my ride for one date of a plan (D8)
  iflags: (b) => b?.list, // ⭐ and due dates I've set on a note's lines (D7)
  keep: (b) => b?.list, // my copy of a library's lines, kept for the group (2026-12-08)
  nshare: (b) => b?.list, // a note of mine shown here, read only, as it is where it lives
}
export const NOTE_TYPES = ['text', 'list', 'wish', 'asks'] // wish: claims hidden from its owner; asks: asks & offers
export const MAX_ORDER = 500
// Libraries (kept notes, 2026-12-08): what one phone carries for the group.
export const MAX_KEEP_LINES = 60 // others' lines in one keep post (the group slot is shared)
export const MAX_SHARE_LINES = 120 // lines of a note shared to another chat or group
export const MAX_KEEP_GONE = 200 // removed lines remembered, so a stale copy can't bring them back
// A library line's author counts as "around" while their own copy is this fresh.
export const KEEP_FRESH_MS = 7 * 24 * 60 * 60 * 1000
export const MAX_POLL_OPTS = 10
export const MAX_FIND_OPTS = 21
export const MAX_MONEY = 100_000_000 // in cents: a million
export const MAX_DRAW_OPTS = 50
export const MAX_NAMES_DRAW = 40 // people in one name draw (keeps the sealed matches small)
export const DRAW_PHASES = ['open', 'reveal', 'done']
export const WAYS = ['there', 'back'] // a ride's direction (D8)
export const MAX_SEATS = 8
export const MAX_SURPRISE_KEYS = 30 // ~210 bytes each: stays under the 8 KB a post may be
const USER_RE = /^[0-9A-Za-z]{22}$/
const userIds = (list, max) =>
  Array.isArray(list) &&
  list.length <= max &&
  new Set(list).size === list.length &&
  list.every((id) => typeof id === 'string' && /^[0-9A-Za-z]{22}$/.test(id))
const sealedOk = (x) =>
  isObj(x) &&
  onlyKeys(x, ['e', 'iv', 'ct']) &&
  BKEY_RE.test(x.e) &&
  /^[A-Za-z0-9_-]{16}$/.test(x.iv) &&
  typeof x.ct === 'string' &&
  /^[A-Za-z0-9_-]{20,200}$/.test(x.ct)
export const MAX_ADDED_OPTS = 20 // options members add to an open poll, all together
const BKEY_RE = /^[A-Za-z0-9_-]{43}$/
const MARK_KEY_RE = /^[0-9A-Za-z]{22}\.[A-Za-z0-9_-]{12}$/ // "<adderUserId>.<iid>"
const EID_RE = /^[A-Za-z0-9_-]{12}$/
const TZ_RE = /^[A-Za-z0-9_+\-/]{1,64}$/
const DAY_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/ // a calendar day, no time zone
const ANSWERS = ['yes', 'maybe', 'no']
const httpsOk = (s) => {
  if (typeof s !== 'string' || s.length > 500) return false
  try {
    const u = new URL(s)
    return u.protocol === 'https:' && Boolean(u.hostname) && !u.username && !u.password
  } catch {
    return false
  }
}
const optText = (s, max) =>
  s === undefined || (typeof s === 'string' && s.trim() === s && chars(s) <= max)
export const MAX_EMOJI_UNITS = 16 // UTF-16 code units: room for flags, skin tones, ZWJ families
export const PALETTE_SIZE = 12

const chars = (s) => [...s].length
const isObj = (v) =>
  v !== null &&
  typeof v === 'object' &&
  !Array.isArray(v) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(v))
const onlyKeys = (obj, required, optional = []) =>
  isObj(obj) &&
  required.every((k) => Object.hasOwn(obj, k)) &&
  Object.keys(obj).every((k) => required.includes(k) || optional.includes(k))
const textOk = (s, max) =>
  typeof s === 'string' && s.trim() === s && chars(s) >= 1 && chars(s) <= max
const emojiOk = (s) =>
  typeof s === 'string' && s.length >= 1 && s.length <= MAX_EMOJI_UNITS && !/\s/.test(s)

export const refAuthor = (ref) => ref.slice(0, 22)
export const refOf = (post) => `${post.userId}:${post.id}`

// ---- Body rules per kind ---------------------------------------------------------------------

const RULES = {
  text: (b) => textOk(b, MAX_TEXT),
  // 1:1 replies are messages (500); group replies live in a topic's thread like comments (1000).
  reply: (b) =>
    onlyKeys(b, ['re', 'text'], ['on']) &&
    REF_RE.test(b.re) &&
    (b.on === undefined || REF_RE.test(b.on)) &&
    textOk(b.text, b.on === undefined ? MAX_TEXT : MAX_COMMENT),
  mention: (b) =>
    onlyKeys(b, ['re', 'who']) &&
    REF_RE.test(b.re) &&
    Array.isArray(b.who) &&
    b.who.length >= 1 &&
    b.who.length <= MAX_MENTIONS &&
    b.who.every((id) => typeof id === 'string' && /^[0-9A-Za-z]{22}$/.test(id)),
  edit: (b) => onlyKeys(b, ['re', 'body']) && REF_RE.test(b.re),
  unsend: (b) => onlyKeys(b, ['re']) && REF_RE.test(b.re),
  reacts: (b) =>
    onlyKeys(b, ['on']) &&
    isObj(b.on) &&
    Object.keys(b.on).length <= MAX_REACTS &&
    Object.entries(b.on).every(([ref, emoji]) => REF_RE.test(ref) && emojiOk(emoji)),
  // "Let's meet": a plan with a time and a place (5.4 `event`). Newest version per author + eid.
  event: (b) =>
    onlyKeys(
      b,
      ['eid', 'title', 'start', 'tz'],
      ['end', 'allDay', 'place', 'link', 'note', 'cancelled', 'every'],
    ) &&
    EID_RE.test(b.eid) &&
    textOk(b.title, 120) &&
    Number.isSafeInteger(b.start) &&
    (b.end === undefined || (Number.isSafeInteger(b.end) && b.end >= b.start)) &&
    (b.allDay === undefined || typeof b.allDay === 'boolean') &&
    typeof b.tz === 'string' &&
    TZ_RE.test(b.tz) &&
    optText(b.place, 200) &&
    (b.link === undefined || httpsOk(b.link)) &&
    optText(b.note, 500) &&
    (b.cancelled === undefined || typeof b.cancelled === 'boolean') &&
    (b.every === undefined || REPEATS.includes(b.every)),
  rsvps: (b) =>
    onlyKeys(b, ['on']) &&
    isObj(b.on) &&
    Object.keys(b.on).length <= MAX_RSVPS &&
    Object.entries(b.on).every(([ref, a]) => REF_RE.test(ref) && ANSWERS.includes(a)),
  // Rides on a plan (D8): for one date (`at`, the occurrence's start), I drive (`drive`: seats
  // free each way), ride with someone (`seat`: whose car each way) or `need` a seat.
  rides: (b) =>
    onlyKeys(b, ['plan', 'at'], ['drive', 'seat', 'need']) &&
    REF_RE.test(b.plan) &&
    Number.isSafeInteger(b.at) &&
    (b.drive === undefined ||
      (isObj(b.drive) &&
        Object.keys(b.drive).length >= 1 &&
        Object.entries(b.drive).every(
          ([w, n]) => WAYS.includes(w) && Number.isSafeInteger(n) && n >= 1 && n <= MAX_SEATS,
        ))) &&
    (b.seat === undefined ||
      (isObj(b.seat) &&
        Object.keys(b.seat).length >= 1 &&
        Object.entries(b.seat).every(([w, id]) => WAYS.includes(w) && USER_RE.test(id)))) &&
    (b.need === undefined ||
      (Array.isArray(b.need) &&
        b.need.length >= 1 &&
        new Set(b.need).size === b.need.length &&
        b.need.every((w) => WAYS.includes(w)))) &&
    // One thing per way: driving, riding or needing a seat.
    WAYS.every(
      (w) =>
        [
          b.drive?.[w] !== undefined,
          b.seat?.[w] !== undefined,
          Boolean(b.need?.includes(w)),
        ].filter(Boolean).length <= 1,
    ),
  // Shared lists: the list itself (title; `closed` hides it), and each person's items + ticks.
  // `w` (2026-12-10): who may write; absent = everyone here, 'me' = only its maker, or the
  // people chosen (its maker always may). `stay`: kept alive by the people in it (like `kept`).
  list: (b) =>
    onlyKeys(b, ['lid', 'title'], ['closed', 'kept', 'w', 'stay']) &&
    EID_RE.test(b.lid) &&
    textOk(b.title, 120) &&
    (b.closed === undefined || typeof b.closed === 'boolean') &&
    (b.kept === undefined || b.kept === true) &&
    (b.stay === undefined || b.stay === true) &&
    (b.w === undefined ||
      b.w === 'me' ||
      (Array.isArray(b.w) &&
        b.w.length <= MAX_WRITERS &&
        new Set(b.w).size === b.w.length &&
        b.w.every((id) => USER_RE.test(id)))),
  // A library's keeper: lines it carries for people who aren't around, and lines removed.
  // `stop`: this phone no longer keeps it (no lines).
  // `note` (2026-12-10): an ordinary shared note kept alive by its people, not a library.
  keep: (b) =>
    onlyKeys(b, ['list', 'title', 'lines'], ['gone', 'stop', 'note']) &&
    (b.note === undefined || b.note === true) &&
    REF_RE.test(b.list) &&
    textOk(b.title, 120) &&
    Array.isArray(b.lines) &&
    b.lines.length <= MAX_KEEP_LINES &&
    b.lines.every(
      (x) =>
        Array.isArray(x) &&
        x.length === 4 &&
        USER_RE.test(x[0]) &&
        EID_RE.test(x[1]) &&
        textOk(x[2], 200) &&
        Number.isSafeInteger(x[3]),
    ) &&
    (b.gone === undefined ||
      (Array.isArray(b.gone) &&
        b.gone.length <= MAX_KEEP_GONE &&
        b.gone.every((k) => typeof k === 'string' && MARK_KEY_RE.test(k)))) &&
    (b.stop === undefined || (b.stop === true && b.lines.length === 0)),
  // A note shared from where it lives (2026-12-10): its lines as they are there, read only.
  // [key, text, done?] per line, in order; `type` as there.
  nshare: (b) =>
    onlyKeys(b, ['list', 'type', 'lines']) &&
    REF_RE.test(b.list) &&
    NOTE_TYPES.includes(b.type) &&
    Array.isArray(b.lines) &&
    b.lines.length <= MAX_SHARE_LINES &&
    b.lines.every(
      (x) =>
        Array.isArray(x) &&
        x.length === 3 &&
        MARK_KEY_RE.test(x[0]) &&
        textOk(x[1], 200) &&
        typeof x[2] === 'boolean',
    ),
  // "Find a day" (2026-11-22): days or times to choose from, answered openly by everyone.
  fday: (b) =>
    onlyKeys(b, ['fid', 'title', 'opts', 'allDay', 'tz'], ['closed', 'chosen']) &&
    EID_RE.test(b.fid) &&
    textOk(b.title, 120) &&
    Array.isArray(b.opts) &&
    b.opts.length >= 2 &&
    b.opts.length <= MAX_FIND_OPTS &&
    b.opts.every(Number.isSafeInteger) &&
    new Set(b.opts).size === b.opts.length &&
    typeof b.allDay === 'boolean' &&
    typeof b.tz === 'string' &&
    TZ_RE.test(b.tz) &&
    (b.closed === undefined || typeof b.closed === 'boolean') &&
    (b.chosen === undefined || b.opts.includes(b.chosen)),
  favail: (b) =>
    onlyKeys(b, ['find', 'on']) &&
    REF_RE.test(b.find) &&
    isObj(b.on) &&
    Object.keys(b.on).length <= MAX_FIND_OPTS &&
    Object.entries(b.on).every(([k, a]) => /^\d{1,16}$/.test(k) && ANSWERS.includes(a)),
  // Chip in (2026-11-22): a goal people put money toward. Campfire never moves money: amounts are
  // what people say they'll send, and "paid" is their own tick.
  chip: (b) =>
    onlyKeys(b, ['cid', 'title', 'goal'], ['cur', 'closed']) &&
    EID_RE.test(b.cid) &&
    textOk(b.title, 120) &&
    Number.isSafeInteger(b.goal) &&
    b.goal > 0 &&
    b.goal <= MAX_MONEY &&
    (b.cur === undefined || /^[A-Z]{3}$/.test(b.cur)) &&
    (b.closed === undefined || typeof b.closed === 'boolean'),
  pledge: (b) =>
    onlyKeys(b, ['chip', 'amount', 'paid']) &&
    REF_RE.test(b.chip) &&
    Number.isSafeInteger(b.amount) &&
    b.amount >= 0 &&
    b.amount <= MAX_MONEY &&
    typeof b.paid === 'boolean',
  // Draws (2026-11-22, draws.js). A winner draw moves open → reveal (who's taking part is frozen
  // in `who`) → done (the organiser may `skip` people who never revealed).
  draw: (b) =>
    onlyKeys(b, ['did', 'title', 'opts', 'pick', 'phase'], ['who', 'skip']) &&
    EID_RE.test(b.did) &&
    textOk(b.title, 120) &&
    Array.isArray(b.opts) &&
    b.opts.length >= 2 &&
    b.opts.length <= MAX_DRAW_OPTS &&
    b.opts.every((o) => textOk(o, 60)) &&
    Number.isSafeInteger(b.pick) &&
    b.pick >= 1 &&
    b.pick < b.opts.length &&
    DRAW_PHASES.includes(b.phase) &&
    (b.phase === 'open') === (b.who === undefined) &&
    (b.who === undefined || userIds(b.who, MAX_MEMBERS)) &&
    (b.skip === undefined || (userIds(b.skip, MAX_MEMBERS) && b.phase === 'done')),
  dcommit: (b) => onlyKeys(b, ['draw', 'c']) && REF_RE.test(b.draw) && BKEY_RE.test(b.c),
  dreveal: (b) => onlyKeys(b, ['draw', 'r']) && REF_RE.test(b.draw) && BKEY_RE.test(b.r),
  // Draw names: each person's match sealed for their ballot key ({ e, iv, ct }).
  dnames: (b) =>
    onlyKeys(b, ['did', 'title', 'people', 'sealed'], ['note']) &&
    EID_RE.test(b.did) &&
    textOk(b.title, 120) &&
    optText(b.note, 300) &&
    userIds(b.people, MAX_NAMES_DRAW) &&
    b.people.length >= 2 &&
    isObj(b.sealed) &&
    Object.keys(b.sealed).length === b.people.length &&
    b.people.every((id) => sealedOk(b.sealed[id])),
  // Surprise for… (surprise.js): a hidden space in a group for one person (`for`), revealed after
  // `until`. Its key is sealed for each other member; posts inside are sealed with it.
  skeys: (b) =>
    onlyKeys(b, ['for', 'kid', 'until', 'keys']) &&
    USER_RE.test(b.for) &&
    EID_RE.test(b.kid) &&
    Number.isSafeInteger(b.until) &&
    isObj(b.keys) &&
    Object.keys(b.keys).length >= 1 &&
    Object.keys(b.keys).length <= MAX_SURPRISE_KEYS &&
    Object.entries(b.keys).every(([id, x]) => USER_RE.test(id) && id !== b.for && sealedOk(x)),
  // Time capsules (capsule.js): sealed now, opened on a date by members releasing key pieces.
  capsule: (b) =>
    onlyKeys(b, ['cid', 'title', 'opens', 'iv', 'ct', 'k', 'holders']) &&
    EID_RE.test(b.cid) &&
    textOk(b.title, 120) &&
    Number.isSafeInteger(b.opens) &&
    /^[A-Za-z0-9_-]{16}$/.test(b.iv) &&
    typeof b.ct === 'string' &&
    /^[A-Za-z0-9_-]{1,6000}$/.test(b.ct) &&
    Number.isSafeInteger(b.k) &&
    b.k >= 1 &&
    b.k <= 3 &&
    isObj(b.holders) &&
    Object.keys(b.holders).length >= b.k &&
    Object.keys(b.holders).length <= MAX_SURPRISE_KEYS &&
    Object.entries(b.holders).every(([id, x]) => USER_RE.test(id) && sealedOk(x)),
  cpiece: (b) =>
    onlyKeys(b, ['cap', 'x', 'y']) &&
    REF_RE.test(b.cap) &&
    Number.isSafeInteger(b.x) &&
    b.x >= 1 &&
    b.x <= 255 &&
    BKEY_RE.test(b.y),
  // In Personal only (never sent): a note to my future self, shown after its date.
  mycapsule: (b) =>
    onlyKeys(b, ['cid', 'title', 'opens', 'text']) &&
    EID_RE.test(b.cid) &&
    textOk(b.title, 120) &&
    Number.isSafeInteger(b.opens) &&
    textOk(b.text, 4000),
  // Pinned to the top of a group: the newest pin or unpin from any member wins; 3 show.
  pin: (b) =>
    onlyKeys(b, ['on', 'what', 'pinned']) &&
    REF_RE.test(b.on) &&
    ['post', 'note'].includes(b.what) &&
    typeof b.pinned === 'boolean',
  // A ceremony host's list of who was there together (so members who met in person can link).
  present: (b) =>
    onlyKeys(b, ['sid', 'ids']) &&
    EID_RE.test(b.sid) &&
    Array.isArray(b.ids) &&
    b.ids.length <= MAX_MEMBERS &&
    b.ids.every((id) => typeof id === 'string' && USER_RE.test(id)),
  // My name in a group, signed, so it reaches members who never see my group record directly
  // (groups over friend links).
  iam: (b) => onlyKeys(b, ['name']) && textOk(b.name, 60),
  skey: (b) =>
    onlyKeys(b, ['for', 'kid', 'key']) &&
    USER_RE.test(b.for) &&
    EID_RE.test(b.kid) &&
    BKEY_RE.test(b.key),
  sealed: (b) =>
    onlyKeys(b, ['for', 'kid', 'iv', 'ct'], ['tag']) &&
    USER_RE.test(b.for) &&
    EID_RE.test(b.kid) &&
    /^[A-Za-z0-9_-]{16}$/.test(b.iv) &&
    typeof b.ct === 'string' &&
    /^[A-Za-z0-9_-]{1,7600}$/.test(b.ct) &&
    (b.tag === undefined || /^[A-Za-z0-9_-]{16}$/.test(b.tag)),
  // Lines someone has taken on ("I'll bring it"): { "<adder>.<iid>": when }.
  claims: (b) =>
    onlyKeys(b, ['list', 'on']) &&
    REF_RE.test(b.list) &&
    isObj(b.on) &&
    Object.keys(b.on).length <= MAX_MARKS &&
    Object.entries(b.on).every(([k, ts]) => MARK_KEY_RE.test(k) && Number.isSafeInteger(ts)),
  // ⭐ "important" and due dates on a note's lines (D7): { "<adder>.<iid>": [flags, ts] }.
  // Anyone can set them; the newest `ts` across everyone wins per line. {} clears both.
  iflags: (b) =>
    onlyKeys(b, ['list', 'on']) &&
    REF_RE.test(b.list) &&
    isObj(b.on) &&
    Object.keys(b.on).length <= MAX_MARKS &&
    Object.entries(b.on).every(
      ([k, v]) =>
        MARK_KEY_RE.test(k) &&
        Array.isArray(v) &&
        v.length === 2 &&
        Number.isSafeInteger(v[1]) &&
        onlyKeys(v[0], [], ['star', 'due']) &&
        (v[0].star === undefined || v[0].star === true) &&
        (v[0].due === undefined || DAY_RE.test(v[0].due)),
    ),
  // Notes (2026-11-22): Text or List, chosen by the note's maker; the order of its lines.
  ntype: (b) => onlyKeys(b, ['list', 'type']) && REF_RE.test(b.list) && NOTE_TYPES.includes(b.type),
  norder: (b) =>
    onlyKeys(b, ['list', 'order']) &&
    REF_RE.test(b.list) &&
    Array.isArray(b.order) &&
    b.order.length <= MAX_ORDER &&
    b.order.every((k) => typeof k === 'string' && MARK_KEY_RE.test(k)),
  // `fix` (2026-12-10): lines I changed that aren't mine (or mine after someone else did):
  // { "<adder>.<iid>": [text, ts] }; per line the newest change wins.
  items: (b) =>
    onlyKeys(b, ['list', 'add', 'marks'], ['fix']) &&
    (b.fix === undefined ||
      (isObj(b.fix) &&
        Object.keys(b.fix).length <= MAX_FIXES &&
        Object.entries(b.fix).every(
          ([k, f]) =>
            MARK_KEY_RE.test(k) &&
            Array.isArray(f) &&
            f.length === 2 &&
            textOk(f[0], 200) &&
            Number.isSafeInteger(f[1]),
        ))) &&
    REF_RE.test(b.list) &&
    Array.isArray(b.add) &&
    b.add.length <= MAX_ITEMS &&
    b.add.every(
      (x) =>
        Array.isArray(x) &&
        x.length === 3 &&
        EID_RE.test(x[0]) &&
        textOk(x[1], 200) &&
        Number.isSafeInteger(x[2]),
    ) &&
    isObj(b.marks) &&
    Object.keys(b.marks).length <= MAX_MARKS &&
    Object.entries(b.marks).every(
      ([k, m]) =>
        MARK_KEY_RE.test(k) &&
        Array.isArray(m) &&
        m.length === 2 &&
        STATES.includes(m[0]) &&
        Number.isSafeInteger(m[1]),
    ),
  // Polls (secret ballots, 5.5): the question, options, and the ring of ballot keys that may vote.
  poll: (b) =>
    onlyKeys(b, ['pid', 'q', 'opts', 'multi', 'open', 'closes', 'ring'], ['when']) &&
    EID_RE.test(b.pid) &&
    textOk(b.q, 200) &&
    Array.isArray(b.opts) &&
    b.opts.length >= 2 &&
    b.opts.length <= MAX_POLL_OPTS &&
    b.opts.every((o) => textOk(o, 100)) &&
    new Set(b.opts).size === b.opts.length &&
    typeof b.multi === 'boolean' &&
    typeof b.open === 'boolean' &&
    Number.isSafeInteger(b.closes) &&
    Array.isArray(b.ring) &&
    b.ring.length >= 2 &&
    b.ring.length <= 150 &&
    b.ring.every((k) => typeof k === 'string' && BKEY_RE.test(k)) &&
    new Set(b.ring).size === b.ring.length &&
    (b.when === undefined || (b.when === true && b.opts.every((o) => /^\d{10,15}$/.test(o)))),
  popts: (b) =>
    onlyKeys(b, ['poll', 'opts']) &&
    REF_RE.test(b.poll) &&
    Array.isArray(b.opts) &&
    b.opts.length <= MAX_POLL_OPTS &&
    b.opts.every(
      (x) => Array.isArray(x) && x.length === 2 && EID_RE.test(x[0]) && textOk(x[1], 100),
    ),
  bkey: (b) => onlyKeys(b, ['pub']) && typeof b.pub === 'string' && BKEY_RE.test(b.pub),
  // Signalling relays that work for this friend (D6): bare wss:// origins only.
  // Moving to a new phone in a group (CAMPFIRE_V1.md 5.4): my commitment, and the reveal.
  mvc: (b) => onlyKeys(b, ['c']) && BKEY_RE.test(b.c),
  // My group post key, signed by my identity key (idproof.js): proves the key is mine.
  pkey: (b) =>
    onlyKeys(b, ['k', 'j', 's']) &&
    typeof b.k === 'string' &&
    /^[A-Za-z0-9_-]{87}$/.test(b.k) &&
    typeof b.j === 'string' &&
    /^[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/.test(b.j) &&
    typeof b.s === 'string' &&
    /^[A-Za-z0-9_-]{86}$/.test(b.s),
  moved: (b) =>
    onlyKeys(b, ['from', 'reveal', 'c']) &&
    typeof b.from === 'string' &&
    /^[0-9A-Za-z]{22}$/.test(b.from) &&
    BKEY_RE.test(b.reveal) &&
    BKEY_RE.test(b.c),
  relays: (b) =>
    onlyKeys(b, ['urls']) &&
    Array.isArray(b.urls) &&
    b.urls.length <= 10 &&
    b.urls.every(
      (u) => typeof u === 'string' && /^wss:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{1,5})?$/.test(u),
    ),
  // "Meet Alex": an introduction (one level). `secret` seeds the two friends' new private room.
  intro: (b) =>
    onlyKeys(b, ['iid', 'who', 'name', 'secret']) &&
    EID_RE.test(b.iid) &&
    /^[0-9A-Za-z]{22}$/.test(b.who) &&
    textOk(b.name, 32) &&
    /^[A-Za-z0-9_-]{43}$/.test(b.secret),
  // emoji '' = "show my initial again".
  profile: (b) =>
    onlyKeys(b, ['emoji', 'color']) &&
    (b.emoji === '' || emojiOk(b.emoji)) &&
    Number.isInteger(b.color) &&
    b.color >= 0 &&
    b.color < PALETTE_SIZE,
}

export const validBody = (kind, body) => Boolean(RULES[kind]?.(body))

// ---- Building our own posts ------------------------------------------------------------------

const post = (kind, body, now) => ({ id: randomBase64url(9), kind, ts: now, body })

// `on` (groups): the topic this reply belongs to.
export function makeReply(re, text, now, on) {
  const body = { re, text: typeof text === 'string' ? text.trim() : '' }
  if (on) body.on = on
  if (!body.text) throw new Error('Empty message')
  if (chars(body.text) > (on ? MAX_COMMENT : MAX_TEXT)) throw new Error('Message too long')
  return post('reply', body, now)
}

// An edit carries the whole new body of the original post's kind. `next` is the new text, or
// { title, text } for a group topic.
export function makeEdit(original, next, now) {
  let body
  if (original.kind === 'topic') {
    const title = typeof next?.title === 'string' ? next.title.trim() : ''
    const text = typeof next?.text === 'string' ? next.text.trim() : ''
    if (!title) throw new Error('Title needed')
    if (chars(title) > MAX_TITLE) throw new Error('Title too long')
    if (chars(text) > MAX_TOPIC_TEXT) throw new Error('Text too long')
    body = { title, text }
  } else {
    const clean = typeof next === 'string' ? next.trim() : ''
    const max = original.kind === 'comment' || original.body?.on ? MAX_COMMENT : MAX_TEXT
    if (!clean) throw new Error('Empty message')
    if (chars(clean) > max) throw new Error('Message too long')
    body = original.kind === 'text' ? clean : { ...original.body, text: clean }
  }
  return post('edit', { re: refOf(original), body }, now)
}

// A plan. `fields`: { title, start, end?, allDay?, tz, place?, link?, note?, cancelled? }; pass
// `eid` to edit an existing one (same author). Empty optional fields are left out.
export function makeEvent(fields, now, eid = randomBase64url(9)) {
  const body = { eid, title: (fields.title ?? '').trim(), start: fields.start, tz: fields.tz }
  if (!body.title) throw new Error('Title needed')
  if (fields.end !== undefined && fields.end !== null) body.end = fields.end
  if (fields.allDay) body.allDay = true
  for (const k of ['place', 'link', 'note']) {
    const v = typeof fields[k] === 'string' ? fields[k].trim() : ''
    if (v) body[k] = v
  }
  if (fields.cancelled) body.cancelled = true
  if (REPEATS.includes(fields.every)) body.every = fields.every
  if (!validBody('event', body)) throw new Error('Check the details')
  return post('event', body, now)
}

// My answers after setting one ('' clears it). Answers for events that are over can go.
export function makeRsvps(current, eventRef, answer, now) {
  const on = { ...(current ?? {}) }
  delete on[eventRef]
  if (answer) on[eventRef] = answer
  const keys = Object.keys(on)
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_RSVPS))) delete on[k]
  return post('rsvps', { on }, now)
}

// My ride for one date of a plan after a change. `mine`: my current body (or none).
// change: { drive: [way, seats] } | { seat: [way, driverId] } | { need: way } | { clear: way }.
// Doing one thing for a way replaces whatever I was doing for it.
export function makeRides(planRef, at, mine, change, now) {
  const body = { plan: planRef, at }
  const drive = { ...(mine?.drive ?? {}) }
  const seat = { ...(mine?.seat ?? {}) }
  let need = [...(mine?.need ?? [])]
  const way = change.drive?.[0] ?? change.seat?.[0] ?? change.need ?? change.clear
  if (!WAYS.includes(way)) throw new Error('There or back?')
  delete drive[way]
  delete seat[way]
  need = need.filter((w) => w !== way)
  if (change.drive) drive[way] = change.drive[1]
  if (change.seat) seat[way] = change.seat[1]
  if (change.need) need.push(way)
  if (Object.keys(drive).length) body.drive = drive
  if (Object.keys(seat).length) body.seat = seat
  if (need.length) body.need = need
  if (!validBody('rides', body)) throw new Error('Check the ride')
  return post('rides', body, now)
}

// A shared list (pass `lid` to rename or close an existing one). `kept`: a library, which the
// group keeps alive (set when it's made; renames keep it).
export const MAX_WRITERS = 64
export function makeList(
  title,
  now,
  lid = randomBase64url(9),
  closed = false,
  kept = false,
  { w = null, stay = false } = {},
) {
  const body = { lid, title: typeof title === 'string' ? title.trim() : '' }
  if (closed) body.closed = true
  if (kept) body.kept = true
  if (stay) body.stay = true
  if (w === 'me' || Array.isArray(w)) body.w = w
  if (!validBody('list', body)) throw new Error('Title needed')
  return post('list', body, now)
}

// My items post for a note (list) after a change. `mine`: my current { add, marks } (or none).
// change: { add: text } | { mark: [itemKey, state] } | { edit: [iid, text] } (my own lines only).
// A line starting with "[ ] " is a to-do (plain-text convention); others are plain lines.
export function makeItems(listRef, mine, change, now) {
  const add = [...(mine?.add ?? [])]
  const marks = { ...(mine?.marks ?? {}) }
  const fix = { ...(mine?.fix ?? {}) }
  if (change.fix) {
    const [key, raw] = change.fix
    const text = String(raw).trim()
    if (!text) throw new Error('Empty item')
    if (chars(text) > 200) throw new Error('Item too long')
    delete fix[key]
    fix[key] = [text, now]
    const keys = Object.keys(fix)
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_FIXES))) delete fix[k]
  }
  if (change.add !== undefined) {
    const text = String(change.add).trim()
    if (!text) throw new Error('Empty item')
    if (chars(text) > 200) throw new Error('Item too long')
    if (add.length >= MAX_ITEMS) throw new Error('List full')
    add.push([randomBase64url(9), text, now])
  }
  if (change.edit) {
    const [iid, raw] = change.edit
    const text = String(raw).trim()
    if (!text) throw new Error('Empty item')
    if (chars(text) > 200) throw new Error('Item too long')
    const i = add.findIndex(([id]) => id === iid)
    if (i < 0) throw new Error('Not yours')
    add[i] = [iid, text, add[i][2]]
  }
  if (change.mark) {
    const [key, state] = change.mark
    delete marks[key]
    marks[key] = [state, now]
  }
  // Keep the newest marks; drop marks for my own items I've removed long ago first.
  const keys = Object.keys(marks)
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_MARKS))) delete marks[k]
  return post(
    'items',
    { list: listRef, add, marks, ...(Object.keys(fix).length ? { fix } : {}) },
    now,
  )
}

// A note line: "[ ] text" is a to-do (checkbox), "# text" a heading (D7), anything else a
// plain line. Plain-text conventions, so older phones show them sensibly.
export const TODO_PREFIX = '[ ] '
export const HEADING_PREFIX = '# '
// Sub-items (2026-12-10): "- " after any to-do mark ("[ ] - Buy rods", "- Buy rods"). Older
// phones show a to-do or a dashed line, which reads fine.
export const SUB_PREFIX = '- '
export function lineOf(text) {
  if (!text.startsWith(TODO_PREFIX) && text.startsWith(HEADING_PREFIX) && text.length > 2)
    return { todo: false, heading: true, sub: false, body: text.slice(HEADING_PREFIX.length) }
  const todo = text.startsWith(TODO_PREFIX)
  const body = todo ? text.slice(TODO_PREFIX.length) : text
  const sub = body.startsWith(SUB_PREFIX) && body.trim().length > 1
  return { todo, heading: false, sub, body: sub ? body.slice(SUB_PREFIX.length) : body }
}

// Lines in their arranged order → as shown. One level of sub-items: a "- " line belongs to the
// nearest line above it in its section that isn't a heading or marked "- " itself (so a plain
// dashed list with nothing above stays a plain list). Parents carry their sub-items; in a List,
// done parents sink with theirs and done sub-items sink within their parent. Each line gets
// `parent` (key or null); parents get `subs: { done, total }`.
export function arrange(ordered, type) {
  const blocks = []
  let section = 0
  for (const it of ordered) {
    if (it.heading) section++
    const last = blocks.at(-1)
    if (it.sub && last && !last.head.heading && !last.marked && last.section === section) {
      last.kids.push({ ...it, parent: last.head.key })
      continue
    }
    const head = it.sub ? { ...it, sub: false, body: `${SUB_PREFIX}${it.body}` } : it
    blocks.push({ head: { ...head, parent: null }, kids: [], section, marked: it.sub })
  }
  if (type === 'list') {
    blocks.sort(
      (a, b) =>
        a.section - b.section ||
        Number(b.head.heading) - Number(a.head.heading) ||
        (a.head.state === 'done') - (b.head.state === 'done'),
    )
    for (const b of blocks) b.kids.sort((x, y) => (x.state === 'done') - (y.state === 'done'))
  }
  return blocks.flatMap((b) =>
    b.kids.length
      ? [
          {
            ...b.head,
            subs: { done: b.kids.filter((k) => k.state === 'done').length, total: b.kids.length },
          },
          ...b.kids,
        ]
      : [b.head],
  )
}

// After a drag: a parent takes its sub-items along and never lands inside another parent's
// sub-items. `items`: the lines as shown (arrange() output); `order`: keys as dropped.
export function settleOrder(items, order, moved) {
  const byKey = new Map(items.map((i) => [i.key, i]))
  const m = byKey.get(moved)
  if (!m || m.parent) return order // a sub-item goes where it's dropped
  const kids = items.filter((i) => i.parent === moved).map((i) => i.key)
  const without = order.filter((k) => !kids.includes(k))
  const rest = without.filter((k) => k !== moved)
  let at = without.indexOf(moved)
  while (at < rest.length && byKey.get(rest[at])?.parent) at++
  return [...rest.slice(0, at), moved, ...kids, ...rest.slice(at)]
}

// #tags in a line ("#welding"), lower-cased, without the "#". Not "# " headings.
export const TAG_RE = /(^|\s)#([\p{L}\p{N}_-]{1,30})(?=$|[\s.,;:!?)])/gu
export const tagsOf = (text) => [...text.matchAll(TAG_RE)].map((m) => m[2].toLowerCase())

// My ⭐ / due-date post for a note after setting one line's flags ({ star?, due? }; {} clears).
export function makeFlags(listRef, mine, itemKey, flags, now) {
  const on = { ...(mine?.on ?? {}) }
  delete on[itemKey]
  const f = {}
  if (flags.star) f.star = true
  if (flags.due) f.due = flags.due
  on[itemKey] = [f, now]
  const keys = Object.keys(on)
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_MARKS))) delete on[k]
  const body = { list: listRef, on }
  if (!validBody('iflags', body)) throw new Error('Check the date')
  return post('iflags', body, now)
}

// "YYYY-MM-DD" for a moment, in this phone's own calendar.
export function dayKey(ms) {
  const d = new Date(ms)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// Lines due today or earlier and not done (D7: they show in Now & today).
// `all`: lists() output. → [{ list, item }], most overdue first.
export function dueLines(all, today) {
  return all
    .flatMap((list) =>
      list.items
        .filter((it) => it.due && it.due <= today && it.state !== 'done' && !it.heading)
        .map((item) => ({ list, item })),
    )
    .sort((a, b) => (a.item.due < b.item.due ? -1 : a.item.due > b.item.due ? 1 : 0))
}

// Every list with its items as they now stand. Newest list version per author + lid; items are
// everyone's adds; each item's state is the newest mark by anyone (`open` if never marked).
// [{ key, author, title, ts, closed, items: [{ key, by, text, state }] }]
export function lists(posts, { members = null } = {}) {
  const ok = (id) => !members || members.includes(id)
  const headers = new Map()
  for (const p of posts) {
    if (p.kind !== 'list' || !ok(p.userId) || !validBody('list', p.body)) continue
    const key = `${p.userId}:${p.body.lid}`
    if (!headers.has(key) || p.ts > headers.get(key).ts) headers.set(key, p)
  }
  const itemPosts = new Map() // `${author}|${list}` -> newest items post
  for (const p of posts) {
    if (p.kind !== 'items' || !ok(p.userId) || !validBody('items', p.body)) continue
    const k = `${p.userId}|${p.body.list}`
    if (!itemPosts.has(k) || p.ts > itemPosts.get(k).ts) itemPosts.set(k, p)
  }
  // Who has taken on which line: each person's newest claims post per note.
  const claimPosts = new Map() // `${author}|${list}` -> post
  for (const p of posts) {
    if (p.kind !== 'claims' || !ok(p.userId) || !validBody('claims', p.body)) continue
    const k = `${p.userId}|${p.body.list}`
    if (!claimPosts.has(k) || p.ts > claimPosts.get(k).ts) claimPosts.set(k, p)
  }
  // ⭐ and due dates: each person's newest iflags post per note; per line, the newest wins.
  const flagPosts = []
  for (const p of posts) {
    if (p.kind === 'iflags' && ok(p.userId) && validBody('iflags', p.body)) flagPosts.push(p)
  }
  // Libraries: each keeper's newest copy. A library whose maker isn't here any more (or whose
  // header this phone no longer has) lives on under the title its keepers carry.
  const keepPosts = new Map() // `${keeper}|${list}` -> newest keep post
  for (const p of posts) {
    if (p.kind !== 'keep' || !ok(p.userId) || !validBody('keep', p.body)) continue
    const k = `${p.userId}|${p.body.list}`
    if (!keepPosts.has(k) || p.ts > keepPosts.get(k).ts) keepPosts.set(k, p)
  }
  for (const p of keepPosts.values()) {
    if (p.body.stop) continue
    const prev = headers.get(p.body.list)
    if (prev && !prev.synthetic) continue
    if (!prev || p.ts > prev.ts) {
      headers.set(p.body.list, {
        synthetic: true,
        userId: refAuthor(p.body.list),
        ts: p.ts,
        body: {
          lid: p.body.list.slice(23),
          title: p.body.title,
          ...(p.body.note ? { stay: true } : { kept: true }),
        },
      })
    }
  }
  // Notes shared here from elsewhere: only their maker's newest copy counts.
  const shares = new Map()
  for (const p of posts) {
    if (p.kind !== 'nshare' || !validBody('nshare', p.body)) continue
    if (!p.body.list.startsWith(`${p.userId}:`)) continue
    const prev = shares.get(p.body.list)
    if (!prev || p.ts > prev.ts) shares.set(p.body.list, p)
  }
  // A note's type (only its maker's counts) and its line order (anyone's newest counts).
  const types = new Map()
  const orders = new Map()
  for (const p of posts) {
    if (p.kind === 'ntype' && validBody('ntype', p.body)) {
      if (!p.body.list.startsWith(`${p.userId}:`)) continue
      const prev = types.get(p.body.list)
      if (!prev || p.ts > prev.ts) types.set(p.body.list, p)
    } else if (p.kind === 'norder' && ok(p.userId) && validBody('norder', p.body)) {
      if (!orders.has(p.body.list)) orders.set(p.body.list, [])
      orders.get(p.body.list).push(p)
    }
  }
  return [...headers.entries()]
    .map(([key, h]) => {
      // Who may write (2026-12-10): lines, ticks, order and ⭐/due from anyone else are ignored.
      const writers = h.body.w === 'me' ? [h.userId] : h.body.w ? [h.userId, ...h.body.w] : null
      const may = (id) => !writers || writers.includes(id)
      const mine = [...itemPosts.values()].filter((p) => p.body.list === key && may(p.userId))
      const marks = new Map()
      for (const p of mine) {
        for (const [k, [state, ts]] of Object.entries(p.body.marks)) {
          if (!marks.has(k) || ts > marks.get(k)[1]) marks.set(k, [state, ts])
        }
      }
      // Changes to lines: per line, the newest wins.
      const fixes = new Map()
      for (const p of mine) {
        for (const [k, [text, ts]] of Object.entries(p.body.fix ?? {})) {
          if (!fixes.has(k) || ts > fixes.get(k).ts) fixes.set(k, { text, ts, by: p.userId })
        }
      }
      const kept = h.body.kept === true
      // Kept alive by its people (2026-12-10: every new shared note), or a library.
      const held = kept || h.body.stay === true
      // A library (or a kept note): lines whose author's own copy isn't here come from its keepers; lines any
      // keeper saw removed stay removed.
      const keepers = []
      const gone = new Set()
      const copies = new Map()
      if (held) {
        const own = new Set(mine.map((p) => p.userId))
        const theirs = [...keepPosts.values()]
          .filter((p) => p.body.list === key)
          .sort((a, b) => a.ts - b.ts)
        for (const p of theirs) {
          if (!p.body.stop) keepers.push(p.userId)
          for (const g of p.body.gone ?? []) gone.add(g)
          for (const [by, iid, text, at] of p.body.lines) {
            if (own.has(by) || !may(by)) continue
            copies.set(`${by}.${iid}`, { key: `${by}.${iid}`, by, text, at, keptCopy: true })
          }
        }
      }
      const shared = shares.get(key)
      const sharedLines = (shared?.body.lines ?? []).map(([k, text, done], i) => ({
        key: k,
        by: k.split('.')[0],
        text,
        at: i,
        state: done ? 'done' : 'open',
      }))
      const items = mine
        .flatMap((p) =>
          p.body.add.map(([iid, text, at]) => ({
            key: `${p.userId}.${iid}`,
            by: p.userId,
            text,
            at, // when it was added: the list keeps that order
          })),
        )
        .concat([...copies.values()])
        .concat(sharedLines)
        .map((it) => {
          const f = fixes.get(it.key)
          return {
            ...it,
            ...(f ? { text: f.text, fixed: true, editedBy: f.by === it.by ? null : f.by } : {}),
            state: it.state ?? marks.get(it.key)?.[0] ?? 'open',
          }
        })
        .filter((it) => it.state !== 'gone' && !gone.has(it.key))
        .sort((a, b) => a.at - b.at || (a.key < b.key ? -1 : 1))
      const takers = new Map() // itemKey -> [userId] in the order they claimed it
      for (const p of claimPosts.values()) {
        if (p.body.list !== key) continue
        for (const [k, at] of Object.entries(p.body.on)) {
          if (!takers.has(k)) takers.set(k, [])
          takers.get(k).push([at, p.userId])
        }
      }
      const flags = new Map()
      for (const p of flagPosts) {
        if (p.body.list !== key || !may(p.userId)) continue
        for (const [k, [f, ts]] of Object.entries(p.body.on)) {
          if (!flags.has(k) || ts > flags.get(k)[1]) flags.set(k, [f, ts])
        }
      }
      const lines = items.map((it) => ({
        ...it,
        ...lineOf(it.text),
        star: Boolean(flags.get(it.key)?.[0].star),
        due: flags.get(it.key)?.[0].due ?? null,
        claimedBy: (takers.get(it.key) ?? []).sort((a, b) => a[0] - b[0]).map(([, id]) => id),
        claimedAt: Math.min(...(takers.get(it.key) ?? []).map(([at]) => at)), // Infinity: nobody
      }))
      // Older notes have no type: a List if every line (headings aside) is a to-do.
      const type =
        shared?.body.type ??
        types.get(key)?.body.type ??
        (lines.some((it) => it.todo) && lines.every((it) => it.todo || it.heading)
          ? 'list'
          : 'text')
      // Arranged lines first (as last arranged), then newer ones as added. In a List, done lines
      // sink to the bottom.
      const order = (orders.get(key) ?? [])
        .filter((p) => may(p.userId))
        .reduce((a, p) => (!a || p.ts > a.ts || (p.ts === a.ts && p.id > a.id) ? p : a), null)
      const rank = new Map((order?.body.order ?? []).map((k, i) => [k, i]))
      const pos = (it) => rank.get(it.key) ?? rank.size + lines.indexOf(it)
      // Done lines sink within their heading's section, not past the next heading; sub-items
      // stay with their parent (arrange).
      const ordered = arrange(
        [...lines].sort((a, b) => pos(a) - pos(b)),
        type,
      )
      return {
        key,
        author: h.userId,
        title: h.body.title,
        ts: h.ts,
        closed: Boolean(h.body.closed),
        type,
        items: ordered,
        w: shared ? 'me' : (h.body.w ?? null), // as set: null (everyone), 'me' or the people chosen
        // null: everyone here may write. A shared copy: nobody here (it changes where it lives).
        writers: shared ? [] : writers,
        ...(shared ? { mirror: true } : {}),
        ...(h.body.stay ? { stay: true } : {}),
        ...(held
          ? {
              ...(kept ? { kept: true } : {}),
              keepers,
              // When each author last refreshed their own lines here (who's still around).
              fresh: Object.fromEntries(mine.map((p) => [p.userId, p.ts])),
              // Lines removed: marked gone by someone, or remembered by a keeper.
              gone: [
                ...new Set([
                  ...gone,
                  ...[...marks].filter(([, [st]]) => st === 'gone').map(([k]) => k),
                ]),
              ],
            }
          : {}),
      }
    })
    .filter((l) => !l.closed)
    .sort((a, b) => b.ts - a.ts)
}

// ---- Libraries: notes a group keeps alive (2026-12-08) ------------------------------------------
//
// Everyone who makes or adds to a library agrees the group keeps their lines, even after they
// leave. Phones that keep it ("keepers") store it outside message retention and, every few days,
// re-issue the lines of people who aren't around (left, or quiet for a week) in a `keep` post of
// their own. So a library lives as long as any keeper does.

const MAX_SNAPSHOT_LINES = 2000

// A small, stable number per keeper and line, so different keepers pick different lines.
function spread(me, line) {
  let h = 0x811c9dc5
  for (const ch of `${me}|${line[0]}.${line[1]}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193)
  return h >>> 0
}

// What a keeper keeps and carries. `list`: lists() output for one library; `snap`: what this
// phone kept before ({ title, lines: [[by, iid, text, at]], gone: [keys] }) or null.
// → { snap, body }: the new snapshot, and the body of this phone's keep post.
export function keepPlan(list, snap, me, now) {
  const gone = [...new Set([...(snap?.gone ?? []), ...(list.gone ?? [])])].slice(-MAX_KEEP_GONE)
  const lines = new Map()
  for (const line of snap?.lines ?? []) lines.set(`${line[0]}.${line[1]}`, line)
  for (const it of list.items) {
    const [by, iid] = it.key.split('.')
    lines.set(it.key, [by, iid, it.text, it.at])
  }
  for (const k of gone) lines.delete(k)
  const all = [...lines.values()].sort((a, b) => a[3] - b[3]).slice(-MAX_SNAPSHOT_LINES)
  const around = (by) => list.fresh?.[by] !== undefined && now - list.fresh[by] < KEEP_FRESH_MS
  const carry = all.filter(([by]) => !around(by))
  const pick =
    carry.length <= MAX_KEEP_LINES
      ? carry
      : [...carry]
          .sort((a, b) => spread(me, a) - spread(me, b))
          .slice(0, MAX_KEEP_LINES)
          .sort((a, b) => a[3] - b[3])
  const body = { list: list.key, title: list.title, lines: pick }
  if (gone.length) body.gone = gone
  if (list.stay && !list.kept) body.note = true
  return { snap: { title: list.title, lines: all, gone }, body }
}

export function makeKeep(body, now) {
  if (!validBody('keep', body)) throw new Error('Bad keep')
  return post('keep', body, now)
}

// One of my notes, as it is where it lives, for another chat or group (read only there).
export function makeNoteShare(body, now) {
  if (!validBody('nshare', body)) throw new Error('Bad share')
  return post('nshare', body, now)
}

// This phone stops keeping a library.
export const makeKeepStop = (listRef, title, now) =>
  makeKeep({ list: listRef, title, lines: [], stop: true }, now)

// "Find a day": `opts` = start times (all-day: each day's midnight in `tz`). Pass `fid` to update
// (close it, or record the day chosen).
export function makeFindDay(fields, now, fid = randomBase64url(9)) {
  const body = {
    fid,
    title: typeof fields.title === 'string' ? fields.title.trim() : '',
    opts: [...new Set(fields.opts)].sort((a, b) => a - b),
    allDay: Boolean(fields.allDay),
    tz: fields.tz,
  }
  if (fields.closed) body.closed = true
  if (fields.chosen !== undefined) body.chosen = fields.chosen
  if (!body.title) throw new Error('Title needed')
  if (body.opts.length < 2) throw new Error('Two options needed')
  if (!validBody('fday', body)) throw new Error('Check the details')
  return post('fday', body, now)
}

// My answers after answering one option ('' clears it).
export function makeAvailability(find, mine, at, answer, now) {
  const on = { ...(mine ?? {}) }
  delete on[String(at)]
  if (answer) on[String(at)] = answer
  return post('favail', { find, on }, now)
}

// Every "Find a day" with everyone's answers: options in date order, plus `best` (most yes, then
// maybe, then earliest; null until someone says yes or maybe). Newest version per author + fid.
export function findDays(posts, { me, members = null } = {}) {
  const ok = (id) => !members || members.includes(id)
  const latest = new Map()
  for (const p of posts) {
    if (p.kind !== 'fday' || !ok(p.userId) || !validBody('fday', p.body)) continue
    const key = `${p.userId}:${p.body.fid}`
    if (!latest.has(key) || p.ts > latest.get(key).ts) latest.set(key, p)
  }
  const answers = new Map() // find key -> Map userId -> on
  for (const p of latestKeyed(posts, 'favail', ok).values()) {
    if (!answers.has(p.body.find)) answers.set(p.body.find, new Map())
    answers.get(p.body.find).set(p.userId, p.body.on)
  }
  return [...latest.entries()]
    .map(([key, p]) => {
      const byUser = answers.get(key) ?? new Map()
      const opts = p.body.opts.map((at) => {
        const who = { yes: [], maybe: [], no: [] }
        for (const [userId, on] of byUser) if (on[String(at)]) who[on[String(at)]].push(userId)
        return { at, ...who, mine: byUser.get(me)?.[String(at)] ?? '' }
      })
      const score = (o) => o.yes.length * 2 + o.maybe.length
      const best = opts.reduce((b, o) => (score(o) > (b ? score(b) : 0) ? o : b), null)
      return {
        key,
        author: p.userId,
        ts: p.ts,
        title: p.body.title,
        allDay: p.body.allDay,
        tz: p.body.tz,
        closed: Boolean(p.body.closed),
        chosen: p.body.chosen ?? null,
        opts,
        best: best ? best.at : null,
        answered: byUser.size,
      }
    })
    .sort((a, b) => b.ts - a.ts)
}

// The "Find a day" a plan came from (D13: one plan, from finding a day to who's driving): same
// organiser, and the day they chose is the plan's (first) date. → find or null.
export function findOfPlan(finds, plan) {
  const start = plan.seriesStart ?? plan.start
  return (
    finds.find((f) => f.author === plan.author && f.chosen !== null && f.chosen === start) ?? null
  )
}

// The plan a decided "Find a day" became (the reverse of findOfPlan). → plan or null.
export function planOfFind(planList, find) {
  if (find.chosen === null) return null
  return planList.find((e) => e.author === find.author && e.start === find.chosen) ?? null
}

// A chip-in: `goal` in cents, `cur` an ISO 4217 code (optional). Pass `cid` to update or close.
export function makeChipIn(fields, now, cid = randomBase64url(9)) {
  const body = {
    cid,
    title: typeof fields.title === 'string' ? fields.title.trim() : '',
    goal: fields.goal,
  }
  if (fields.cur) body.cur = fields.cur
  if (fields.closed) body.closed = true
  if (!body.title) throw new Error('Title needed')
  if (!validBody('chip', body)) throw new Error('Check the amount')
  return post('chip', body, now)
}

export const makePledge = (chip, amount, paid, now) =>
  post('pledge', { chip, amount, paid: Boolean(paid) }, now)

// Every chip-in with everyone's pledges (biggest first), totals and mine.
export function chipIns(posts, { me, members = null } = {}) {
  const ok = (id) => !members || members.includes(id)
  const latest = new Map()
  for (const p of posts) {
    if (p.kind !== 'chip' || !ok(p.userId) || !validBody('chip', p.body)) continue
    const key = `${p.userId}:${p.body.cid}`
    if (!latest.has(key) || p.ts > latest.get(key).ts) latest.set(key, p)
  }
  const byChip = new Map()
  for (const p of latestKeyed(posts, 'pledge', ok).values()) {
    if (!byChip.has(p.body.chip)) byChip.set(p.body.chip, [])
    byChip.get(p.body.chip).push({ userId: p.userId, amount: p.body.amount, paid: p.body.paid })
  }
  return [...latest.entries()]
    .map(([key, p]) => {
      const pledges = (byChip.get(key) ?? [])
        .filter((x) => x.amount > 0)
        .sort((a, b) => b.amount - a.amount)
      return {
        key,
        author: p.userId,
        ts: p.ts,
        title: p.body.title,
        goal: p.body.goal,
        cur: p.body.cur ?? '',
        closed: Boolean(p.body.closed),
        pledges,
        total: pledges.reduce((n, x) => n + x.amount, 0),
        paid: pledges.filter((x) => x.paid).reduce((n, x) => n + x.amount, 0),
        mine: pledges.find((x) => x.userId === me) ?? null,
      }
    })
    .sort((a, b) => b.ts - a.ts)
}

// A winner draw (pass `did` to move it on: { phase, who?, skip? }).
export function makeDraw(fields, now, did = randomBase64url(9)) {
  const opts = (fields.opts ?? []).map((o) => String(o).trim()).filter(Boolean)
  const body = {
    did,
    title: typeof fields.title === 'string' ? fields.title.trim() : '',
    opts: [...new Set(opts)],
    pick: fields.pick ?? 1,
    phase: fields.phase ?? 'open',
  }
  if (fields.who) body.who = [...new Set(fields.who)]
  if (fields.skip?.length) body.skip = [...new Set(fields.skip)]
  if (!body.title) throw new Error('Title needed')
  if (body.opts.length < 2) throw new Error('Two options needed')
  if (!validBody('draw', body)) throw new Error('Check the details')
  return post('draw', body, now)
}
export const makeDrawCommit = (draw, c, now) => post('dcommit', { draw, c }, now)
export const makeDrawReveal = (draw, r, now) => post('dreveal', { draw, r }, now)
export function makeNamesDraw(fields, now, did = randomBase64url(9)) {
  const body = {
    did,
    title: typeof fields.title === 'string' ? fields.title.trim() : '',
    people: fields.people,
    sealed: fields.sealed,
  }
  const note = typeof fields.note === 'string' ? fields.note.trim() : ''
  if (note) body.note = note
  if (!body.title) throw new Error('Title needed')
  if (!validBody('dnames', body)) throw new Error('Check the details')
  return post('dnames', body, now)
}

// Every draw here: winner draws with everyone's fingerprints and reveals (only reveals that match
// a fingerprint count), and name draws. Results are worked out by the caller (draws.js, async).
export function draws(posts, { members = null } = {}) {
  const ok = (id) => !members || members.includes(id)
  const latest = new Map()
  for (const p of posts) {
    if ((p.kind !== 'draw' && p.kind !== 'dnames') || !ok(p.userId)) continue
    if (!validBody(p.kind, p.body)) continue
    const key = `${p.userId}:${p.body.did}`
    if (!latest.has(key) || p.ts > latest.get(key).ts) latest.set(key, p)
  }
  const commits = new Map() // draw key -> Map userId -> c
  for (const p of latestKeyed(posts, 'dcommit', ok).values()) {
    if (!commits.has(p.body.draw)) commits.set(p.body.draw, new Map())
    commits.get(p.body.draw).set(p.userId, p.body.c)
  }
  const reveals = new Map() // draw key -> Map userId -> r
  for (const p of latestKeyed(posts, 'dreveal', ok).values()) {
    if (!reveals.has(p.body.draw)) reveals.set(p.body.draw, new Map())
    reveals.get(p.body.draw).set(p.userId, p.body.r)
  }
  return [...latest.entries()]
    .map(([key, p]) =>
      p.kind === 'dnames'
        ? {
            key,
            kind: 'names',
            author: p.userId,
            ts: p.ts,
            title: p.body.title,
            note: p.body.note ?? '',
            people: p.body.people,
            sealed: p.body.sealed,
          }
        : {
            key,
            kind: 'winner',
            author: p.userId,
            ts: p.ts,
            title: p.body.title,
            opts: p.body.opts,
            pick: p.body.pick,
            phase: p.body.phase,
            who: p.body.who ?? [],
            skip: p.body.skip ?? [],
            commits: commits.get(key) ?? new Map(),
            reveals: reveals.get(key) ?? new Map(),
          },
    )
    .sort((a, b) => b.ts - a.ts)
}

// Surprise spaces in a group: [{ for, kid, until, author, keys: Map userId -> sealed key (from
// everyone who shared it), revealed: key | null }], oldest first. Only members count.
export function surpriseSpaces(posts, { members = null } = {}) {
  const ok = (id) => !members || members.includes(id)
  const spaces = new Map()
  for (const p of [...posts].sort((a, b) => a.ts - b.ts)) {
    if (!ok(p.userId) || (p.kind !== 'skeys' && p.kind !== 'skey')) continue
    if (!validBody(p.kind, p.body)) continue
    const id = `${p.body.for}.${p.body.kid}`
    if (p.kind === 'skeys') {
      if (p.userId === p.body.for) continue // nobody makes or shares a surprise for themselves
      if (!spaces.has(id)) {
        spaces.set(id, {
          for: p.body.for,
          kid: p.body.kid,
          until: p.body.until,
          author: p.userId,
          ts: p.ts,
          keys: new Map(),
          revealed: null,
        })
      }
      for (const [userId, x] of Object.entries(p.body.keys)) {
        if (!spaces.get(id).keys.has(userId)) spaces.get(id).keys.set(userId, x)
      }
    } else if (spaces.has(id)) {
      spaces.get(id).revealed = p.body.key
    }
  }
  return [...spaces.values()]
}

export const makeSurpriseKeys = (fields, now) =>
  post('skeys', { for: fields.for, kid: fields.kid, until: fields.until, keys: fields.keys }, now)
export const makeIam = (name, now) => post('iam', { name }, now)
export const makePin = (on, what, pinned, now) => post('pin', { on, what, pinned }, now)
export const makeCapsule = (fields, now) => post('capsule', fields, now)
export const makeCapsulePiece = (cap, x, y, now) => post('cpiece', { cap, x, y }, now)
export const makeMyCapsule = (fields, now) => post('mycapsule', fields, now)

// Time capsules here, with the pieces released so far. Newest version per author + cid.
export function capsules(posts, { members = null } = {}) {
  const ok = (id) => !members || members.includes(id)
  const latest = new Map()
  const released = new Map() // capsule ref -> Map x -> y
  for (const p of posts) {
    if (!ok(p.userId)) continue
    if ((p.kind === 'capsule' || p.kind === 'mycapsule') && validBody(p.kind, p.body)) {
      const key = `${p.userId}:${p.body.cid}`
      if (!latest.has(key) || p.ts > latest.get(key).ts) latest.set(key, p)
    } else if (p.kind === 'cpiece' && validBody('cpiece', p.body)) {
      if (!released.has(p.body.cap)) released.set(p.body.cap, new Map())
      released.get(p.body.cap).set(p.body.x, p.body.y)
    }
  }
  return [...latest.entries()]
    .map(([key, p]) => ({
      key,
      kind: p.kind,
      author: p.userId,
      ts: p.ts,
      ...p.body,
      released: [...(released.get(key) ?? new Map())].map(([x, y]) => ({ x, y })),
    }))
    .sort((a, b) => a.opens - b.opens)
}
export const MAX_PINS = 3

// What's pinned in a group: the newest pin/unpin per item from any member; newest pins first.
export function pins(posts, { members = null } = {}) {
  const latest = new Map()
  for (const p of posts) {
    if (p.kind !== 'pin' || (members && !members.includes(p.userId))) continue
    if (!validBody('pin', p.body)) continue
    const prev = latest.get(p.body.on)
    if (!prev || p.ts > prev.ts || (p.ts === prev.ts && p.id > prev.id)) latest.set(p.body.on, p)
  }
  return [...latest.values()]
    .filter((p) => p.body.pinned)
    .sort((a, b) => b.ts - a.ts)
    .slice(0, MAX_PINS)
    .map((p) => ({ on: p.body.on, what: p.body.what, by: p.userId, ts: p.ts }))
}

export const makePresent = (sid, ids, now) => post('present', { sid, ids: [...new Set(ids)] }, now)
export const makeSurpriseReveal = (forId, kid, key, now) =>
  post('skey', { for: forId, kid, key }, now)
export const makeSealed = (forId, kid, sealed, tag, now) =>
  post('sealed', { for: forId, kid, ...sealed, ...(tag ? { tag } : {}) }, now)

// Newest post of a keyed one-per-person kind, per author + key: Map "<userId>|<key>" -> post.
function latestKeyed(posts, kind, ok) {
  const out = new Map()
  for (const p of posts) {
    if (p.kind !== kind || !ok(p.userId) || !validBody(kind, p.body)) continue
    const k = `${p.userId}|${KEYED_SINGLES[kind](p.body)}`
    if (!out.has(k) || p.ts > out.get(k).ts) out.set(k, p)
  }
  return out
}

// "I'll take this one" (or let it go): my claims in one note after the change.
export function makeClaims(list, mine, itemKey, take, now) {
  const on = { ...(mine ?? {}) }
  if (take) on[itemKey] = now
  else delete on[itemKey]
  const keys = Object.keys(on)
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_MARKS))) delete on[k]
  return post('claims', { list, on }, now)
}

// A note's type (Text or List) and its line order.
export const makeNoteType = (list, type, now) => post('ntype', { list, type }, now)
export const makeNoteOrder = (list, order, now) =>
  post('norder', { list, order: [...new Set(order)].slice(0, MAX_ORDER) }, now)

// A poll. `fields`: { q, opts, multi, open, closes, when? }; `ring`: the members' ballot keys now.
export function makePoll(fields, ring, now, pid = randomBase64url(9)) {
  const opts = (fields.opts ?? []).map((o) => String(o).trim()).filter(Boolean)
  const body = {
    pid,
    q: typeof fields.q === 'string' ? fields.q.trim() : '',
    opts: [...new Set(opts)],
    multi: Boolean(fields.multi),
    open: Boolean(fields.open),
    closes: fields.closes,
    ring: [...new Set(ring)].sort(),
  }
  if (fields.when) body.when = true
  if (!body.q) throw new Error('Question needed')
  if (body.opts.length < 2) throw new Error('Two options needed')
  if (body.ring.length < 2) throw new Error('Not enough voters')
  if (!validBody('poll', body)) throw new Error('Check the details')
  return post('poll', body, now)
}

export function makeAddedOption(pollRef, mine, text, now) {
  const clean = typeof text === 'string' ? text.trim() : ''
  if (!clean) throw new Error('Empty option')
  const opts = [...(mine?.opts ?? []), [randomBase64url(9), clean]]
  if (opts.length > MAX_POLL_OPTS) throw new Error('Too many options')
  return post('popts', { poll: pollRef, opts }, now)
}

export const makeBallotKeyPost = (pub, now) => post('bkey', { pub }, now)
export const makeRelays = (urls, now) =>
  post('relays', { urls: [...new Set(urls)].slice(0, 10) }, now)

// Moving phones in a group: publish a commitment ahead of time; after a restore, the reveal
// (and the new phone's own fresh commitment).
export const makeMoveCommit = (c, now) => post('mvc', { c }, now)
export const makePostKey = (k, proof, now) => post('pkey', { k, j: proof.j, s: proof.s }, now)
export const makeMoved = (from, reveal, c, now) => post('moved', { from, reveal, c }, now)

// Members' newest move commitments from what we've seen: Map userId -> c.
export const moveCommits = (posts) =>
  new Map([...latestPerAuthor(posts, 'mvc')].map(([id, p]) => [id, p.body.c]))

// Relays friends recommend that I don't use yet: the most-recommended first (ties: name).
export function recommendedRelays(postsByFriend, builtIn, max) {
  const votes = new Map()
  for (const posts of postsByFriend) {
    const mine = [...latestPerAuthor(posts, 'relays').values()]
    for (const p of mine)
      for (const u of new Set(p.body.urls))
        if (!builtIn.includes(u)) votes.set(u, (votes.get(u) ?? 0) + 1)
  }
  return [...votes]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, max)
    .map(([u]) => u)
}

// The same introduction goes to both friends: same iid and secret, each told about the other.
export function makeIntros(a, b, now) {
  const iid = randomBase64url(9)
  const secret = randomBase64url(32)
  return {
    toA: post('intro', { iid, who: b.userId, name: b.name, secret }, now),
    toB: post('intro', { iid, who: a.userId, name: a.name, secret }, now),
  }
}

// Members' ballot keys: Map userId -> pub (newest per member).
export function ballotKeys(posts, members = null) {
  const out = new Map()
  for (const [userId, p] of latestPerAuthor(posts, 'bkey')) {
    if (!members || members.includes(userId)) out.set(userId, p.body.pub)
  }
  return out
}

// Every poll as it now stands, newest first:
// [{ key, author, q, options: [{ key, text, by }], multi, open, closes, closed, ring, when }]
// Option keys: the creator's are "0".."9"; added ones "<adderUserId>.<oid>".
export function polls(posts, { members = null, now }) {
  const ok = (id) => !members || members.includes(id)
  const latest = new Map()
  for (const p of posts) {
    if (p.kind !== 'poll' || !ok(p.userId) || !validBody('poll', p.body)) continue
    const key = `${p.userId}:${p.body.pid}`
    if (!latest.has(key) || p.ts > latest.get(key).ts) latest.set(key, p)
  }
  const added = new Map() // pollRef -> [{ key, text, by, ts }]
  const newestAdds = new Map()
  for (const p of posts) {
    if (p.kind !== 'popts' || !ok(p.userId) || !validBody('popts', p.body)) continue
    const k = `${p.userId}|${p.body.poll}`
    if (!newestAdds.has(k) || p.ts > newestAdds.get(k).ts) newestAdds.set(k, p)
  }
  for (const p of newestAdds.values()) {
    const list = added.get(p.body.poll) ?? []
    for (const [oid, text] of p.body.opts)
      list.push({ key: `${p.userId}.${oid}`, text, by: p.userId, ts: p.ts })
    added.set(p.body.poll, list)
  }
  return [...latest.entries()]
    .map(([key, p]) => {
      const own = p.body.opts.map((text, i) => ({ key: String(i), text, by: p.userId }))
      const extra = p.body.open
        ? (added.get(key) ?? [])
            .sort((a, b) => a.ts - b.ts)
            .slice(0, MAX_ADDED_OPTS)
            .map((o) => ({ key: o.key, text: o.text, by: o.by }))
        : []
      return {
        key,
        author: p.userId,
        ts: p.ts,
        q: p.body.q,
        options: [...own, ...extra],
        multi: p.body.multi,
        open: p.body.open,
        closes: p.body.closes,
        closed: now >= p.body.closes,
        ring: p.body.ring,
        when: Boolean(p.body.when),
      }
    })
    .sort((a, b) => b.ts - a.ts)
}

// "@Sam" in a group: sent next to the post that mentions them.
export const makeMention = (target, who, now) =>
  post('mention', { re: refOf(target), who: [...new Set(who)].slice(0, MAX_MENTIONS) }, now)

export const makeUnsend = (target, now) => post('unsend', { re: refOf(target) }, now)

// Our reactions after setting (or, with emoji '', clearing) one. Oldest dropped past the cap.
export function makeReacts(current, ref, emoji, now) {
  const on = { ...(current ?? {}) }
  delete on[ref]
  if (emoji) on[ref] = emoji
  const keys = Object.keys(on)
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_REACTS))) delete on[k]
  return post('reacts', { on }, now)
}

export const makeProfile = (emoji, color, now) => post('profile', { emoji, color }, now)

// ---- Reading a conversation ------------------------------------------------------------------

// Newest valid post of a one-per-person kind, per author: Map userId -> post.
export function latestPerAuthor(posts, kind) {
  const best = new Map()
  for (const p of posts) {
    if (p.kind !== kind || !validBody(kind, p.body)) continue
    const prev = best.get(p.userId)
    if (!prev || p.ts > prev.ts || (p.ts === prev.ts && p.id > prev.id)) best.set(p.userId, p)
  }
  return best
}

// Refs their own authors have unsent.
export function unsentRefs(posts) {
  const gone = new Set()
  for (const p of posts) {
    if (p.kind === 'unsend' && validBody('unsend', p.body) && refAuthor(p.body.re) === p.userId) {
      gone.add(p.body.re)
    }
  }
  return gone
}

// Edits and unsends applied: the posts as they now stand. Unsent posts (and edits/unsends that
// aren't by the original author) are dropped; an edited post gets the newest edit's body and
// `edited: true`. `validFor(kind, body)` checks bodies of kinds kinds.js doesn't own (a group
// topic or comment, via forum.js). Posts of kinds kinds.js owns that break its rules are dropped.
export function applyChanges(posts, { validFor = validBody } = {}) {
  const ok = (p) => (RULES[p.kind] ? validBody(p.kind, p.body) : true)
  const clean = posts.filter(ok)
  const gone = unsentRefs(clean)
  const byRef = new Map(clean.map((p) => [refOf(p), p]))
  const edits = new Map()
  for (const p of clean) {
    if (p.kind !== 'edit') continue
    const { re, body } = p.body
    const original = byRef.get(re)
    if (!original || refAuthor(re) !== p.userId) continue
    const bodyOk = RULES[original.kind]
      ? validBody(original.kind, body)
      : validFor(original.kind, body)
    if (!bodyOk) continue
    // A reply or comment can't be moved to another message or topic by editing it.
    if (isObj(original.body) && (body.re !== original.body.re || body.on !== original.body.on))
      continue
    const prev = edits.get(re)
    if (!prev || p.ts > prev.ts) edits.set(re, { body, ts: p.ts })
  }
  return clean
    .filter((p) => !gone.has(refOf(p)) && !['edit', 'unsend'].includes(p.kind))
    .map((p) => {
      const e = edits.get(refOf(p))
      return e ? { ...p, body: e.body, edited: true } : p
    })
}

// Reactions per ref, from each person's newest 'reacts': Map ref -> [{ emoji, count, mine }].
export function reactionsFor(posts, me) {
  const byRef = new Map() // ref -> Map emoji -> Set userId
  for (const [userId, r] of latestPerAuthor(posts, 'reacts')) {
    for (const [ref, emoji] of Object.entries(r.body.on)) {
      if (!byRef.has(ref)) byRef.set(ref, new Map())
      const byEmoji = byRef.get(ref)
      if (!byEmoji.has(emoji)) byEmoji.set(emoji, new Set())
      byEmoji.get(emoji).add(userId)
    }
  }
  const out = new Map()
  for (const [ref, byEmoji] of byRef) {
    out.set(
      ref,
      [...byEmoji].map(([emoji, who]) => ({ emoji, count: who.size, mine: who.has(me) })),
    )
  }
  return out
}

// Refs of posts that mention `me` (by a member, newer than `since`).
export function mentionsOf(posts, me, { since = 0, members = null } = {}) {
  const refs = []
  for (const p of posts) {
    if (p.kind !== 'mention' || p.ts <= since || !validBody('mention', p.body)) continue
    if (members && !members.includes(p.userId)) continue
    if (refAuthor(p.body.re) === p.userId && p.body.who.includes(me)) refs.push(p.body.re)
  }
  return refs
}

// ---- Plans (events) --------------------------------------------------------------------------

const HOUR = 60 * 60 * 1000
// When a plan is over: its end, else 3 h after start, or the end of an all-day day.
export const eventEnd = (e) => e.end ?? e.start + (e.allDay ? 24 * HOUR : 3 * HOUR)

// The current version of every plan, with everyone's answers, soonest first.
// [{ key, author, ts, ...body, answers: { yes: [userId], maybe: [...], no: [...] }, mine }]
// `members`: only count posts and answers from these people (groups).
export function plans(posts, { me, members = null }) {
  const ok = (id) => !members || members.includes(id)
  const latest = new Map()
  for (const p of posts) {
    if (p.kind !== 'event' || !ok(p.userId) || !validBody('event', p.body)) continue
    const key = `${p.userId}:${p.body.eid}`
    const prev = latest.get(key)
    if (!prev || p.ts > prev.ts) latest.set(key, p)
  }
  const answers = new Map()
  for (const [userId, r] of latestPerAuthor(posts, 'rsvps')) {
    if (!ok(userId)) continue
    for (const [ref, a] of Object.entries(r.body.on)) {
      if (!answers.has(ref)) answers.set(ref, new Map())
      answers.get(ref).set(userId, a)
    }
  }
  return [...latest.entries()]
    .map(([key, p]) => {
      const byUser = answers.get(key) ?? new Map()
      const list = (a) => [...byUser].filter(([, x]) => x === a).map(([id]) => id)
      return {
        key,
        author: p.userId,
        ts: p.ts,
        ...p.body,
        answers: { yes: list('yes'), maybe: list('maybe'), no: list('no') },
        mine: byUser.get(me) ?? '',
      }
    })
    .sort((a, b) => a.start - b.start || (a.key < b.key ? -1 : 1))
}

// Rides for one date of a plan (D8), from everyone's newest `rides` post for that date.
// `plan`: from plans()/occurrence(). Someone who answered "Can't" drives and rides nobody;
// seats go first come, first served; whoever doesn't fit (or whose driver dropped out) needs a
// seat again. A one-off plan's rides count whatever its date, so moving it keeps them.
// → { there: { cars: [{ driver, seats, riders }], need: [id] }, back: {…}, mine }
export function ridesFor(posts, plan, { me, members = null } = {}) {
  const ok = (id) => !members || members.includes(id)
  const out = { there: { cars: [], need: [] }, back: { cars: [], need: [] }, mine: null }
  if (!plan || plan.cancelled) return out
  const cant = new Set(plan.answers?.no ?? [])
  const latest = new Map()
  for (const p of posts) {
    if (p.kind !== 'rides' || !ok(p.userId) || !validBody('rides', p.body)) continue
    if (p.body.plan !== plan.key || (plan.every && p.body.at !== plan.start)) continue
    const prev = latest.get(p.userId)
    if (!prev || p.ts > prev.ts) latest.set(p.userId, p)
  }
  out.mine = latest.get(me)?.body ?? null
  const going = [...latest.values()].filter((p) => !cant.has(p.userId))
  for (const w of WAYS) {
    const cars = going
      .filter((p) => p.body.drive?.[w])
      .sort((a, b) => a.ts - b.ts || (a.userId < b.userId ? -1 : 1))
      .map((p) => ({ driver: p.userId, seats: p.body.drive[w], riders: [] }))
    const byDriver = new Map(cars.map((c) => [c.driver, c]))
    const need = []
    const riders = going
      .filter((p) => p.body.seat?.[w] || p.body.need?.includes(w))
      .sort((a, b) => a.ts - b.ts || (a.userId < b.userId ? -1 : 1))
    for (const p of riders) {
      const car = byDriver.get(p.body.seat?.[w])
      if (car && car.driver !== p.userId && car.riders.length < car.seats) car.riders.push(p.userId)
      else need.push(p.userId)
    }
    out[w] = { cars, need }
  }
  return out
}

// "Up next to drive" on a repeating plan: someone going who hasn't driven lately. `lastDrove`:
// Map userId -> when they last drove for this plan (as far as this phone has seen). Never a
// count: who drove how often is nobody's ledger (D8, principle 8). → userId or null.
export function upNext(going, lastDrove, drivingNow = []) {
  const free = going.filter((id) => !drivingNow.includes(id))
  if (!free.length) return null
  return [...free].sort(
    (a, b) => (lastDrove.get(a) ?? 0) - (lastDrove.get(b) ?? 0) || (a < b ? -1 : 1),
  )[0]
}

// Who last drove for a plan, by date, from the `rides` posts this phone has.
export function lastDroveFor(posts, planKey) {
  const out = new Map()
  for (const p of posts) {
    if (p.kind !== 'rides' || p.body?.plan !== planKey || !validBody('rides', p.body)) continue
    if (!p.body.drive) continue
    out.set(p.userId, Math.max(out.get(p.userId) ?? 0, p.body.at))
  }
  return out
}

// Plans worth showing: not over for more than a day.
// A repeating plan's occurrence that's on now or next (the same plan, moved to that date, with
// the series' own start kept as `seriesStart`). One-off plans come back as they are.
export function occurrence(e, now) {
  if (!e.every || eventEnd(e) >= now) return e
  const length = eventEnd(e) - e.start
  const step = (n) => {
    const d = new Date(e.start)
    if (e.every === 'week') d.setDate(d.getDate() + 7 * n)
    else if (e.every === '2weeks') d.setDate(d.getDate() + 14 * n)
    else if (e.every === 'month') {
      const day = d.getDate()
      d.setDate(1)
      d.setMonth(d.getMonth() + n)
      // The 31st in a 30-day month: its last day.
      d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()))
    } else d.setFullYear(d.getFullYear() + n)
    return d.getTime()
  }
  const period = { week: 7, '2weeks': 14, month: 28, year: 365 }[e.every] * 24 * HOUR
  let n = Math.max(0, Math.floor((now - eventEnd(e)) / period) - 1)
  for (let guard = 0; guard < 1000 && step(n) + length < now; guard++) n++
  const start = step(n)
  return {
    ...e,
    start,
    end: e.end === undefined ? undefined : start + length,
    seriesStart: e.start,
  }
}

// Plans worth showing (repeating ones at their current or next date), soonest first.
export const upcoming = (list, now) =>
  list
    .map((e) => occurrence(e, now))
    .filter((e) => eventEnd(e) >= now - 24 * HOUR)
    .sort((a, b) => a.start - b.start || (a.key < b.key ? -1 : 1))

// Upcoming plans by when: on now, later today, the next 7 days, later. Days are the viewer's.
export function planSections(list, now) {
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const tomorrow = new Date(today)
  tomorrow.setDate(tomorrow.getDate() + 1)
  const weekOut = new Date(today)
  weekOut.setDate(weekOut.getDate() + 7)
  const out = { now: [], today: [], week: [], later: [] }
  for (const e of upcoming(list, now)) {
    if (eventEnd(e) < now) continue // over (upcoming keeps them a day; sections don't)
    if (e.start <= now && !e.cancelled) out.now.push(e)
    else if (e.start < tomorrow.getTime()) out.today.push(e)
    else if (e.start < weekOut.getTime()) out.week.push(e)
    else out.later.push(e)
  }
  return out
}

// My own plans that need re-sharing so they outlive message retention: still upcoming, and
// last shared more than `every` ago. Returns the current versions.
export const staleOwnPlans = (list, me, now, every = 3 * 24 * HOUR) =>
  list.filter((e) => e.author === me && eventEnd(occurrence(e, now)) >= now && now - e.ts > every)

// Special days (2026-11-22): a yearly, all-day plan (birthdays, anniversaries, a group's
// holidays). Its "Memories" note has an id derived from the plan's (the plan id reversed), so it
// never clashes with the plan's "who's bringing what" list (which uses the plan id itself).
export const isSpecialDay = (e) => Boolean(e?.allDay) && e?.every === 'year'
export const memoriesId = (eid) => [...eid].reverse().join('')

// iCalendar repeat rule for a repeating plan (RFC 5545), or ''.
export const rrule = (e) =>
  ({
    week: 'FREQ=WEEKLY',
    '2weeks': 'FREQ=WEEKLY;INTERVAL=2',
    month: 'FREQ=MONTHLY',
    year: 'FREQ=YEARLY',
  })[e.every] ?? ''

// "Map": the plan's own link if it has one; else the standard geo: URI (Android maps apps) or
// OpenStreetMap search (computers). Campfire never looks the place up itself.
export function mapUrl(e, { native = false } = {}) {
  if (e.link) return e.link
  if (!e.place) return null
  const q = encodeURIComponent(e.place)
  return native ? `geo:0,0?q=${q}` : `https://www.openstreetmap.org/search?query=${q}`
}

// iCalendar (RFC 5545) for "Add to calendar": a standard any calendar app opens.
const icsText = (s) =>
  String(s)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/([,;])/g, '\\$1')
const icsTime = (ms) =>
  new Date(ms)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
const icsDate = (ms, tz) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms))
  return parts.replace(/-/g, '')
}
// A repeating plan goes in as a series from its next date (RRULE).
export function ics(e, now = Date.now()) {
  const fold = (line) => line.match(/.{1,73}/gu)?.join('\r\n ') ?? line
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Campfire//V1//EN',
    'BEGIN:VEVENT',
    `UID:${e.key.replace(':', '-')}@campfire`,
    `DTSTAMP:${icsTime(now)}`,
    ...(e.allDay
      ? [
          `DTSTART;VALUE=DATE:${icsDate(e.start, e.tz)}`,
          `DTEND;VALUE=DATE:${icsDate(eventEnd(e), e.tz)}`,
        ]
      : [`DTSTART:${icsTime(e.start)}`, `DTEND:${icsTime(eventEnd(e))}`]),
    ...(rrule(e) ? [`RRULE:${rrule(e)}`] : []),
    `SUMMARY:${icsText(e.title)}`,
    ...(e.place ? [`LOCATION:${icsText(e.place)}`] : []),
    ...(e.note || e.link
      ? [`DESCRIPTION:${icsText([e.note, e.link].filter(Boolean).join('\n'))}`]
      : []),
    ...(e.cancelled ? ['STATUS:CANCELLED'] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return `${lines.map(fold).join('\r\n')}\r\n`
}

const textOf = (kind, body) => (kind === 'text' ? body : body.text)

// Everything a 1:1 chat shows, oldest first:
// [{ key, userId, id, kind, ts, text, edited, quote, reactions: [{ emoji, count, mine }] }]
// quote: { userId, text } | { gone: true } (unsent or no longer kept).
export function conversation(posts, { me, now, keepMs }) {
  const all = posts.filter((p) => p.ts >= now - keepMs)
  const current = applyChanges(all)
  const byRef = new Map()
  for (const p of current) if (SHOWN_KINDS.includes(p.kind)) byRef.set(refOf(p), p)
  const reactions = reactionsFor(all, me)
  return [...byRef.entries()]
    .map(([ref, p]) => ({
      key: ref,
      userId: p.userId,
      id: p.id,
      kind: p.kind,
      ts: p.ts,
      text: textOf(p.kind, p.body),
      edited: Boolean(p.edited),
      quote:
        p.kind === 'reply'
          ? byRef.has(p.body.re)
            ? {
                userId: refAuthor(p.body.re),
                text: textOf(byRef.get(p.body.re).kind, byRef.get(p.body.re).body),
              }
            : { gone: true }
          : null,
      reactions: reactions.get(ref) ?? [],
    }))
    .sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

// Our own posts to re-publish after a restart: everything we said that's still shown or still
// matters, with only the newest of each one-per-person kind. ('got' is rebuilt separately.)
export function ownForReseed(posts, me) {
  const mine = posts.filter((p) => p.userId === me && p.kind !== 'got')
  const singles = new Map()
  const rest = []
  for (const p of mine) {
    const id = singleId(p)
    if (!id) rest.push(p)
    else if (!singles.has(id) || p.ts > singles.get(id).ts) singles.set(id, p)
  }
  const gone = unsentRefs(mine)
  return [...rest.filter((p) => !gone.has(refOf(p))), ...singles.values()].map(
    ({ id, kind, ts, body }) => ({ id, kind, ts, body }),
  )
}

// Which "one per person" slot a post occupies (null = an ordinary post that stays).
export function singleId(p) {
  if (SINGLE_KINDS.includes(p.kind)) return p.kind
  const key = KEYED_SINGLES[p.kind]?.(p.body)
  return key ? `${p.kind}|${key}` : null
}

// Search the messages kept on this phone (case- and accent-insensitive).
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export function matches(text, query) {
  const q = fold(query.trim())
  return q.length > 0 && fold(text).includes(q)
}
