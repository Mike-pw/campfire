# Campfire V1 — launch spec (DRAFT, 2026-11-22)

Status: **draft for Mike to lock.** Items marked **[decide]** need an answer; items marked
**[build]** are still to do before V1. Once locked, anything not in "V1 does" waits for V1.x,
and every V1.x must keep working with V1 (section 5).

---

## 1. What Campfire is

A messenger for people who have **met in person**. You add someone by scanning a code on their
phone while you're together. Messages go **phone to phone**, end-to-end encrypted, and exist
**only on the devices of the people in the conversation**. No accounts, no phone numbers, no
company in the middle, and the people using Campfire are its network.

### Guiding principles (decided)

1. **Every connection starts in person.** No remote pairing, no directory, no "people you may know".
2. **Nothing about you is shared without your consent.** No read receipts, no online status, no
   typing indicators, no location. You choose what to share (a message, a reaction, "Going").
3. **Messages live only on people's devices.** Never on a server, not even encrypted.
4. **The users are the infrastructure.** Not Big Tech, and not Campfire the project. Anything
   central must be optional, replaceable, and unable to read anything.
5. **Help people's lives, don't take them over.** No feeds to scroll, no streaks, no engagement
   tricks. Async is fine: if what friends share is worth it, people will open the app.
6. **Small, text-first, long-lived.** Every feature must justify its weight. V1 should be able to
   run unchanged for years.
7. **Old and new versions always work together** (section 5).

---

## 2. V1 does

