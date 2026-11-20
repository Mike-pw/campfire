# Campfire — Spec Change v2: contacts + 1:1 chat

> To the agent: apply these changes to `CAMPFIRE_HANDOFF.md` (edit the file so it stays the single source of truth), then summarize what you changed and stop for review. Where this memo conflicts with the handoff or with earlier answers, **this memo wins**. Everything not mentioned here stays as is (stack, Trystero rules, security §6, PWA §7, hosting §8, dev loop §9, tests approach, rules §15).

---

## Why the change

The model is no longer "independent campfire rooms." It is **one global network with personal connections on top**:

1. **Global network (the fire):** every device running Campfire shares one `APP_ID` and the same signaling relays. In the POC, that shared plumbing is the global layer. It helps devices find each other. It must **never** learn who is connected to whom.
2. **Connections (the circle):** a connection = two people who met in person and exchanged keys by QR. Stored **only on the two devices**. No directory, no public graph.
3. **Conversations:** built on connections. **POC = 1:1 chat only.** Groups, topic posts (forum-style), introductions, mailboxes come later as add-on features ("sidecars"), so the code must be structured to allow them without rewrites.

Add a short "Three layers" section near the top of the handoff with the text above.

---

## C1. §1 Goal / POC — replace

POC goal: two friends meet in person, **pair by QR**, compare fingerprints, then chat **1:1** directly device-to-device whenever both apps are open. Each friendship is its own private encrypted channel. Messages live only in memory; when both close the app, the conversation is gone. A person can have up to 20 contacts in the POC.

