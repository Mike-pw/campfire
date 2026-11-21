# Campfire — POC Handoff for the Coding Agent (v2: contacts + 1:1 chat)

> Put this file in the repo root. Instruction to the agent: **read this whole file first, then do ONE milestone at a time (M0 → M5) and stop for human review after each.** Do not skip ahead. Do not add features that are not listed.
>
> **Read `CAMPFIRE_CHANGES_v3.md (and then CAMPFIRE_CHANGES_v4.md)` too: it overrides this file where they differ** (messages kept on device for 7 days, no notifications, words behind ⓘ, groups; new milestones M4–M7).
>
> This file is the single source of truth. It incorporates `CAMPFIRE_CHANGES_v2.md` (kept for history); where they ever disagree, v2 was applied and this file wins.

---

## 0. Three layers

The model is not "independent campfire rooms." It is **one global network with personal connections on top**:

1. **Global network (the fire):** every device running Campfire shares one `APP_ID` and the same signaling relays. In the POC, that shared plumbing is the global layer. It helps devices find each other. It must **never** learn who is connected to whom.
2. **Connections (the circle):** a connection = two people who met in person and exchanged keys by QR. Stored **only on the two devices**. No directory, no public graph.
3. **Conversations:** built on connections. **POC = 1:1 chat only.** Groups, topic posts (forum-style), introductions, mailboxes come later as add-on features ("sidecars"), so the code must be structured to allow them without rewrites (see §5.7).

---

## 1. What we are building (and why)

**Campfire** is a tiny, text-only, peer-to-peer messenger that runs as a Progressive Web App (PWA). Conversations exist only on the devices of the people in them, only while at least one of them is online.

- Two friends on **Android phones (Chrome)** meet in person, **pair by QR**, compare fingerprints, then chat **1:1** **directly device-to-device** over WebRTC with end-to-end encryption.
- Each friendship is its own private encrypted channel. A person can have up to **20 contacts** in the POC.
- There is **no backend, no database, no accounts**. A static host (Cloudflare Workers static assets) only serves the app files.
- **Messages live only in memory.** When both people close the app or reboot, the conversation is gone. This is the point, not a bug.
- The goal of the product is to help people coordinate and **meet in real life**, not to keep them online. Calm UI, chronological, no algorithm.

### Goal of this POC (deadline: this weekend)

Prove that:
1. I tap **Add friend**, my friend scans my QR with the Android camera → the app opens → installs → pairing screen appears on both phones.
2. We compare fingerprints aloud, both confirm, and appear in each other's contacts.
3. Our phones connect directly (on Wi-Fi first, then mobile data) and exchange 1:1 messages in under a second.
4. If one of us closes the app, the other's phone hands the history back on reopen.
5. When **both** close the app (or reboot), the messages are gone (the contact remains).
6. A friend of mine paired with me can't see or reach my other friends.

### TURN relay fallback (added after field testing)

Field test: phones on mobile data (carrier NAT) and some home routers can't open a direct WebRTC path. The Worker exposes `POST /api/turn`, which mints **short-lived Cloudflare TURN credentials** (24 h) from server-side secrets `TURN_TOKEN_ID` / `TURN_API_TOKEN`. The app appends them to its ICE servers; direct paths are still tried first, and TURN only forwards end-to-end-encrypted packets. Same-origin `Origin` check, POST only, `no-store`. Swappable later for a self-hosted `coturn` (same response shape). Hidden test switch: localStorage `campfire.debug.relayOnly = '1'` forces relay-only.

### Non-goals (do NOT build)