| Area | What it does |
|---|---|
| **You** | One identity per device, created on the device. A name you choose. Three "words" that friends compare to verify you. |
| **Adding friends** | In person only: scan a *living* QR (it changes every 5 s, so a screenshot is useless) and compare words aloud. Optional NFC tap on Android. |
| **1:1 chat** | Text and emoji (500 characters), tappable links (no previews), **Sending… → Delivered** (reached their phone, never "read"). **[build] Reactions.** |
| **Groups** | Formed in person (everyone scans one code) or by vouching (invite a friend you've met). Topics, comments, 👍/👎 votes, sort by votes or time. Types: **Open**, **Close circle** (everyone has met everyone), **Sealed circle** (fixed members; ends if anyone leaves). |
| **Vault** | A group's shared notes that open only when every key holder is together in person. |
| **Plans** | **[build] Event card:** what / when / where, in a 1:1 chat or group. Going · Maybe · Can't. "Map" opens your own maps app; "Add to calendar" opens your own calendar app pre-filled. The creator can edit or cancel. |
| **Keeping messages** | On your device for 1, 7 or 30 days (your choice; default 7). "Forget all messages". |
| **Friends network** | Your app relays for friends while it's open, and carries group posts for members who were away ("Carry for friends", on by default, can be switched off). |
| **Notifications** | Android app only, created on the phone itself (no push server). **[decide]** default on/off and how loud. |
| **Safety** | Block someone. Plain-language errors ("Couldn't light that message"). |
| **Updates** | The Android app offers "A new Campfire app is ready" when a newer one exists. |

---

## 3. V1 does NOT do (by design)

- **No accounts, phone numbers or email.** No contact upload, no directory, no search for people.
- **No read receipts, online status, last seen or typing indicators.**
- **No push servers** (Google/Apple push). Notifications are made on the phone.
- **No message storage on any server**, including backups. Lose the phone and you lose its messages.
- **No link previews and no auto-loading images.** Campfire never fetches a link.
- **No photos, files, voice notes, or calls.** Text-first. (Big files: use Quick Share, LocalSend
  or a cable. A "family of apps" could reuse Campfire's trust later.)
- **No location permission.** Places are text you type.
- **No remote pairing** (video-call pairing is a possible later, clearly labelled, lower trust).
- **No ads, analytics, crash reporting or tracking of any kind.**
- **No central moderation.** Groups are small and made of people who've met; block and leave are the tools.
- **Not yet (post-V1):** one identity across your devices, social recovery, 1:1 messages carried
  by mutual friends, "hold the flame" (relay after swipe-away), a native iPhone app.

---

## 4. Infrastructure: what exists, who runs it, what it can see

Honest summary: on today's internet, two phones that have just woken up need *some* reachable
meeting point to find each other (phones on mobile data can't be reached directly). Campfire's
goal is that no such point is **ours**, **required** or **able to read anything**.

| Piece | Run by | Used for | Can see | If it disappears |
|---|---|---|---|---|
| **Signalling relays** (5 public Nostr relays) | Independent volunteers/companies | Helping two phones find each other | IP addresses, timing, an encrypted handshake for a random-looking room name. Not who you are, not messages | With all 5 gone, new connections fail. Any 1 is enough |
| **STUN** (Cloudflare public STUN) | Cloudflare | Each phone learning its own public address | IP addresses | Some direct connections fail; others still work |
| **TURN relay** (Cloudflare, via our Worker `/api/turn`) | Cloudflare (our account) | Last-resort forwarding when no direct path works | IP addresses, encrypted packets it can't read | Phones behind strict networks can't connect to each other directly |
| **Website** (Cloudflare Worker) | Us | Serving the app (web, iPhone, *and currently the Android app's screens*), the APK, the TURN credentials | IP addresses of people loading the app | **Today: the Android app stops working too.** See decision D1 |
| GitHub + CI | Us | Development only | Code | Nothing for users |

**Long-term (post-V1) direction:** friends' devices introduce and relay for each other
(replacing TURN and mostly replacing signalling); the relay list is shared friend-to-friend so
no single list is authoritative; updates pass phone to phone (Android verifies our signature).

### D1. Bundle the app's code into the Android app **[decide] — recommended: yes, before V1**

Today the Android app loads its screens from the website. That makes updates instant, but it
means (a) the website is a central point the app can't live without, and (b) whoever controls
the website controls every user's app (a trust risk). Bundling the code into the APK fixes
both; the cost is that every change needs a new APK (offered by the in-app update card, and
later passed phone to phone). **Do the compatibility fixes (section 5.3) first**, while updates
are still instant, then bundle.

iPhone (Home Screen web app) and desktop (web app) always load from a website: that's how web
apps work. A native iPhone app means the App Store; a desktop download app is possible later.

---

## 5. The compatibility contract (the part that makes a long-lived V1 possible)

Goal: **a V1 phone and a V5 phone can still talk**, in both directions, and an old phone never
breaks because of something new. Everything new must *degrade gracefully* on older versions.

### 5.1 Frozen in V1 (never change meaning)

- **Pairing codes:** `#pair=` / `#join=` / `#vault=` + secret + living-frame suffix.
- **Room derivation labels:** `campfire/chat-room/v1`, `chat-pw/v1`, `pair-room/v1`,
  `pair-pw/v1`, `group-room/v1`, `group-pw/v1`, `group-id/v1`, `APP_ID`.
- **1:1 slot:** `{ v: 1, name, posts: [{ id, kind, ts, body }] }`.
- **Group slot:** v2 `{ v, name, admitted, votes, posts, keys, vt, vsig }`; v1 still read.
- **Post kinds and bodies:** `text`, `invite`, `got`; group `topic`, `comment`, `seal`,
  `dissolve`, `vaultdef`, `vaultnote`; signature bytes per kind (`signing.js`).
- **Carry actions** (`carry:have` / `carry:give`), vault actions, welcome/invite formats.
- **Trystero 0.27 wire protocol** (pinned). Upgrading Trystero is a protocol change: only after
  a test proves the new version talks to the old one.

### 5.2 Rules for every future version

1. **New features are new post kinds.** Never new top-level slot fields, never new fields in an
   existing kind's body. (Old versions check these exactly and would reject the whole slot.)
2. **Every version accepts and ignores kinds it doesn't know** (≤ 2 KB body), signed or not.
3. **Status-like data is one post per person, replaced** (like `got`): reactions, RSVPs. Each
   person's slot holds only 50 posts, so per-item status posts would push out real messages.
4. **New versions read every V1 format forever** (posts expire in ≤ 30 days anyway; stored
   contacts, groups and keys must load forever).
5. **Names with `/v1` never change meaning.** A new scheme gets `/v2` and both are supported.
6. **Golden fixtures:** a frozen set of real V1 messages lives in `tests/fixtures/v1/`; every
   future build must accept them, and V1's validator must accept the fixtures of every new kind.

### 5.3 Fixes needed before V1 is frozen **[build]**

Found while writing this spec. All are website-only today; after D1 they'd need everyone to
update, so do them first.

- **C1. One bad post shouldn't silence a person.** Today one malformed post makes the whole
  slot invalid. Validators should drop bad *posts* and keep the rest (top-level stays strict).
- **C2. Carry what you don't understand.** Carrying (and signature checking) only works for
  kinds this version knows. Add one **generic signature form** for all new kinds (canonical
  JSON of `{ id, kind, ts, body }`), so old phones can verify and carry new kinds (events,
  reactions) for friends.
- **C3. Golden fixtures** (5.2 rule 6) + a test that runs the V1 validators over future kinds.
- **C4. Document limits as part of the contract** (section 7), since older phones enforce them.

### 5.4 New V1 kinds (specified now, so they're frozen with V1) **[build]**

- `react` (one per person per conversation, replaced):
  `{ on: { "<authorId>:<postId>": "<emoji>" } }` — at most 40 entries; an empty string removes one.
- `event`: `{ eid, title, start, end?, tz, place, note?, cancelled? }`
  — `start`/`end` are epoch ms, `tz` an IANA zone (shown in your own zone), `place` free text
  (≤ 200), `note` ≤ 500. An edit is a newer `event` with the same `eid` from the same author.
- `rsvp` (one per person per conversation, replaced): `{ on: { "<authorId>:<eid>": "yes" | "maybe" | "no" } }`.
- In groups all three are signed with the generic form (C2) and carried.

---

## 6. Platforms and distribution

| Platform | V1 app | How people get it |
|---|---|---|
| Android | Native app (Capacitor), release-signed | Download from the website ("get the app" page), in-app update card |
| iPhone | Web app added to the Home Screen | Website → Share → Add to Home Screen |
| Computers | Web app | Website |

Not using the Play Store or App Store for V1 (**[decide]** confirm).

---

## 7. Limits (part of the contract: older phones enforce these)

Friends: 20 · Groups: 10 · Group members: 20 · Message: 500 characters · Topic title 120 /
text 2,000 · Comment 1,000 · Posts kept per person per conversation: 50 · Slot size: 64 KB ·
Unknown-kind body: 2 KB · Keep messages: 1 / 7 / 30 days.
**[decide]** Are 20 friends and 20 members right for launch? Raising limits later is
compatible only if old phones accept the larger numbers, so pick generous limits now (e.g.
100 friends / 50 members) even if the UI shows fewer.

---

## 8. Remaining work to reach V1 (proposed order)

1. **Compatibility fixes C1–C4** (website-only, instant).
2. **Reactions** and the **Event card** (website-only, plus one small native piece for "Add to
   calendar" → Android 0.5.0).
3. **Limits** decision applied.
4. **Bundle code into the Android app (D1)** and make it 1.0.0.
5. **Field test** with real friends for 1–2 weeks; fix only bugs.
6. **Lock V1.** Tag it, freeze the formats, publish this spec.

## 9. Decisions for Mike

- **D1** Bundle the Android app's code (no website dependency)? *Recommended: yes.*
- **D2** Notifications: default on or off? Buzz, quiet, or 1:1 only?
- **D3** Limits: keep 20/20 or raise to e.g. 100 friends / 50 members?
- **D4** No app stores for V1: confirm.
- **D5** Anything in "does NOT do" you want moved into V1 (or vice versa)?
