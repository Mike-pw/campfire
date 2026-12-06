# Campfire V1 — launch spec (decisions locked 2026-11-22)

Status: **scope and decisions locked by Mike; build in progress.** Items marked **[build]** are
still to do. Mike's rule: **build as if V1 is all there is and ever will be**, even if it takes a
year. Prefer tried-and-true, decades-old standards (hyperlinks, `geo:` URIs, iCalendar, Unicode,
WebRTC, standard cryptography) over anything trendy, and link out to the tools people already
use instead of rebuilding them. A V2 stays possible, but nothing should need one.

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
8. **A few building blocks, used many ways** (Mike, 2026-11-22). Not a feature per use case:
   small core pieces (plans, notes and lists, claims, draws, "surprise for…") that people combine
   for whatever their life needs: Secret Santa, a shower registry, chores, borrowing a ladder,
   "Up for grabs / Looking for". Everything should **bring out the best in people**: helpful and
   generous, never score-keeping (no favour ledgers, no points), never a way to shut someone out.
   Small groups who know each other make this work.
9. **Built for people as they are** (Mike, 2026-11-22). Not for beings with infinite memory,
   attention and friends. Conversations fade like real ones (messages are kept days, not
   forever; what matters is kept on purpose: plans, notes, special days and their memories).
   Circles stay human-sized (~150, Dunbar's number; quiet friends become Embers, never dropped).
   No endless feeds, nothing that demands attention. The app reinforces the good moments
   instead of recording everything.

---

## 2. V1 does

| Area | What it does |
|---|---|
| **You** | One identity per device, created on the device. A name you choose. Three "words" that friends compare to verify you. |
| **Adding friends** | In person only: scan a *living* QR (it changes every 5 s, so a screenshot is useless) and compare words aloud. Optional NFC tap on Android. |
| **1:1 chat** | Text and emoji (500 characters), tappable links (no previews), **Sending… → Delivered** (reached their phone, never "read"). **[build] Reactions.** **[build] Carried by mutual friends**: sealed envelopes that friends you share hold and pass on, so a message arrives even if you and the sender are never online at the same time (only the recipient can open it; carriers can't tell who it's for). |
| **Messaging basics** | **[build]** Reply to a specific message (quoted). Unsend or edit your own message (removed/updated on friends' phones as they sync; honest limit: can't undo what someone already saw). Search the messages kept on your own phone. **Mentions:** `@name` in a group marks that conversation with "@" on the other person's home screen and highlights the post; no notification, they see it when they next open Campfire. |
| **Personal** (was "Just me") | Your own plans, notes and lists: kept encrypted on this phone, never sent to anyone, never deleted by the message-retention setting or "Forget all messages". (Later: synced to your own devices.) |
| **Home** | Tabs: **Chats** ("Personal" pinned first, then friends and groups), **Plans** (Now / Today / This week / Later), **Notes**, **Polls**: each gathers that kind across every conversation, labelled with where it lives. |
| **Faces** | **[build]** Everyone picks an **emoji + colour** as their picture (text, so it's tiny and private; no image uploads or downloads). Groups get their own emoji and a group-shaped icon, so a chat and a group never look alike. You can give a friend your own nickname/emoji on your phone only. |
| **Introductions** | **[build]** "Sam, meet Alex": introduce two friends **you've met in person**; both must accept. They're labelled "introduced by Mike", not "met in person". **One level only:** an introduced friend can never be introduced onward by anyone. |
| **Groups** | Formed in person (everyone scans one code) or by vouching (invite a friend you've met). Topics, comments, 👍/👎 votes, sort by votes or time. Types: **Open**, **Close circle** (everyone has met everyone), **Sealed circle** (fixed members; ends if anyone leaves). |
| **Vault** | A group's shared notes that open only when every key holder is together in person. |
| **Plans and decisions** | **[build] Shared lists** (groceries, to-dos, set lists): anyone in the chat or group can add and tick items. **[build] Polls**, including **"Find a time"** (an event with 2–3 possible times; the winner becomes the event). Polls and group 👍/👎 use a **secret ballot**: nobody, not even the creator, can see who voted what, and each member can only vote once (section 5.5). **[build] Event card:** what / when / where, in a 1:1 chat or group. Going · Maybe · Can't. "Map" is a standard `geo:` / map link that opens your own maps app; "Add to calendar" is a standard iCalendar (`.ics`) event your own calendar app opens. The creator can edit or cancel. |
| **One you, many devices** | **[build]** Link your phone and computer in person (scan between your own devices). Friends see one "you"; messages reach all your devices. |
| **Social recovery** | **[build]** Choose a few friends who each hold a piece of your recovery secret. Lose your phone, meet enough of them in person, and your identity and friends come back on a new phone. |
| **Embers** | **[build]** Friends you haven't talked to in ~3 months fold into a quiet "Embers" list; the app checks in with them a few times a day instead of staying connected. Opening their chat relights them. Nobody is dropped or told anything. |
| **Keeping messages** | On your device for 1, 7 or 30 days (your choice; default 7). "Forget all messages". |
| **Friends network** | Your app relays for friends while it's open, and carries group posts (and sealed 1:1 envelopes) for people who were away ("Carry for friends", on by default, can be switched off). **Hold the flame** (Android, 0.7.0): optional setting to keep relaying after you swipe the app away. |
| **No notifications** | Campfire never interrupts you. Nobody can consent to being interrupted by someone else, so it doesn't happen: you open Campfire when *you* think of it, and new messages are already waiting (unread conversations shown in bold). **[build]** remove the 0.4.0 notifications. |
| **Safety** | Block someone. Plain-language errors ("Couldn't light that message"). |
| **Updates** | The Android app offers "A new Campfire app is ready" when a newer one exists. |

---

## 3. V1 does NOT do (by design)

- **No accounts, phone numbers or email.** No contact upload, no directory, no search for people.
- **No read receipts, online status, last seen or typing indicators.**
- **No notifications and no push servers.** Campfire never interrupts you.
- **No app stores, ever** (Play Store, App Store).
- **No message storage on any server**, including backups. Lose the phone and you lose its messages.
- **No link previews and no auto-loading images.** Campfire never fetches a link.
- **No photos, files, voice notes, or calls.** Text-first; share links instead (e.g. a shared
  album in the photo app you already use). Calls need ringing (D2) and online status; plan one
  with an Event card and use any call app. (Big files: use
  Quick Share, LocalSend or a cable. A separate "family" app could reuse Campfire's trust later.)
- **No location permission.** Places are text you type.
- **No remote pairing** (video-call pairing is a possible later, clearly labelled, lower trust).
- **No ads, analytics, crash reporting or tracking of any kind.**
- **No central moderation.** Groups are small and made of people who've met; block and leave are the tools.
- **No translations**: the app's own text is English (messages work in any language).
- **No native iPhone app** (that would need the App Store). iPhone uses the Home Screen web app.
- **No pairing over video calls**: every connection starts in person.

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

### D1. Bundle the app's code into the Android app — **done (0.5.0, 2026-11-22)**

Today the Android app loads its screens from the website. That makes updates instant, but it
means (a) the website is a central point the app can't live without, and (b) whoever controls
the website controls every user's app (a trust risk). Bundling the code into the APK fixes
both; the cost is that every change needs a new APK (offered by the in-app update card, and
later passed phone to phone). **Do the compatibility fixes (section 5.3) first**, while updates
are still instant, then bundle.

iPhone (Home Screen web app) and desktop (web app) always load from a website: that's how web
apps work, and with no app stores ever, **iPhone users will always depend on a website**. To
keep that light: the site is plain static files that anyone could host or mirror.

### D6. Signalling that outlives trends **[build]**

Nostr (2020) is the youngest piece Campfire relies on. For V1: (a) friends' phones share the
relay addresses that work for them, so the list can change without an app update, and
(b) evaluate a second, older standard for signalling (MQTT, an ISO standard) so Campfire
doesn't depend on one ecosystem. TURN stays on our Cloudflare account; if it ever goes away,
most connections still work directly and the rest fall back to relaying through friends.

**A fresh peer id in every room (2026-12-05).** Trystero 0.27 gave a phone one peer id for all
its rooms, sent in the clear in every signalling message, so anyone reading the public relays
could see that one phone was in rooms A, B and C and who shared a room with it. Patched
(`patches/@trystero-p2p+core+0.27.0.patch`, applied by `patch-package` on install): each room
makes its own endpoint key. The user id (identity key) is unchanged and is only shown to the
other side after the encrypted handshake. Checked: two rooms get different ids; two browsers
still connect over the public relays and verify each other's user id. A relay operator can
still link rooms through the shared connection (not claimed in V1).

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
2. **Every version accepts and ignores kinds it doesn't know** (≤ 8 KB body), signed or not,
   and carries signed ones for friends.
3. **Status-like data is one post per person, replaced** (like `got`): reactions, RSVPs. Each
   person's slot holds only 50 posts, so per-item status posts would push out real messages.
4. **New versions read every V1 format forever** (posts expire in ≤ 30 days anyway; stored
   contacts, groups and keys must load forever).
5. **Names with `/v1` never change meaning.** A new scheme gets `/v2` and both are supported.
6. **Golden fixtures:** a frozen set of real V1 messages lives in `tests/fixtures/v1/`; every
   future build must accept them, and V1's validator must accept the fixtures of every new kind.

### 5.3 Fixes needed before V1 is frozen (done 2026-11-22)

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

### 5.4 V1 message formats (all new kinds) **[build]**

Every new feature is a **post kind** in the existing envelope `{ id, kind, ts, body }` (groups:
plus `sig`, generic canonical form, rule C2). Older phones ignore kinds they don't know and still
carry them. Shared conventions:

- **ref** = `"<authorUserId>:<postId>"` (the form `comment.on` already uses). An event, list or
  poll is referred to by `"<authorUserId>:<eid|lid|pid>"`, its stable id, not by post id.
- **Stable id** (`eid`, `lid`, `pid`, `iid`): 12 base64url characters, chosen by the author.
  A newer post with the same stable id **from the same author** replaces the older one (edits).
- **One-per-person posts** (marked ①): each person keeps at most one in a conversation (or one
  per list/poll) and replaces it with a new `id` when it changes; readers keep the newest by `ts`
  per author. This keeps status from crowding real messages out of the 50-post slot.
- **Text limits:** message/reply 500, title 120, place 200, note 500, list item 200, poll
  option 100 characters. Every body ≤ 8 KB.
- **Only the author** can edit or unsend; a ref whose author isn't the poster is ignored.

| Kind | Where | Body | Notes |
|---|---|---|---|
| `reply` | 1:1, group | `{ re: ref, text, on?: topicRef }` | Quotes `re`. In groups `on` names the topic, and the reply shows in that topic's thread. Text ≤ 500 in 1:1, ≤ 1000 in groups (like comments). |
| `edit` | 1:1, group | `{ re: ref, body }` | `body` must be valid for the original post's kind. Newest edit wins; shown as "edited". |
| `unsend` | 1:1, group | `{ re: ref }` | Hides and deletes `re` on every phone that receives it (also carried). Honest limit: can't undo what was already seen. |
| `mention` | group | `{ re: ref, who: [userId] }` | Sent next to a topic/comment/reply that mentions people (≤ 20). Marks the group with "@" for them, no notification. |
| `profile` ① | 1:1, group | `{ emoji, color }` | Your face: one emoji (≤ 16 UTF-16 units; `''` = show my initial) and a colour index 0–11 from a frozen palette. |
| `gprofile` ① | group | `{ emoji }` | The group's face; only the creator's counts. |
| `reacts` ① | 1:1, group | `{ on: { ref: emoji } }` | Your reactions, ≤ 40 (oldest dropped). Empty object = none. |
| `event` | 1:1, group | `{ eid, title, start, end?, allDay?, tz, place?, link?, note?, cancelled?, every? }` | `start`/`end` epoch ms; `tz` IANA zone (≤ 64); `link` an https URL (map pin, venue, tickets). "Map" opens `link`, else a standard `geo:0,0?q=<place>` link (Android) or an OpenStreetMap search (computers); "Add to calendar" opens the phone's calendar pre-filled (Android, no permission) or downloads an iCalendar (RFC 5545) file. The author re-shares an upcoming plan every 3 days (same `eid`, newer copy) so it outlives message retention. `every` (2026-11-22) = `week` / `2weeks` / `month` / `year`: a repeating plan, shown at its current or next date (the 31st falls on the last day of shorter months) and added to calendars as a series (RRULE). Answers apply to the series. Plans list as Now / Today / This week / Later. **Special days** = all-day plans with `every: year` (birthdays, anniversaries, friendiversaries, a group's holidays; the kind is an emoji in the title). Each starts with a **Memories** note (a `list` whose `lid` is the plan's `eid` reversed), where anyone adds a line a year ("2026: …"). |
| `rsvps` ① | 1:1, group | `{ on: { eventRef: "yes" \| "maybe" \| "no" } }` | Visible to the conversation: answering is a choice. |
| `list` | 1:1, group | `{ lid, title, closed? }` | A shared **note or list** (same thing: a list is a note whose lines are to-dos). Creates, renames or (`closed`) removes it. A line whose text starts with `[ ] ` is a to-do (plain-text convention); others are plain lines; you can edit your own lines. The creator re-shares it every 3 days while open, and everyone re-shares their items, so lists outlive retention. |
| `items` ① per list | 1:1, group | `{ list: listRef, add: [[iid, text, addedAt]], marks: { "<adder>.<iid>": [state, ts] } }` | Items *you* added, plus your ticks. `state` = `open` / `done` / `gone`; the newest `ts` across everyone wins. Anyone in the conversation can add and tick. |
| `iflags` ① per note | 1:1, group | `{ list: listRef, on: { "<adder>.<iid>": [{ star?: true, due?: "YYYY-MM-DD" }, ts] } }` | **⭐ important and due dates** (D7) on a note's lines. Anyone sets them; per line the newest `ts` across everyone wins; `{}` clears both. A due date is a calendar day with no time zone. Lines due today or earlier and not done show in **Now & today**. **Headings** need no kind: a line whose text starts with `# ` is a heading (plain-text convention, like `[ ] `); in a List, done lines sink within their heading's section. |
| `ntype` ① per note | 1:1, group | `{ list: listRef, type }` | A note's type: `text`, `list` (every line a checkbox; done lines sink) `asks` (asks & offers: lines start 🙏 or 🤝; others reply with a claim, "I can help" / "I'll take it", shown "with Ben since Nov 3"; the line's author marks it done; no points, no ledger) or `wish` (a wish list: claims on it go into a **Surprise for** its owner, so others see what's taken and the owner doesn't until it's revealed; a space is started, revealed in 60 days, if none is open). Only the note's maker's newest counts. Notes without one: List if every line is a to-do. |
| `norder` ① per note | 1:1, group | `{ list: listRef, order: ["<adder>.<iid>"] }` (≤ 500) | The order of a note's lines. Anyone can arrange; the newest across everyone wins. Lines not in it follow, as added. |
| `claims` ① per note | 1:1, group | `{ list: listRef, on: { "<adder>.<iid>": ts } }` | Lines I've taken on ("I'll bring it", "I'm getting this"). Everyone sees who took what, in the order they took it; letting go removes it. A plan's **"who's bringing what"** list is the List its maker creates with the plan's own id (`lid` = `eid`, so its ref equals the plan's). |
| `rides` ① per plan date | 1:1, group | `{ plan: eventRef, at, drive?: { there?, back? }, seat?: { there?, back? }, need?: ["there" \| "back"] }` | **Rides** (D8): for one date of a plan (`at` = that occurrence's start; a one-off plan's rides count whatever its date). Per way, one of: I drive (`drive`: 1–8 free seats), I ride with someone (`seat`: the driver's user id) or I `need` a seat. Seats fill first come, first served by `ts`; whoever doesn't fit, or whose driver answered "Can't", needs a seat again. Anyone answering "Can't" drives and rides nobody. A repeating plan suggests "up next to drive": someone going who hasn't driven for it lately (by date, from posts still on the phone). There is no count of who drove how often. Re-shared every 3 days while the date is ahead. |
| `fday` | 1:1, group | `{ fid, title, opts: [start], allDay, tz, closed?, chosen? }` | **Find a day**: 2–21 days (or times) to choose from. Newest version per author + `fid`; the organiser closes it with `chosen` when it becomes a plan. One plan (D13): the plan and the find it came from are matched by organiser and date (`chosen` = the plan's first start), so the plan shows who said that day works and hasn't answered yet, and the find links to its plan. |
| `favail` ① per find | 1:1, group | `{ find: findRef, on: { "<start>": "yes" \| "maybe" \| "no" } }` | My answers, shown **by name** (scheduling needs to see who can make what; polls stay the secret ballot). Best = most yes, then maybe. |
| `chip` | 1:1, group | `{ cid, title, goal, cur?, closed? }` | **Chip in**: a goal (cents; `cur` ISO 4217) people put money toward. Campfire never moves money. Newest version per author + `cid`. |
| `pledge` ① per chip | 1:1, group | `{ chip: chipRef, amount, paid }` | What I'll put in (cents; 0 = taken back) and my own "sent" tick. Shown by name. |
| `draw` | group | `{ did, title, opts, pick, phase, who?, skip? }` | **Draw a winner** (draws.js): `phase` open → reveal (`who` = everyone whose phone committed, frozen) → done (`skip` = never revealed). Result: SHA-256 of every participant's reveal (sorted by id) seeds a Fisher–Yates shuffle of `opts`; the first `pick` win. Same on every phone; nobody can steer it. |
| `dcommit` ① per draw | group | `{ draw: drawRef, c }` | `c = SHA-256(r)`, r = 32 random bytes kept on the phone. Posted automatically when a phone sees an open draw. |
| `dreveal` ① per draw | group | `{ draw: drawRef, r }` | Posted automatically once drawing starts, by those in `who`. Only reveals matching their commitment count. |
| `dnames` | group | `{ did, title, people, sealed, note? }` | **Draw names** (Secret Santa): the organiser's phone matches people (never themselves or a kept-apart partner) and seals `{ gives }` for each person's ballot key (`ballot.js` sealFor); ≤ 40 people. Honest limit: the organiser's phone made the matches (it keeps nothing). |
| `skeys` ① per space | group | `{ for, kid, until, keys: { userId: { e, iv, ct } } }` | **Surprise for…** (surprise.js): a hidden space for one person (`for`), in groups of ≤ 30. A random key sealed for each *other* member's ballot key; whoever holds it re-shares it to members who joined later. Nobody can make one for themselves. |
| `sealed` | group | `{ for, kid, iv, ct, tag? }` | Any post (plan, note, chip-in, claims…) inside the space, AES-GCM with the space key (associated data `campfire/surprise/v1:<for>:<kid>`). One-per-person posts carry `tag` = HKDF(key, singleId), so the newest replaces the last without revealing anything. |
| `skey` ① per space | group | `{ for, kid, key }` | The space's key, published by any holder once `until` has passed: then that person sees everything too. Nothing stays hidden. |
| `notme` ① per claim | group | `{ to }` | **That's not me**: a member's old phone disputes a move to `to` claimed in its name, within 7 days. Members swap the old id back and never accept that move again (`refusedMoves`). In 1:1, the same happens with actions `mv:seen` (a friend tells the old phone) / `mv:no` (the old phone answers) in the old room. |
| `iam` ① | group | `{ name }` | My name in a group, signed, for members who only hear from me through friends (groups over friend links). Their own group record's name wins. |
| `present` ① per ceremony | group | `{ sid, ids }` | A ceremony host's signed list of who was there together, so members who met in person can open private links to each other. |
| `pin` ① per item | group | `{ on: ref, what: post \| note, pinned }` | Pinned to the top of a group ("our setlist and YouTube channel"). Any member pins or unpins; the newest from anyone wins; 3 show, newest first. |
| `capsule` | 1:1, group | `{ cid, title, opens, iv, ct, k, holders: { userId: { e, iv, ct } } }` | **Time capsule** (capsule.js): a message sealed now and opened on a date. AES-GCM with a random key; the key is split (Shamir) into a piece per member (≤ 30), each sealed for their ballot key; `k` = 2 in small groups, 3 from 5 members. |
| `cpiece` ① per capsule | 1:1, group | `{ cap: capsuleRef, x, y }` | My piece, released by my phone after `opens`. Once `k` are out, everyone can read it. Opening early would take `k` members cheating together. |
| `mycapsule` | Personal only | `{ cid, title, opens, text }` | A note to my future self, never sent; shown after its date (trusts the phone's clock). |
| `poll` | group | `{ pid, q, opts: [text], multi, open, closes, ring: [bkey], when? }` | ≤ 10 options; `multi` = several choices; `open` = members may add options; `closes` epoch ms (creator closes early with a newer version); `when: true` = "Find a time" (options are epoch-ms times; the winner can become a plan); `ring` = the members' ballot keys when the poll was made (only they can vote). Groups only: in a 1:1 chat the other person could always tell your vote. |
| `popts` ① per poll | group | `{ poll: pollRef, opts: [[oid, text]] }` | Options added by members when `open` (≤ 20 in all). |
| `bkey` ① | group | `{ pub }` | My ballot key's public half (ristretto255). The secret half never leaves my phone. |
| `intro` | 1:1 | `{ iid, who, name, secret }` | "Meet Alex": sent by the introducer to both people; `secret` seeds their new private room. Both must accept. Contacts made this way are marked "introduced by …" and **can't be introduced onward** (one level). |
| `link` | 1:1 | `{ devices: [userId] }` | "These are all my devices" (one you, many devices). Friends' apps accept the listed devices into the same conversation and show them as one person. |
| `relays` ① | 1:1 | `{ urls: [wss URL] }` | Signalling relays that work for you, shared friend to friend (D6). ≤ 10. |

**Not posts** (they travel as their own actions, never in anyone's slot):

- **Ballots** (5.5): `{ poll: pollRef, choice: [optionKey], n, ki, c, s }`. Delivered with the
  group actions `bal:fwd` (voter → relay, sealed for the holder), `bal:hold` (relay → holder)
  and `bal:pub` (everyone, once the poll closes). One counts per key image `ki` (highest `n`
  wins, so you can change your vote until the poll closes).
- **1:1 envelopes** (carried by friends, `mailbox.js`): `{ id, tag, iv, ct, exp }`. `tag` =
  first 22 characters of `derive('campfire/mailbox-tag/v1', pairSecret, day)` (changes daily, means
  nothing to anyone else); `ct` = AES-GCM of `{ from, post }` under
  `derive('campfire/mailbox-key/v1', pairSecret)`, with the tag as associated data; `exp` ≤ 7 days.
  When a friend is away, every 1:1 post (including `got`, so "Delivered" travels too) is also
  sealed into an envelope and handed to everyone online. Envelopes are exchanged with the
  actions `env:have` (my ids) / `env:give` (what you lack) in **every** room, 1:1 and group.
  Phones keep at most 5,000 envelopes / 4 MB (`env:sync` lists them all; `env:have` only the newest 200, for older apps), pass new ones on at once, and **share the whole pool**: nobody asks for "their"
  envelopes, so no carrier learns who talks to whom; each phone quietly opens the ones it can.
  Not agreed yet (D11) = only open your own, carry nothing of others'.
  - **v2, changing keys** (`mailchain.js`, docs/CHANGING_KEYS.md; same envelope shape, so every
    carrier passes both). Each friendship has a key chain: `chain(d+1) = derive(
    'campfire/mailbox-chain/v2', chain(d))`; a phone keeps only days today − 8 … today + 1 and
    steps past (destroys) older ones. Tag = first 22 characters of
    `derive('campfire/mailbox-tag/v2', chain(d))`, key = `derive('campfire/mailbox-key/v2',
    chain(d))`. When both are online, at most once a day, the 1:1 action `mb:fresh` `{ pub, day,
    re }` swaps one-time P-256 public keys (answer every one unless `re` is my own `pub`); new
    chain = `derive('campfire/mailbox-fresh/v2', ECDH, pairSecret, sorted pubs, min(day))`. The
    previous chain only opens copies already on their way, until they expire.
  - **No way back to v1:** a friendship that has a chain, any friend after a restore, and a
    friend who moved phones never seal or open v1 again (the pair secret is in the backup, so v1
    could be read or forged by whoever rebuilt it). Until fresh keys, their messages arrive
    directly. v1 stays only for friends who never had a chain (older apps). Chains are kept on
    the phone, never in the backup.
- **Recovery and moving phones** (`recovery.js`, `shamir.js`; design in 8b). An identity key
  can't be exported, so a new phone always gets a **new** user id; what moves is everything
  else.
  - *Backup* (JSON, sealed): `{ v: 1, ts, me: { userId, name, face? }, moveSecret, contacts:
    [{ userId, name, pairSecret, addedAt, via? }], groups: [{ id, name, secret, createdBy,
    members, names, type, addedAt }] }`. Sealed with AES-GCM under a random 32-byte recovery
    key, associated data `campfire/backup/v1:<bid>`.
  - *Piece* (what each friend met in person keeps for you): `{ v: 1, bid, ts, k, x, y, iv, ct }`
    = the sealed backup + share `(x, y)` of the recovery key (Shamir over GF(2^8), polynomial
    0x11b). `k` = 2 for exactly 2 friends (both needed), otherwise 3, however big the circle
    (Mike, locked 2026-11-22: "at most 3"); never with only 1 friend met in person. Phones
    accept pieces with `k` up to 5 (forward compatibility). A new generation (new key, new `bid`) is handed out when your friends, your
    groups or your name change. Sent in the 1:1 room with action `rec:piece`, acknowledged with
    `rec:ack { bid }`; a friend keeps only your newest piece.
  - *Recovery code*: `#recover=<newUserId>.<session>` + living frame, shown by the new phone.
    A friend's phone that scans it offers "help <name> recover" (they pick who's in front of
    them) and sends `rec:give { iv, ct, c, t }` in the room derived from the session secret:
    the piece sealed under `derive('campfire/recovery-session/v1', session)` with associated
    data `<newUserId>:<giverUserId>`. Your own old phone scanning it instead hands over the whole
    backup (`campfire/move-handover/v1`).
  - *Choosing who* (Mike, 2026-12-05): you can pick 2 to 7 friends met in person, like a
    recovery contact (2 or 3 → any 2 restore; 4 or more → any 3). Until you pick, everyone met
    in person holds a piece (any 3). Anyone who stops being a holder is asked to delete their
    piece (`rec:drop`, repeated until they answer `rec:ack { dropped: true }`), and the move
    secret is replaced; the backup keeps the last 3 replaced ones (`oldMoveSecrets`).
  - *Move commitments in 1:1* (2026-12-05): each phone sends each friend `mv:c { c }`,
    `c = SHA-256(derive('campfire/move-reveal/v1', moveSecret, '1:1:<friendId>', myUserId))`,
    and friends keep the newest. A move to them must then also carry `reveal`/`reveals` matching
    it, so a copy of the backup from before the move secret was replaced can't prove a move to
    any friend who has heard the new commitment.
  - *Telling a friend* (1:1): the new phone joins the old 1:1 room and sends
    `mv:hello { from, to, proof }`, `proof = derive('campfire/move/v1', pairSecret, from, to)`;
    the friend's phone answers `mv:ok` and **holds** the move (`heldmoves.js`, decided
    2026-12-04): the proof only shows someone has the backup, so for 3 days the chat stays with
    the old phone, which is told (`mv:seen { to }`) and can answer `mv:no { to }` ("That's not
    me": the move is dropped and that id refused) or `mv:yes { to }` ("It was me": switch now).
    Comparing the new phone's words in person also switches at once. After 3 days with one claim
    and no answer it switches by itself, then shows "<name> moved to a new phone: compare words
    when you next meet" and keeps the 7-day "That's not me" window. Two different claims for the
    same friend never switch by themselves: only words compared in person decide.
  - *Telling a group*: every member publishes a single post `mvc { c }` per group,
    `c = SHA-256(reveal)`, `reveal = derive('campfire/move-reveal/v1', moveSecret, groupId,
    userId)`. The new phone posts `moved { from, reveal, c }` (its own new commitment); members
    accept it only if `SHA-256(reveal)` equals `from`'s published `c`. (The group secret can't
    prove a move: every member has it.) The move secret is in the backup too, so each member's
    phone **holds** a valid move for 3 days, like 1:1 moves (2026-12-04): the old id still
    counts, its `notme { to }` drops the move for good, comparing the new phone's words in
    person switches at once, and two claims for one member never switch by themselves. Then
    `from` is swapped for the new id. Older apps still swap at once.

**Decided 2026-11-22:**

- **Q1 (reframed 2026-11-23, Mike: "not a popularity contest"):** the topic votes show as **🙏 Helpful** / **⚠️ Not sure** (about the information, never the person), posts are always newest first (votes never rank anything), a post that several people doubt shows "A few people aren't sure about this. Check the replies", and doubting invites "Say why? (optional)". Same `votes` records as before. Originally: **Group 👍/👎 on topics stay "totals only"**: the app shows totals and never who voted,
  but they're not a cryptographic secret ballot (they'd cost ~5 KB per vote in a 150-person
  group). Real decisions use **polls**, which are secret ballots (5.5).
- **Q2. The security policy allows any secure websocket (`wss:`)**, so friends can share relay
  addresses that work (D6). Messages are end-to-end encrypted either way.

### 5.5 Secret ballots (polls and group votes) **[build]**

Decided by Mike: nobody ever needs to know who voted what; what matters is **one person, one
vote**. Design: **linkable ring signatures (LSAG, 2004; used by Monero since 2014)** over the
group members' keys. A ballot proves "signed by *some* member" without saying which, and a
*key image* makes a second ballot from the same member detectable, so only one counts.

- **Self-contained:** built on **@noble/curves 2.4.0** + **@noble/hashes 2.4.0** (audited, MIT,
  approved by Mike 2026-11-22, pinned exactly), compiled into the app at build time. Nothing is
  fetched at runtime; the app never depends on the library's authors or any server.
- **Where a ballot appears must not reveal its voter:** ballots never go in the voter's own
  slot. They're handed to another member to carry (two hops, so no single member links ballot
  to voter) and published when the poll closes, so timing doesn't reveal votes either.
- **Size:** a ballot is about (members + 1) × 32 bytes (~5 KB at 150 members). That fits the
  8 KB body every V1 phone accepts for kinds it doesn't know (raised from 2 KB for this).
- **Honest limits:** with very few voters, totals can reveal votes ("3 of 3 said yes"); a
  member who is offline at close can't vote.

---

## 6. Platforms and distribution

| Platform | V1 app | How people get it |
|---|---|---|
| Android | Native app (Capacitor), release-signed, code bundled inside | Download from the website ("get the app" page); updates via the in-app card, later phone to phone |
| iPhone | Web app added to the Home Screen | Website → Share → Add to Home Screen |
| Computers | Web app | Website |

**No app stores, ever** (decided).

---

## 7. Limits (part of the contract: older phones enforce these)

Only limits that other phones check are part of the contract. Local limits (how many friends
or groups *you* keep) can change in any version.

| Limit | Value | Contract? |
|---|---|---|
| Group members | **150** (Dunbar's number) | Yes |
| Friends | **150** target (local; real capacity to be measured, helped by Embers) | No |
| Groups you're in | 10 → revisit after measuring | No |
| Message / topic title / topic text / comment | 500 / 120 / 2,000 / 1,000 characters | Yes |
| Posts kept per person per conversation | 50 | Yes |
| Slot size / unknown-kind body | 64 KB / 8 KB | Yes |
| Keep messages | 1 / 7 / 30 days | Yes (≤ 30) |

Not a popularity contest: Campfire is for the people you actually know.

---

## 8. Remaining work to reach V1 (proposed order)

1. ~~Compatibility fixes C1–C4 and group members → 150~~ done (`tests/compat.test.js`,
   `tests/fixtures/v1.json`).
2. ~~Remove notifications (D2)~~ done (PR #52).
3. ~~Message formats for everything below~~ specified in 5.4 (2026-11-22).
4. ~~Messaging basics: reply, edit/unsend, search, mentions, faces~~ done.
5. ~~Reactions, Event card, shared lists, polls/Find a time~~ done.
6. ~~Bundle the code into the Android app (D1)~~ done in 0.5.0: same web address (so identity
   and messages carry over), starts with no internet, TURN and update check via native requests.
7. ~~1:1 carried by friends (sealed envelopes)~~ done.
8. ~~Introductions (one level)~~ done.
9. **One you, many devices.**
10. **Social recovery** (8b): mostly built. Done: pieces held by every friend met in person
    (Settings → Recovery shows how protected you are); restoring on a new phone from friends'
    pieces or from your old phone ("I used Campfire before: restore"); friends' phones switching
    to your new id after a proof from the pair secret ("moved to a new phone" notice). Groups
    learn the new id too: every phone publishes a commitment per group (`mvc`, remembered by
    members past retention), and a restored phone's reveal (`moved`) swaps the old id for the
    new one everywhere, including close and sealed circles. Still to do: an end-to-end test on
    real phones.
11. **Secret ballots** (5.5).
12. ~~Embers~~ done (quiet ~90 days → folded section; 5-min check-ins every 6 h; relight on
    open; a message either way brings them back). Still to do: measure how many friends a phone
    can keep.
13. ~~Hold the flame~~ done in 0.7.0 (Settings → Hold the flame, off unless turned on): after a
    swipe-away the background service runs its own copy of Campfire (bundled code, same address,
    so same identity) on a private display nobody sees; opening Campfire hands back to the
    screen. Tested on a Galaxy S22: process, relay connections and WebRTC kept after swipe-away;
    clean hand-back on reopen.
14. **Signalling that outlives trends (D6):** ~~relay sharing~~ done (CSP `wss:`, `relays` posts,
    up to 3 friend-recommended relays from the next start); still to evaluate: a second, older
    standard (MQTT).
15. ~~**Better lists** (decided 2026-11-30, D7)~~ done 2026-12-04: headings (`# ` lines),
    one ⭐ "important" mark and an optional due date (`iflags`, 5.4); due lines show in Now &
    today. Sub-items are out (D13).
16. ~~**Rides on plans** (decided 2026-11-30, D8)~~ done 2026-12-04 (`rides`, 5.4): "Getting
    there / back" with seats, "need a seat", "can't make it" frees the car or seat, and on
    repeating plans a gentle "up next" suggestion. Still to do: a real multi-phone test.
17. **Field test** with real friends for weeks; fix only bugs. Then **lock V1**: tag it, freeze
    the formats, publish this spec.

## 8b. Open design questions for the remaining work (2026-11-22)

- **MQTT as a second signalling path (D6):** evaluated. Trystero has an MQTT strategy
  (`@trystero-p2p/mqtt` 0.27.0, which pulls in the `mqtt` client library: a new dependency
  needing approval). Using it means joining every room twice (Nostr + MQTT), costing battery
  and duplicate connections, and public MQTT brokers are company-run like Nostr relays.
  *Recommended: not for V1.* Friend-shared relays (done) already remove the fixed list; if the
  Nostr ecosystem ever fades, an app update can switch strategy.
- **One you, many devices:** two shapes.
  (a) *Move to a new phone*: the identity (keys, friends, groups) moves in person to the new
  device; the old one stops. Simple and robust; also the basis for social recovery.
  (b) *Both at once* (phone + computer): each device keeps its own key; a `link` post tells
  friends "these devices are one person", friends' apps accept the extra device into the same
  1:1 rooms and show one name; groups admit the device via the owner. Considerably more
  complex (room membership, groups and circles all learn about linked devices).
  *Recommended: (a) first, then (b).*
- **Social recovery and moving to a new phone (designed 2026-11-22, approved by Mike the same
  day: "restores friends and groups; nothing is really meant to be saved forever").**
  Finding: each phone's identity key is generated **non-extractable** (Trystero stores it so it
  can never be exported). That's good security, but no backup can carry the same key. So:
  1. **What's backed up:** your name, face, friends (their user ids, names, pairing secrets) and
     groups (secrets, members), encrypted with a recovery key. **Every friend met in person**
     holds the encrypted backup plus one Shamir share of the recovery key (Mike: "we share in
     each other's identity"). Threshold (locked): both of exactly 2, otherwise any 3, however many friends; never 1. Refreshed when
     friends or groups change.
  2. **Recovering:** on a new phone, meet that many friends in person (scan, as when pairing);
     each hands over their share and the backup. The phone rebuilds the recovery key and opens
     the backup. It has a **new identity key**.
  3. **Telling friends:** in each 1:1 room, the new phone sends "I'm now user Y", sealed with a
     key derived from your pairing secret with that friend (only you two, or the friends who
     helped restore you, could make it). Their app switches the contact to Y and shows
     "Mike moved to a new phone: compare words when you next meet". Groups: every member
     has the group secret, so it can't prove anything; instead each phone publishes a one-way
     commitment per group ahead of time, and the move reveals what's behind it (only your
     backup can). Members then swap the old id for the new one (formats in 5.4).
  4. **Moving to a new phone** is the same, with the backup handed over in person by your old
     phone instead of by friends.
  Honest limits: enough friends acting together could restore "you" on their own phone (that's
  why the threshold grows with your circle); messages aren't in the backup (they never leave
  devices), only your friends and groups.

- ~~**Hold the flame**~~ built in 0.7.0 (see roadmap 13).

- **The network plan: users are the relays (Mike, 2026-11-22: "this is how it NEEDS to work").**
  Finding: a phone joining a room hands its connection details (which include its internet
  address) to everyone in that room *before* either side knows who the other is. 1:1 rooms are
  already private (only the friend has the pair secret), but **group rooms show every member's
  address to every other member**, including members you've never met.
  1. **Groups travel over friend links.** No shared group room: group posts, votes and the other
     group records flow through 1:1 connections, friend to friend (they're already signed by
     their authors and carried). A member you haven't met in person reaches you through a friend
     you have. **Only people you've met in person ever see your address.** Group features that
     talk live inside the room today (member lists, secret-ballot hand-offs, draws, surprise
     keys) move onto friend links too.
  2. **Introductions through friends.** When two phones share an online friend, that friend
     passes along the connection details; the public Nostr servers are only needed for a
     phone's very first contact.
  3. **Many hops, like Tor.** You → any of your in-person friends → any phones in the network →
     any of the recipient's in-person friends → them. Several routes at once; the first to
     arrive wins; a dropped message goes another way. Strangers relay freely in the middle and
     learn neither who's talking nor where. (Rule: the first and last hop are always people the
     sender and recipient met in person: anyone can volunteer as a relay, including the one
     person you're hiding from.) Relays can't read or change anything (sealed and signed).
  These change how messages travel, not the message formats.
  **Progress (2026-11-23):** step 1 built *alongside* group rooms. Every group I share with a
  friend also travels over our 1:1 link: my group record (`g:slot`) and all group traffic
  (`g:act`: carried posts and votes, secret-ballot hand-offs, vault pieces), checked exactly as
  if it came from the room. Members' names travel as signed `iam` posts. A test switch
  (`campfire.groups-via-friends.v1` = `1`) never joins group rooms; with it on, three test
  browsers exchanged posts, carried a post to a member who was away through a friend, and ran
  a secret-ballot poll (all three votes counted). Making it the default waits for a real-phone
  test.
  **Private links (2026-11-23):** members who met in person but aren't 1:1 friends (a group
  ceremony) get a private link whose room comes from a secret only those two can work out
  (Diffie-Hellman on their ballot keys, `ballot.js` `linkSecret`). Who met: the host records who
  it admitted and posts a signed `present` list per ceremony; a joiner records who was already
  there and trusts later `present` lists only from the host it scanned, within 12 hours of
  joining. Members neither met nor befriended are reached through these links. Tested with a
  second switch (`campfire.links-only.v1`) that keeps group traffic off 1:1 rooms: a post went
  Ana → Ben and Cal through private links only.
  **Default (2026-12-05):** groups never use the shared group room (the old room only in
  preview builds, for tests). So a group's secret, which is in your backup, opens nothing
  members use. New at the ceremony: the host hands the joiner the members' ballot keys
  (`welcome.bkeys`) and the joiner gives the host theirs (`cer:hello` `bkey`), so first links
  work without the room. A phone that takes in new group posts offers them at once to the other
  members it's linked with, and carrying within your own groups no longer depends on "Keep the
  fire going" (that switch is about sealed messages for anyone). Tested in three browsers over
  the public relays: host plus two people who joined at its ceremony, no friendships, no group
  room: posts went both ways, live ones in about 2 seconds. Real phones: in the final
  multi-device test.
- **Moves:** moving with your old phone needs only that phone and its screen lock. Friends see
  "moved to a new phone: compare words", and the old phone can answer **"That's not me"** for 7
  days, which undoes the move everywhere. (Stricter option, not chosen: friends must confirm.)
- **Links:** tapping a link shows "Leaving Campfire: you're opening a link to **site.com**"
  [Cancel] [Open]. Look-alike characters are shown encoded.

## 9. Decisions (locked 2026-11-22)

- **D1** Bundle the Android app's code: **yes**, and test it on real phones.
- **D2** Notifications: **none.** Campfire never interrupts anyone.
- **D3** Limits: group members **150** (contract); friends ~150 (local) with Embers.
- **D4** App stores: **never.**
- **D5** Scope: file transfer, photos and translations **out**. **In** V1: 1:1 carried by
  friends, one you across devices, social recovery, hold the flame, reply, edit/unsend,
  search, mentions (no notification), emoji faces, shared lists, polls and Find a time,
  introductions (one level), secret ballots.
- **D6** Design goal: V1 is all there is. Durable standards, link out to people's own tools.

Added 2026-11-30 (Mike):

- **D7** Lists: headings, one ⭐ "important" mark, due dates, one level of sub-items ("in this
  order" optional). **No** dependency chains, priority levels or project-tool features: lists
  stay lists.
- **D8** Rides (carpools) are part of plans, not a separate feature. Fairness comes from a
  suggested "up next" based on who hasn't driven lately. There is **no** tally of who drove how
  often: that would be a favour ledger (principle 8).
- **D9** Reminders: Campfire still sends **no notifications** (D2). "Add to calendar" sends the
  plan to the phone's own calendar app (on Android through the app, elsewhere as an `.ics`
  file), and that app does the reminding. We hand reminders to a tool built for them.
- **D10** Fundraiser raffles with digital tickets: **not in V1.** They would need an "event" mode
  for strangers, payments stay outside Campfire, raffles for money usually need a licence, and
  people without the app still need paper. Group draws (already built) cover raffles among
  people who know each other.

Added 2026-12-03 (Mike):

- **D11** The whole network helps, not just groups. Sealed messages (1:1 and groups) bounce
  through any Campfire phone that is online, between friends, friends of friends and strangers.
  Whoever is in the middle can't read them; the first and last hop are people met in person.
  - **Quiet is fine:** if nobody is around, nothing is there.
  - **Android is where "only users" has to hold.** iPhone and desktop web are best-effort.
  - **One choice, "Keep the fire going"**: carry sealed messages for anyone, with Campfire open
    or (Android) closed, within limits. Asked once, changeable in Settings; off = only your own
    messages. An old "Carry for friends" or "Hold the flame" setting doesn't count as a yes.
  - **Splitting messages into pieces is not in V1** (text is tiny and already sealed). Limited
    copies per message (so nobody holds everything) is the next step in scaling.
  - **Bouncing is in V1; hiding who talks to whom from the helpers (Tor-like) is later**, and
    V1 must not claim it.
  - **At most 3 hops** from the sender (`env:pass` carries the hops left), so a phone's load
    depends on its neighbourhood, not the size of the network. Whole messages, not pieces.
    Limit: the next phone can guess from the count that you sent it.
  - Carried messages are padded to 512, 1024, 2048 or 4096 bytes, so length says little.
  - Built: forward on arrival, pool and per-neighbour limits (`relaypool.js`, `env:sync`).
  - **[build]** groups on the same path, limited copies, flames
    as a way back in (spike first). This supersedes "post-V1" in section 4.
- **D12** One version, so anything that can't be added later goes in. **People first, servers only
  when necessary:** a phone tries (1) friends it's linked to, (2) people nearby, (3) remembered
  doors (phones that accept connections; spike first). Only if all fail does it connect to Nostr
  or STUN, and it disconnects again once it's back in. TURN goes: carrying replaces it. Campfire
  shows its own count of fallback uses on the phone (never reported). **Every platform is a full member
  while Campfire is open** (Android app, iPhone and desktop web); carrying while closed, being a
  door and nearby discovery are Android-only. The spike must check browsers can use doors.
  Not built yet.
- **D13** A few flexible tools, not an app per hobby. One **plan** works for a rehearsal, helping
  grandma move or a carpool: find a day, who's in, who's bringing what, rides. D8 rides and, from
  D7, headings, due dates and the important mark are in; sub-items are out. Nothing else is added.