iOS-specific polish · push notifications · background operation · images/files/voice · clickable links · events/RSVPs · group chat · public/topic posts · voting · introductions (friend-of-friend) · offline mailboxes · DHT · native networking · message persistence of any kind · analytics/telemetry of any kind. (Design seams for the social features — §5.7 — but don't build them.)

---

## 2. Principles the code must respect

1. **Every running copy is equal.** No node is special.
2. **Nothing persists except:** identity key (Trystero, IndexedDB), display name, contacts (userId + nickname + pairSecret + addedAt), blocked list. **Never write message text anywhere** (no localStorage, IndexedDB, Cache Storage, sessionStorage, logs). Pending pairing secrets are memory only.
3. **Never invent crypto.** Use Trystero/WebCrypto as provided. Randomness only from `crypto.getRandomValues`. Never `Math.random` for anything security-related. All derived IDs/passwords go through `derive()` (§5.2).
4. **Tiny and auditable.** Few dependencies, readable code, target < ~700 lines of app code (excluding deps, wordlist, tests).
5. **Calm UI.** No badges, no infinite scroll, no streaks. "You're all caught up" when idle.
6. **The global layer never learns the social graph.** Room IDs are derived from per-friendship secrets; nothing a relay sees links two contacts together.
7. **Every connection starts in person.** Contacts — and, later, group membership — begin with people physically together, comparing words aloud. No accounts, phone numbers, directories, contact upload or discovery, ever. (Remote and recovery options are future work: `docs/FUTURE.md`.)

---

## 3. Stack & dependencies (exact versions — use `-E`)

```bash
npm create vite@latest campfire -- --template vanilla
cd campfire
npm i -E trystero@0.27.0 qrcode-generator
npm i -D -E vite-plugin-pwa vitest eslint prettier @vite-pwa/assets-generator
```

- Vanilla JS (ES modules), HTML, CSS. **No framework. No other runtime dependencies. No CDN scripts at runtime.**
- Commit `package-lock.json`.
- Trystero 0.27 requires **Node ≥ 22**.

### ⚠️ Before writing any Trystero code

Read these files in `node_modules` — the API changed a lot in recent versions and older examples online (e.g. `makeAction` returning an array, `selfId` export) are **outdated**:

- `node_modules/trystero/README.md`
- `node_modules/@trystero-p2p/core/dist/types.d.mts`

### Verified Trystero 0.27.0 API (checked against `types.d.mts`)

Re-verify against the installed files, but this is what we expect:

```js
import { joinRoom } from 'trystero'   // default strategy = Nostr relays

const room = joinRoom(
  { appId, password, maxUsers /*, relayConfig: { redundancy }, rtcConfig, turnConfig */ },
  roomId
)

await room.ready                        // Promise<void>
const self = await room.getSelf()       // { peerId, userId, identityPersistence, roomId, ... }
room.getPeers()                         // Record<peerId, { userId, connection, direct, hops, roles }>
room.getUsers()                         // Record<userId, { peerIds, roles }>
await room.ping(peerId)                 // ms
await room.leave()

room.onUserJoin(({ userId, peerId }) => {})
room.onUserLeave(({ userId, peerId }) => {})
room.onPeerJoin(({ peerId, userId }) => {})
room.onPeerLeave(({ peerId, userId }) => {})
room.onError(err => { /* err.code: 'room-full' | 'banned' | 'relay-failed' | 'identity-failed'
                         | 'plugin-failed' | 'decrypt-failed' | 'peer-connect-failed'
                         | 'handshake-failed' | 'peer-error' */ })

// Signed per-user state slot, synced to late joiners. maxBytes default 16384, max 65536.
const feed = room.makeUserState('feed', initialValue, { maxBytes: 65536, validate })
// validate(next, ctx) => boolean ; ctx = { prev, peerId, userId, roles, timestamp, self, online, removed }
await feed.set(next)                    // or feed.set(prev => next)
feed.get(userId?) ; feed.getAll()       // Record<userId, value>
feed.onChange((value, ctx) => {})       // ctx has userId, self, online, removed

// Messages / events
const hello = room.makeAction('pair:hello')
await hello.send(data, { target: peerIdOrArray })   // target omitted = everyone
hello.onMessage((data, { peerId, userId }) => {})
```

Identity: every user gets a persistent, cryptographically verified `userId` (ECDSA P-256, stored in IndexedDB by default). Tabs in the same browser profile **share** a userId — use a Private/Incognito window to simulate a second person.

---

## 4. Repo layout

```
campfire/
├─ index.html              # app shell + CSP <meta>
├─ vite.config.js          # base '/', vite-plugin-pwa config, build-time CSP meta + _headers
├─ .nvmrc                  # 22 (Cloudflare build)
├─ public/                 # icons (generated); _headers is generated at build from RELAYS
├─ src/
│  ├─ main.js              # boot, frame-bust, screen routing, SW registration, install button
│  ├─ config.js            # constants (below)
│  ├─ crypto.js            # derive() — HKDF-SHA-256 helper for every derived ID/password
│  ├─ pairing.js           # create / parse / strip pairing link; pending pairing (memory only)
│  ├─ contacts.js          # contacts + blocked list (localStorage)
│  ├─ channels.js          # channel registry (POC: only type 'direct')
│  ├─ room.js              # ONLY file that imports trystero; joins/leaves channels
│  ├─ feed.js              # PURE functions: validate, prune, merge, sort
│  ├─ fingerprint.js       # userId -> 3 words
│  ├─ wordlist.js          # fixed list of exactly 256 short, distinct, common words
│  ├─ store.js             # tiny localStorage helpers (name; low-level get/set used by contacts.js)
│  ├─ ui/
│  │  ├─ welcome.js        # name → "Add your first friend"
│  │  ├─ contacts.js       # home: contact list, Add friend, Scan / paste code
│  │  ├─ pair.js           # show QR + countdown, pairing confirm screen
│  │  ├─ chat.js           # 1:1 timeline + composer
│  │  ├─ settings.js       # name, fingerprint, contacts mgmt, blocked list, version
│  │  └─ netpanel.js       # the "proof" panel
│  └─ styles.css
├─ tests/
│  ├─ feed.test.js
│  ├─ pairing.test.js
│  ├─ crypto.test.js
│  ├─ contacts.test.js
│  └─ fingerprint.test.js
├─ docs/
│  └─ FUTURE.md            # sidecar ideas, prose only (M5)
├─ .github/workflows/ci.yml  # tests + build on PRs (no deploy; Cloudflare deploys)
├─ README.md
└─ SECURITY.md
```

**`room.js` is the only module allowed to import Trystero.** Everything else talks to a small **channel-based** interface (`joinChannel`, `leaveChannel`, `leaveAll`, `post(channelId, …)`, `onTimeline(channelId, …)`, `onPresence(channelId, …)`, `onError`, `getNetInfo`, plus the pairing calls). This keeps the library swappable.

### `src/config.js`

```js
export const APP_ID = 'campfire-poc.mike-pw'           // globally unique
// The ONE real address. Identity keys and contacts are stored per origin, so changing this
// means everyone re-pairs. Any other origin (previews, localhost) shows a "Preview build" banner.
export const CANONICAL_ORIGIN = 'https://campfire.mknoel88.workers.dev'
// THE single relay list (≥ 4). Used for Trystero relayConfig.urls AND the build-time CSP
// connect-src, so they can't drift. Changing relays = a new build (no user-editable relays).
export const RELAYS = [/* ≥ 4 wss:// URLs */]
// Trystero note: when relayConfig.urls is set, `redundancy` is ignored — every listed relay is used.
export const MAX_TEXT = 500
export const MAX_UNKNOWN_BODY = 2048    // bytes of JSON, per post of an unknown kind
export const MAX_POSTS = 50
export const TTL_MS = 24 * 60 * 60 * 1000
export const MAX_FUTURE_MS = 5 * 60 * 1000
export const EXPIRY_GRACE_MS = 10 * 60 * 1000  // validate accepts posts up to TTL + grace old
export const MAX_CONTACTS = 20
export const MAX_NAME = 32
export const SEND_INTERVAL_MS = 1000     // max 1 post / second
export const PAIR_TTL_MS = 10 * 60 * 1000
export const TURN_CONFIG = undefined     // optional TurnServerConfig[] (array in Trystero 0.27); passed through by room.js. No TURN credentials in client code.
```

---

## 5. Functional spec

### 5.1 Screens

1. **Welcome** — enter display name (1–32 chars, trimmed) → **Add your first friend**.
2. **Contacts (home)** — list of contacts with online dot + last-message preview (from memory only). Buttons: **Add friend** (shows my pairing QR + "waiting for scan…" with countdown) · **Scan / paste code**.
3. **Pairing confirm** — see §5.2.
4. **Chat** — 1:1 timeline + composer. Header: name · fingerprint · online state. Menu: **Remove contact**.
5. **Settings** — my name (editable), my fingerprint (large, for comparing aloud), contacts management (rename, remove), blocked list (unblock), app version + build time.
6. **Preview banner** — on any origin other than `CANONICAL_ORIGIN`, a small persistent banner: "Preview build: identities here are separate from the real app."
7. **Net panel** — my userId (short) + peerId; per contact: online, `direct` / hops, ping ms (refresh every 5 s while open), connection state, last errors; "unexpected peers seen" counter; configured relays/strategy; last 10 errors (codes only, never secrets).

### 5.2 Pairing

Pairing happens in person, both devices online at the same moment.

**Key derivation helper** (`src/crypto.js`, small, unit-tested):

```js
// HKDF-SHA-256 via WebCrypto. ikm = secret bytes, salt = empty,
// info = UTF-8 of JSON.stringify([label, ...parts]) — unambiguous: ('a','bc') ≠ ('ab','c').
// Labels are versioned ('campfire/<purpose>/v1'). Returns 32 bytes base64url.
// Same inputs → same output on every device.
export async function derive(label, secretB64url, ...parts) { ... }
```

Tests: fixed test vectors (known secret + label/parts → exact expected output), determinism, label separation, and `derive(L, k, 'a', 'bc') !== derive(L, k, 'ab', 'c')`.

Use it for every derived ID/password. Never concatenate secrets into IDs directly; never use `Math.random`.

**Inviter (shows QR):**
1. Generate `pairSecret` = 32 random bytes (`crypto.getRandomValues`), base64url.
2. Store a **pending pairing** in memory only (not localStorage): `{ pairSecret, createdAt }`. Expires after **10 minutes** (`PAIR_TTL_MS`) or on first successful pairing (one-time use).
3. QR/link: `https://campfire.mknoel88.workers.dev/#pair=<myUserId>.<pairSecret>`
   - The `#` fragment is never sent to any server. Keep it that way: never put pairing data in the query string.
   - Generate the QR with `qrcode-generator` into a `<canvas>` or `<img src="data:...">` (CSP allows `data:` images). Show only on explicit tap.
4. Join the **pairing room** with `maxUsers: 2`: `roomId = derive('campfire/pair-room/v1', pairSecret)`, `password = derive('campfire/pair-pw/v1', pairSecret)`.
5. The inviter can tap **New code** at any time: discards the pending pairing, leaves the pairing room, and shows a fresh QR.

**Scanner:**
1. Parse fragment → validate format → **strip it immediately** with `history.replaceState(null, '', location.pathname)`.
2. Join the same pairing room (`maxUsers: 2`). On `room-full`: "This code is already in use. Ask your friend to show a new code."
3. Accept the peer only if its verified `userId === <inviterUserId from QR>`. Otherwise ignore and show "This code doesn't match."

**Both:**
4. When the peer appears, show a **confirm screen** with **both** fingerprints in a fixed order — "Showed the code" (inviter) then "Scanned the code" (scanner), the local one marked "(you)" — so both phones show identical lines (field test showed that displaying only the partner's words makes the two screens always differ, which confused the comparison), plus a name field prefilled with the name they sent (send name via `makeAction('pair:hello')`). Text: "Read both lines out loud. Only tap Match if your friend's screen shows these SAME words." Buttons: **They match — save** / **Cancel**.
5. Only when **both** confirm (exchange via `makeAction('pair:confirm')`), each saves the contact and leaves the pairing room.
6. The scanner-side check (`userId` matches the QR) plus both fingerprints compared aloud = man-in-the-middle protection.

**Link opened while Campfire is already open** (e.g. the camera opens the link in a Chrome tab while the installed app sits in the background): the new tab **takes over** the one-tab lock (`navigator.locks` `steal: true`) and pairs right there, where the person is looking. The old tab leaves its rooms and shows "Campfire moved to another tab."; when it is shown again and the lock is free, it reloads and picks up the new contact. (v2 originally specified a BroadcastChannel hand-off to the open tab; field testing on Android showed it can't work there: the backgrounded app is frozen and can't be brought to the front, so pairing timed out. Tab and installed app share the same origin storage, so the identity is the same either way.)

**Scanning** uses the phone's own camera app (the QR is a plain link). `Permissions-Policy: camera=()` stays, so there is no in-app camera; the in-app "Scan / paste code" screen explains this and offers paste.

**Scanner timeout:** if no inviter appears within 45 s: "Couldn't find your friend. Their code may have expired or been used. Ask them to show a new code." (Expired and reused codes are rejected by absence: the inviter has left that room.)

**QR-only on the real app (decided after M3):** on `CANONICAL_ORIGIN` there is no "Copy link" and no paste box — the code can only be scanned, to keep meeting in person the path of least resistance (this is a norm, not proof of proximity: no web API can prove co-location; a native NFC/Bluetooth tap could later). Preview/localhost builds keep copy + paste for testing.

**Join with code (paste)** — test builds only: a text field accepting either the full pairing link or the `pair=...` fragment. Same validation. Invalid, expired or reused codes show a friendly error and **never echo the secret**.

### 5.3 Contacts — `src/contacts.js`

localStorage, key `campfire.contacts.v1`:

```js
{
  userId: '<friend userId>',
  name: 'Alex',                 // local nickname, editable
  pairSecret: '<base64url>',    // shared secret from pairing
  addedAt: 1763660000000
}
```

- Max `MAX_CONTACTS` (20) contacts in the POC.
- **Remove contact:** deletes the entry (and its secret), leaves its room, adds `userId` to `campfire.blocked.v1`. Re-adding a blocked user requires a fresh in-person pairing and an explicit "Unblock" confirm.
- **Lost/stolen phone:** friend removes the old contact; both re-pair in person with the new phone (new key, new fingerprint). Document this in README.
- There is no mute feature; Remove/Block replaces it for 1:1.

### 5.4 Rooms — one private room per contact

For each contact, while the app is open:

```js
const [a, b] = [myUserId, contact.userId].sort()
roomId   = await derive('campfire/chat-room/v1', contact.pairSecret, a, b)
password = await derive('campfire/chat-pw/v1',   contact.pairSecret, a, b)
joinRoom({ appId: APP_ID, password, maxUsers: 2, turnConfig: TURN_CONFIG }, roomId)
```

- Only the two people holding `pairSecret` can find or decrypt the room.
- **Strict peer check:** in every chat room, accept state/actions only where `ctx.userId === contact.userId`. Any other userId: ignore its data and log a warning entry (code only) to the net panel ("unexpected peers seen").
- On app open: join all contact rooms (≤ 20). Online dot per contact from presence.
- Use the `RELAYS` list from `config.js` via `relayConfig.urls` (≥ 4 relays).
- `peer-connect-failed` is reported per connection attempt (simultaneous dials can fail one attempt while another succeeds), so the banner only shows if that friend is still offline 4 s later.
- `onError` → friendly banner per code (e.g. `relay-failed`: "Having trouble finding friends — retrying"; `peer-connect-failed`: "Couldn't connect directly to a friend. Try Wi-Fi."; `room-full`; `decrypt-failed`: "This code doesn't match").
- `pagehide` → leave all rooms. `visibilitychange` → when visible again, rejoin rooms with no peer after 5 s.
- **One active tab per device:** `navigator.locks.request('campfire-active', { ifAvailable: true }, ...)`. If not acquired, show "Campfire is open in another tab."

### 5.5 Messages (the core)

Each user owns ONE signed state slot **per channel**:

```js
// value shape (v: 1)
{
  v: 1,
  name: 'Sam',                       // 1..32 chars
  posts: [
    { id: 'k3x9aZ0qLm2P', kind: 'text', ts: 1763660000000, body: 'Pizza at 7?' }
  ]
}
feed = room.makeUserState('feed', { v: 1, name, posts: [] }, { maxBytes: 65536, validate })
```

**`feed.js` (pure, unit-tested, written test-first):**

- `prune(posts, now)` → drop posts with `ts < now - TTL_MS`, keep newest `MAX_POSTS`.
- `makePost(text, now)` → `{ id: 12 random base64url chars, kind: 'text', ts: now, body: text.trim() }`; reject empty or > MAX_TEXT.
- `validate(value, now)` → `true` only if ALL hold:
  - plain object with exactly keys `v`, `name`, `posts`; `v === 1`
  - `name` string, trimmed length 1..MAX_NAME
  - `posts` array, length ≤ MAX_POSTS
  - each post is a strict envelope with exactly keys `id`, `kind`, `ts`, `body`; `id` matches `/^[A-Za-z0-9_-]{12}$/`; `kind` matches `/^[a-z0-9-]{1,16}$/`; `ts` finite integer, `ts <= now + MAX_FUTURE_MS`, `ts >= now - TTL_MS - EXPIRY_GRACE_MS`
  - `kind === 'text'`: `body` is a string, 1..MAX_TEXT chars
  - any other (unknown) kind: `body` is any JSON value, `JSON.stringify(body)` ≤ `MAX_UNKNOWN_BODY` (2 KB). Accepted (forward compatibility), **never rendered**
  - ids unique within the slot; total slot ≤ maxBytes
  - The grace exists because own-slot pruning runs on a 60 s timer and clocks skew: **a single stale post must never cause a whole slot to be rejected.**
- `merge(allSlots, now)` → flatten `{ userId, name, ...post }`, **hide posts older than `TTL_MS`**, **keep only known kinds (`'text'`)** — unknown kinds are silently left out of the UI, dedupe by `userId + id`, sort by `ts` then `id` (stable). (Callers pass only slots from accepted userIds — §5.4 strict peer check.)

Tests must cover: unknown kind passes `validate` but isn't returned by `merge`; unknown kind with a body > 2 KB is rejected; malformed kind string is rejected; extra/missing envelope keys are rejected; a slot containing one post just past TTL (within grace) is **accepted** by `validate` and that post is hidden by `merge`.

Wire it: the Trystero `validate` option calls `feed.validate(next, Date.now())`.

**Own slot — M3 findings (Trystero 0.27 `state.mjs`) and decisions:**
- Peers **do not** send your previously signed record back when you rejoin, and they **evict a user's slot when that user goes offline** (`onUserLeft`; records for offline users are not even accepted beyond a 5 s staging window). Conflicts: newest HLC wins, then userId/peerId/sig. The initial value is never broadcast (no record until `set()`).
- Rule kept: **never write your own slot on startup**; the first write happens on a real send and builds from `feed.get()` (initial `null`). The "wait 3 s for your own slot" step is dropped: peers never hold it.
- **Decision 1 (approved):** each phone keeps every post it has seen this session **in memory only** (`absorb`/`timeline` in `feed.js`, union by userId + id), so a friend going offline doesn't wipe their messages from your screen.
- **Decision 2 (approved): (a) accepted POC limitation** — after you reopen, your *own* earlier messages are not shown on your phone (your friend still sees them). No peer "restore my messages" protocol (unsigned restores could be forged). **Future (c):** Campfire-owned per-post signatures so restored posts are verifiable.

**Posting:** `feed.set(prev => ({ ...prev, name, posts: prune([...prev.posts, makePost(text, now)], now) }))`. Enforce `SEND_INTERVAL_MS` client-side. Prune on a 60 s timer too (and re-set own slot only if something was dropped).

**Rendering:** every `onChange` is absorbed into the in-memory store; the screen shows `timeline(seen, now)`. Friends are labelled with *your* nickname for them (not the name they send). Each row: `Name · word-word-word · HH:MM` + `body`. **Use `textContent` only. Never `innerHTML` with any user data.** Preserve line breaks with CSS `white-space: pre-wrap`. Auto-scroll only if already at bottom. When nothing new: "You're all caught up."

**Composer:** `<textarea>`, Enter = send, Shift+Enter = newline, live counter `n/500`. Posting is allowed while the friend is offline (it syncs when they come online).

### 5.6 Identity & fingerprint

- Display name in localStorage. Always render `Name · fingerprint` so names can't be spoofed.
- `fingerprint(userId)`: `SHA-256(UTF-8 userId)` via `crypto.subtle.digest` → first 3 bytes → 3 words from `wordlist.js` (exactly 256 entries, lowercase, 3–6 letters, no near-duplicates). Return e.g. `oak-river-lamp`.
- Note in code comment: 24 bits — fine for friends comparing in person; not a full safety number.

### 5.7 Architecture for future sidecars (build the seams, not the features)

- `src/channels.js`: a channel registry. A channel = `{ id, type, roomId, password, members: [userId], label }`. POC creates only `type: 'direct'`. Future types: `'group'`, `'topic'`. `room.js` joins/leaves channels and exposes per-channel `post`, `onTimeline`, `onPresence`.
- Message `kind` field (§5.5) is the extension point for new content types.
- `makeAction` namespaces are prefixed per feature (`pair:hello`, `pair:confirm`) so later features don't collide. Trystero 0.27 allows 1–32 UTF-8 bytes per action name (checked in M2), so no short-name map is needed.
- `docs/FUTURE.md` (M5) — one paragraph each, no code: groups from contacts; friend-of-friend introductions (vouched, max 2 hops); offline encrypted mailbox (DHT, k replicas, 7-day TTL); topic posts where an upvote = "I carry a copy" so popular posts live longer and downvoted ones fade; local moderation (each person/circle chooses what to carry and show; no global delete). State the rule: **the global layer must never learn the social graph.**

---

## 6. Security requirements (non-negotiable)

- **Content Security Policy** sent as a real header via `public/_headers` (§8) **and** kept as a `<meta>` in `index.html` as a harmless fallback. Both are **generated at build time only** (Vite dev mode injects styles via JS, which the CSP would block). `connect-src` is generated from `RELAYS` in `config.js`:
  ```html
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:;
             connect-src 'self' <RELAYS…>; object-src 'none'; base-uri 'none'; form-action 'none'">
  ```
  The header version adds `frame-ancestors 'none'` (not allowed in a meta tag).
  Note: WebRTC and STUN traffic are **not** governed by `connect-src`.
  No inline scripts or inline styles (move all to files). If vite-plugin-pwa injects an inline registration script, configure `injectRegister: 'script'` or register manually from `main.js`.
- **Every PR must pass a CSP check:** `npm run build && npx vite preview` on desktop Chrome, app exercised, **zero CSP errors in the console**.
- **Frame-busting check at startup** (defence in depth alongside the header's `frame-ancestors 'none'`): `if (window.top !== window.self)` → render nothing except "Open Campfire directly."
- `textContent` only for user data. Grep the codebase for `innerHTML` before each milestone review — only allowed for static, constant markup, never with variables.
- **Never log** `pairSecret`, derived room IDs/passwords, pairing links, or message text. `console.log` of message objects is forbidden even in dev.
- All randomness from `crypto.getRandomValues`.
- Strip the pairing fragment immediately after reading it.
- **Pending pairing secrets:** memory only, one-time, 10-minute expiry.
- **Contact `pairSecret`s live in localStorage** (needed to reconnect). Document: a stolen unlocked phone exposes contacts until friends remove it; messages are not exposed (memory only).
- `turnConfig`: short-lived TURN credentials fetched from the Worker's `/api/turn` at runtime (static `TURN_CONFIG` in `config.js` stays as an optional fallback). **No long-lived TURN credentials in client code**; the TURN API token lives only in Worker secrets.
- The Worker runs code **only** for `/api/*` (`run_worker_first`); its entry module exports only the default handler. It never sees messages, rooms or identities.
- No third-party requests other than Trystero's signaling relays and STUN. No fonts, analytics, CDNs.
- Dependencies pinned exactly; run `npm audit` at each milestone and report.

---

## 7. PWA

`vite.config.js`:

```js
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/',
  plugins: [
    VitePWA({
      registerType: 'prompt',          // user confirms updates; no silent code swaps
      injectRegister: false,           // register manually in main.js (CSP-safe)
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest}'],
        runtimeCaching: [],            // cache NOTHING at runtime
        navigateFallback: '/index.html',
      },
      manifest: {
        name: 'Campfire',
        short_name: 'Campfire',
        description: 'Tiny peer-to-peer chat that only exists while you\'re together.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#1b1410',
        theme_color: '#1b1410',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
```

- Icons: draw a simple original SVG (a small flame over two logs, flat, 2 colors) at `public/logo.svg`, then generate PNGs with `@vite-pwa/assets-generator` (minimal-2023 preset).
- Register the SW from `main.js` using `virtual:pwa-register` (`registerSW({ onNeedRefresh })` → show banner "Update available — Reload").
- Custom install button: listen for `beforeinstallprompt`, stash the event, show "Install Campfire" button; hide after `appinstalled`.
- Offline: app opens and shows "No one's around the fire. Check your connection." — no crash.
- Mobile-first layout, safe-area insets, `prefers-color-scheme` dark/light, warm calm palette, system font stack.

---

## 8. Hosting & deploy (Cloudflare Workers static assets)

Cloudflare **Worker** `campfire` (Workers Builds, Git-connected — created as a Worker rather than a Pages project; `_headers` works the same). Production URL = `CANONICAL_ORIGIN` = `https://campfire.mknoel88.workers.dev` (account subdomain; accepted for the POC). Previews stay public.

The repo stays **private** for now (published once built — see README "Going public later"). Workers Builds works with private repos; the human connects the repo in the Cloudflare dashboard.

- **Build:** command `npm run build`, output directory `dist`, Node **22** (from `.nvmrc`).
- **Deploys:** Cloudflare builds and deploys production on push to `main`, and can build preview URLs for other branches (Worker → Settings → Build → Branch control). No GitHub deploy workflow. Workers Builds deploys with `npx wrangler deploy`, which uses the **exactly pinned `wrangler` devDependency**; config in `wrangler.jsonc` (assets `./dist`, `workers_dev`, `preview_urls`, `send_metrics: false`).
- **Site root:** served at the origin root, so `base` is `'/'` everywhere.
- **Security headers:** `dist/_headers` (Cloudflare `_headers` format) applies to all routes (`/*`). Generated at build time from `RELAYS` so it can't drift from `config.js`:
  - `Content-Security-Policy`: same policy as the meta tag (explicit relay allowlist) **plus `frame-ancestors 'none'`**
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: no-referrer`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()`
  - `Cross-Origin-Opener-Policy: same-origin`
- **CI:** `.github/workflows/ci.yml` runs on pull requests: `npm ci --ignore-scripts` (if a package needs install scripts, report it; never silently drop the flag) → `npm test -- --run` (→ `npm run build`, to catch build breaks before Cloudflare does). Every action pinned to a full commit SHA (comment = release tag). `permissions: contents: read`.

Human: enable 2FA on GitHub and Cloudflare; protect `main` (needs GitHub Pro while private, or rely on PR discipline).

**Branching:** one branch per milestone (`m0-skeleton`, `m1-identity`, `m2-pairing`, `m3-messages`, `m4-polish`, `m5-hardening`), one PR each; the human merges. Production deploys only from `main`, so **merging a PR = deploying it**; branches get Cloudflare preview URLs. The human tests each PR on a phone via `adb reverse` before merging.

---

## 9. Dev loop on an Android phone

`http://192.168.x.x:5173` from a laptop is **not** a secure context → WebCrypto and service worker fail. Use one of:

- **USB port forwarding (fast):** phone → Developer options → USB debugging. Plug in, then:
  ```bash
  npm run dev -- --port 5173
  adb reverse tcp:5173 tcp:5173
  ```
  Open `http://localhost:5173/` on the phone's Chrome. Debug from desktop Chrome at `chrome://inspect`.
- **Cloudflare preview URL:** push the branch, open its Cloudflare HTTPS preview URL. Production (`main`) is for testing with the friend.

Second identity on one laptop: a **Private/Incognito window**.

---

## 10. Milestones (stop after each for review)

### M0 — Skeleton on both phones
- [ ] Scaffold, config (incl. `CANONICAL_ORIGIN`), CSP (meta + `_headers`), frame-bust, preview banner, PWA plugin, icons, `.nvmrc`, CI workflow.
- [ ] App shows "Campfire" + install button. Deployed to Cloudflare.
- **Done when:** installs on Android from `CANONICAL_ORIGIN` and opens in airplane mode.

### M1 — Identity
- [ ] Welcome screen + name. `fingerprint.js` + `wordlist.js` + tests.
- [ ] `crypto.js` (`derive`) + tests: fixed test vectors, deterministic, label-separated, `('a','bc') ≠ ('ab','c')`.
- [ ] Temporarily join a throwaway room to display own userId + fingerprint.
- **Done when:** fingerprint stable across restarts; Private window shows a different one.

### M2 — Pairing & connect (**riskiest milestone — test on real networks before continuing**)
- [ ] `pairing.js` + tests (create/parse/strip/validate, never leaks secret in errors).
- [ ] Pairing flow §5.2 incl. confirm screen, one-time use + 10-min expiry, userId check. QR + paste fallback.
- [ ] `contacts.js` + tests (§5.3); `channels.js`; per-contact rooms (§5.4); presence; leave on pagehide, rejoin on visibility, tab lock.
- [ ] Net panel with direct/ping + unexpected-peers counter.
- **Done when:** phone A pairs with phone B **and** with a laptop Private window C. A sees both online. **B and C are not connected to each other and can't see each other** (privacy check). Then test A↔B with both on mobile data and record results in README "Field notes".

### M3 — 1:1 messages
- [ ] `feed.js` + tests FIRST (prune, makePost, validate incl. `kind`, merge incl. unknown kinds).
- [ ] Feed slot per channel, chat UI, composer, caught-up state, rate limit, prune timer.
- **Done when:** messages both ways < 1 s on A↔B and A↔C independently; C never receives A↔B messages (check net panel / logs); validate rejects a hand-crafted bad value (add a dev-only test hook in a test, not in prod code).

### M4 — Polish
- [ ] Remove contact + block/unblock (§5.3).
- [ ] Edge cases: emoji, RTL text, exactly 500 chars, 501 chars, whitespace-only, clock 10 min ahead (clock skew).
- [ ] Update-available banner. Offline message.

### M5 — Hardening
- [ ] Grep audit: no `innerHTML` with data, no logging of secrets/messages, no `Math.random`.
- [ ] Inject `<script>alert(1)</script>` and `<img src=x onerror=alert(1)>` as messages → render as text.
- [ ] DevTools → Application: confirm **no message text** in any storage after chatting.
- [ ] A stranger with a valid-looking but wrong pairing link can't pair; an expired (10 min) and a reused pairing code are rejected.
- [ ] `npm audit` clean or explained.
- [ ] README + SECURITY.md + `docs/FUTURE.md` written.

---

## 11. Tests

- Vitest unit tests for `feed.js`, `pairing.js`, `crypto.js`, `contacts.js`, `fingerprint.js` (pure modules; mock nothing from Trystero).
- `npm test -- --run` must pass in CI on every PR before merge (= deploy).
- No automated WebRTC tests for the POC — connections are tested by hand (§12).

---

## 12. Field test checklist (human, both on Android)

1. I tap **Add friend** → friend scans my QR with the Android camera → Chrome opens → install → pairing screen appears on both.
2. We compare the 3 words out loud → both tap **They match** → we appear in each other's contacts.
3. Same Wi-Fi: connect, 10 messages each way, note ping and `direct`.
4. Friend switches to mobile data — stays connected or reconnects?
5. Both on mobile data (different carriers if possible) — connect at all? Time to connect?
6. Friend closes app; I send 3 messages; friend reopens → sees them (my phone held them). (Their OWN earlier messages are not shown on their phone after reopening — accepted POC limitation, §5.5.)
7. Screen off 2 min → on: reconnects by itself?
8. I remove my friend → they no longer see me online; re-pairing requires scanning again.
9. Both swipe the app away → both reopen → chat is empty; contact is still there and reconnects.
10. Both reboot → same as 9.
11. Airplane mode → app opens with offline message.
12. Try pairing with an expired code (wait 10 min) and with an already-used code → both rejected.
13. Pair me with a third device; confirm my two friends can't see each other or each other's messages.

Record: pass/fail, network type, time to connect, anything weird → GitHub issues.

---

## 13. Known weaknesses (document in README, don't "fix" in POC)

| Weakness | Notes |
|---|---|
| Mobile data / carrier-grade NAT may block direct connections | Confirmed in field test. Mitigated by Cloudflare TURN fallback (`/api/turn`). TURN sees both IPs and traffic volume, never content. Anyone who can load our site can mint credentials (Origin check only) — monitor usage; future: rate limit, self-hosted coturn, friend-device relay. |
| Public Nostr relays can be flaky | Use redundancy; show relay errors in Net panel. |
| Android drops WebRTC when screen off/app backgrounded | By design; rejoin on visibility. |
| Trystero user-state semantics | Verified in M3: departed users' slots are evicted and your own slot is never handed back. Mitigated by in-memory retention; own history after reopen is a known limitation (§5.5). IndexedDB holds only `trystero_identity_v1`. |
| Trystero is 0.x | Pinned; isolated behind `room.js`. |
| Up to 20 rooms per device | One room per contact, each with its own relay subscriptions. Fine for 20; revisit for larger circles. |
| Code trust | Whoever controls the repo controls the code; `registerType: 'prompt'` + 2FA for now; signed updates later. |
| 3-word fingerprint = 24 bits | OK among friends comparing in person; full safety number later. |
| `pairSecret`s in localStorage | Stolen unlocked phone exposes contacts until friends remove it; messages never stored. |
| Relays see room topic hash, timing, IPs; peers see each other's IP | Accepted for POC. Room IDs are per-friendship, so relays can't link contacts by ID — but may correlate by IP/timing. |

---

## 14. README must contain

1. What it is / what it isn't (no servers, messages vanish, not audited).
2. Quick start for two friends (Add friend → scan → install → compare fingerprints → chat).
3. Dev setup (`npm i`, `npm run dev`, `adb reverse`, Private window tip).
4. How it works (three layers; static host → encrypted handshake via relays → direct WebRTC; per-friendship derived rooms; signed per-user slots; nothing stored but contacts).
5. Lost/stolen phone: friend removes the old contact; re-pair in person with the new phone.
   Identity and contacts are tied to the web address (`CANONICAL_ORIGIN`): previews and localhost are separate identities, and changing the address means everyone re-pairs. (Identity export/move: future, not now.)
6. What depends on outside services (Cloudflare, Nostr relays, STUN) and how to swap them; Cloudflare setup (build command, output, Node 22, `_headers`).
7. Known weaknesses (§13) and Field notes (results of §12).
8. "Going public later": make the repo public; optionally move to GitHub Pages (would lose `_headers` → meta CSP + frame-bust only) or keep Cloudflare.

---

## 15. Rules for the agent

- One milestone at a time, on its own branch + PR (§8). At the end of each: summarize what changed, list files, report `npm test -- --run` + `npm audit` results, grep for `innerHTML` / `Math.random` / `console.log` and confirm none touch secrets, messages or user data, report the production-build CSP check (§6), note anything unsure or where the installed Trystero API differed from the spec. Then **stop**.
- Don't add dependencies beyond §3 without asking.
- Don't use Trystero APIs from memory — check the installed types.
- If the Trystero API differs from §3, follow the installed version and note the difference.
- If something in this spec conflicts with security rules (§6), security wins; ask.
- Keep code boring and readable. Comments explain *why*, especially around security.