Non-goals add: group chat, public/topic posts, voting, introductions (friend-of-friend), offline mailboxes, DHT. (Design for them; don't build them.)

---

## C2. §5.2 Invite → **Pairing** (replace entirely)

Pairing happens in person, both devices online at the same moment.

**Inviter (shows QR):**
1. Generate `pairSecret` = 32 random bytes (`crypto.getRandomValues`), base64url.
2. Store a **pending pairing** in memory only (not localStorage): `{ pairSecret, createdAt }`. Expires after **10 minutes** or on first successful pairing (one-time use).
3. QR/link: `https://<user>.github.io/campfire/#pair=<myUserId>.<pairSecret>`
4. Join the **pairing room**: `roomId = derive('campfire/pair-room/v1', pairSecret)`, `password = derive('campfire/pair-pw/v1', pairSecret)`.

**Scanner:**
1. Parse fragment → validate → **strip it immediately** with `history.replaceState`.
2. Join the same pairing room.
3. Accept the peer only if its verified `userId === <inviterUserId from QR>`. Otherwise ignore and show "This code doesn't match."

**Both:**
4. When the peer appears, show a **confirm screen**: their fingerprint (3 words) large, plus a name field prefilled with the name they sent (send name via `makeAction('hello')`). Text: "Compare these words out loud. Do they match on both phones?" Buttons: **They match — save** / **Cancel**.
5. Only when **both** confirm (exchange `confirm` via action), each saves the contact and leaves the pairing room.
6. The scanner-side check (`userId` matches the QR) plus both fingerprints compared aloud = man-in-the-middle protection.

**Key derivation helper** (`src/crypto.js`, new, small, unit-tested):
```js
// HKDF-SHA-256 via WebCrypto. info = label string, ikm = secret bytes, salt = empty.
// Returns 32 bytes base64url. Same inputs → same output on every device.
export async function derive(label, secretB64url, ...parts) { ... }
```
Use it for every derived ID/password. Never concatenate secrets into IDs directly; never use `Math.random`.

"Join with code" (paste) stays as the fallback for the pairing link.

---

## C3. Contacts (new) — `src/contacts.js`

localStorage, key `campfire.contacts.v1`:

```js
{
  userId: '<friend userId>',
  name: 'Alex',                 // local nickname, editable
  pairSecret: '<base64url>',    // shared secret from pairing
  addedAt: 1763660000000
}
```

- Max 20 contacts in POC (`MAX_CONTACTS` in config).
- **Remove contact:** deletes the entry (and its secret), leaves its room, adds `userId` to `campfire.blocked.v1`. Re-adding a blocked user requires a fresh in-person pairing and an explicit "Unblock" confirm.
- **Lost/stolen phone:** friend removes the old contact; both re-pair in person with the new phone (new key, new fingerprint). Document this in README.
- Mute (§5.6) is replaced by Remove/Block for 1:1; drop the mute feature.
- Delete the "Remove & relight" stretch (§5.7) — not needed for 1:1.

---

## C4. §5.3 Room → **one private room per contact** (replace)

For each contact, while the app is open:

```js
const [a, b] = [myUserId, contact.userId].sort()
roomId   = await derive('campfire/chat-room/v1', contact.pairSecret, a, b)
password = await derive('campfire/chat-pw/v1',   contact.pairSecret, a, b)
joinRoom({ appId: APP_ID, password, maxUsers: 2 }, roomId)
```

- Only the two people holding `pairSecret` can find or decrypt the room.
- **Strict peer check:** in every chat room, accept state/actions only where `ctx.userId === contact.userId`. Any other userId: ignore its data and log a warning entry (code only) to the net panel.
- On app open: join all contact rooms (≤ 20). Online dot per contact from presence.
- `pagehide` → leave all rooms. `visibilitychange` → rejoin rooms with no peer after 5 s.
- Keep the one-active-tab lock.

`room.js` stays the **only** Trystero importer, but generalize its interface around **channels** (see C7) instead of a single room.

---

## C5. §5.4 Messages — keep the signed-slot model, add kinds

Same per-user slot per channel (`makeUserState('feed', …, { maxBytes: 65536, validate })`), with one change for forward compatibility:

```js
posts: [{ id, kind: 'text', text, ts }]
```

- `validate` accepts any `kind` that is a string of 1..16 chars `[a-z0-9-]`, and enforces size limits on every post (`text` ≤ 500 chars for now; total slot ≤ maxBytes).
- `merge` / rendering **only render known kinds** (`'text'`); unknown kinds are kept out of the UI silently. That way a future client can add kinds (e.g. `event`, `reaction`) without breaking older clients.
- Everything else in §5.4 stays (prune 24h / 50 posts, rate limit, `textContent` only, caught-up state).

Update `feed.js` tests accordingly (unknown kind passes validate, isn't rendered; bad kind string rejected).

---

## C6. UI changes (§5.1)

1. **Welcome:** name → "Add your first friend".
2. **Contacts (home):** list of contacts with online dot + last-message preview (from memory only). Buttons: **Add friend** (shows my pairing QR + "waiting for scan…" with countdown) · **Scan / paste code**.
3. **Pairing confirm** screen (C2).
4. **Chat:** 1:1 timeline + composer. Header: name · fingerprint · online state. Menu: **Remove contact**.
5. **Settings:** my name, my fingerprint, contacts management (rename, remove), blocked list (unblock), app version + build time.
6. **Net panel:** per contact: online, `direct` / hops, ping, last errors; plus "unexpected peers seen" counter.

---

## C7. Architecture for future sidecars (build the seams, not the features)

- `src/channels.js`: a channel registry. A channel = `{ id, type, roomId, password, members: [userId], label }`. POC creates only `type: 'direct'`. Future types: `'group'`, `'topic'`. `room.js` joins/leaves channels and exposes per-channel `post`, `onTimeline`, `onPresence`.
- Message `kind` field (C5) is the extension point for new content types.
- `makeAction` namespaces are prefixed per feature (`pair:hello`, `pair:confirm`) so later features don't collide.
- Leave a `docs/FUTURE.md` with one paragraph each (no code): groups from contacts; friend-of-friend introductions (vouched, max 2 hops); offline encrypted mailbox (DHT, k replicas, 7-day TTL); topic posts where an upvote = "I carry a copy" so popular posts live longer and downvoted ones fade; local moderation (each person/circle chooses what to carry and show; no global delete). Note the rule: **the global layer must never learn the social graph.**

---

## C8. Milestones — replace M2 and M3, adjust others

- **M1 — Identity:** unchanged, plus `crypto.js` (`derive`) with tests (deterministic, label-separated, order of a/b sorted).
- **M2 — Pairing & connect (riskiest):**
  - [ ] Pairing flow C2 incl. confirm screen, one-time + 10-min expiry, userId check.
  - [ ] Contacts store C3; per-contact rooms C4; presence; net panel.
  - **Done when:** phone A pairs with phone B **and** with a laptop Private window C. A sees both online. **B and C are not connected to each other and can't see each other** (privacy check). Then test A↔B with both on mobile data and record results.
- **M3 — 1:1 messages:** slot model with `kind` (C5), chat UI, caught-up state. Done when: messages both ways < 1 s on A↔B and A↔C independently; C never receives A↔B messages (check net panel / logs).
- **M4 — Polish:** remove contact + block/unblock, edge cases (emoji, RTL, 500/501 chars, clock skew), update banner, offline message. (Mute removed.)
- **M5 — Hardening:** unchanged, plus: test that a stranger with a valid-looking but wrong pairing link can't pair; test an expired (10 min) and a reused pairing code are rejected; add `docs/FUTURE.md`.

---

## C9. Field test checklist (§12) — replace items 1, 2, 6, 8, 12

1. I tap **Add friend** → friend scans my QR with the Android camera → Chrome opens → install → pairing screen appears on both.
2. We compare the 3 words out loud → both tap **They match** → we appear in each other's contacts.
6. Friend closes app; I send 3 messages; friend reopens → sees them (my phone held them).
8. I remove my friend → they no longer see me online; re-pairing requires scanning again.
12. Try pairing with an expired code (wait 10 min) and with an already-used code → both rejected.
13. (New) Pair me with a third device; confirm my two friends can't see each other or each other's messages.

---

## C10. Security additions (§6)

- Pending pairing secrets: memory only, one-time, 10-minute expiry.
- Contact `pairSecret`s live in localStorage (needed to reconnect). Document: a stolen unlocked phone exposes contacts until friends remove it; messages are not exposed (memory only).
- Never log `pairSecret`, derived passwords, or pairing links.
- Frame-busting check at startup: `if (window.top !== window.self)` → render nothing except "Open Campfire directly."
- `turnConfig`: optional value in `config.js`, default none, passed through by `room.js`. No TURN credentials in client code.
