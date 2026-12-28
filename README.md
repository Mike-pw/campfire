<p align="center">
  <img src="public/logo.svg" alt="" width="84" height="84" />
</p>

<h1 align="center">Campfire</h1>

<p align="center">
  <strong>A messenger you can only join in person.</strong><br />
  No accounts, no phone numbers, no servers holding your messages.<br />
  The people using it are the network.
</p>

<p align="center">
  <a href="https://campfire.mknoel88.workers.dev"><strong>Try the web app</strong></a> ·
  <a href="docs/FEATURES.md"><strong>Feature tour</strong></a> ·
  <a href="#android-app">Android app</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="docs/WHO_CAN_READ.md">Who can read what</a>
</p>

<p align="center">
  <img src="docs/screenshots/compare-words.png" alt="Pairing: both phones show the same three words, read aloud to check" width="200" />
  &nbsp;
  <img src="docs/screenshots/chat.png" alt="A 1:1 chat between Maya and Sam, Delivered" width="200" />
  &nbsp;
  <img src="docs/screenshots/group.png" alt="A group called Friday fire with three posts" width="200" />
  &nbsp;
  <img src="docs/screenshots/network.png" alt="We are the network: phones carry sealed messages for each other" width="200" />
</p>

You add a friend by **scanning a code on their phone while you're together**, and reading three
words aloud to check nobody is in between. From then on, messages go **phone to phone**,
end-to-end encrypted, and live only on the devices of the people in the conversation. When your
friend is offline, **other people's phones carry a sealed copy** until they're back, without
being able to read it.

Nobody can message you unless you've met them. No read receipts, no typing indicators, no "last
seen". There's no company in the middle to sell your data, because there's no company in
the middle.

---

## Why it's different

|                         | Typical messenger                        | Campfire                                                           |
| ----------------------- | ---------------------------------------- | ------------------------------------------------------------------ |
| **Who can reach you**   | Anyone with your number or username      | Only people you've met and scanned, in person                      |
| **Where messages live** | The company's servers                    | Only on the phones in the conversation                             |
| **Who delivers them**   | The company's data centers               | Your phones, and sealed copies carried by other users' phones      |
| **Proving who's who**   | The company vouches                      | Three words you compare face to face                               |
| **What others learn**   | Read receipts, online, typing, last seen | Only "Delivered" (it reached their phone, not that they read it)   |
| **Lose your phone**     | Recover from the cloud                   | Your friends know your face: meet, scan, carry on in the same chat |

## How it works

### Meeting

```mermaid
sequenceDiagram
    autonumber
    participant M as Maya's phone
    participant R as Public relays
    participant S as Sam's phone
    M->>M: Show a live QR code (changes every 5 s)
    S->>M: Scan it, in person
    M-->>R: "Looking for room a7f3…" (scrambled name)
    S-->>R: "Looking for room a7f3…"
    R-->>M: Encrypted connection offer
    M->>S: Direct, encrypted link (WebRTC)
    M->>S: One-time keys (ECDH)
    Note over M,S: Both show the same three words.<br/>Read aloud, tap "They match".
    Note over M,S: Friendship sealed with a secret<br/>made by these two phones only
```

The relays only help two phones find each other. They see scrambled room names and encrypted
connection offers, never a message. A photo of the QR code is useless: it goes stale in seconds,
and the friendship's real secret comes from a key exchange between the two phones.

### Talking

```mermaid
flowchart LR
    M(["📱 Maya"])
    S(["📱 Sam"])
    J(["📱 Jo<br/>(anyone online)"])
    M == "both online: direct, end-to-end encrypted" ==> S
    M -. "Sam away: a sealed envelope" .-> J
    J -. "passed on when Sam is back<br/>(Jo can't read it)" .-> S
```

When both phones are online, messages go straight across. When they aren't, phones that are
online carry **sealed envelopes**: encrypted with a key only the two friends hold, a key that
changes every day (so an old leak can't open new messages), and signed, so a carrier can't change
or forge anything. It's a bit like a VPN tunnel where the tunnel is made of other people's
phones, and a bit like BitTorrent in that the more people use it, the better it works.

Groups (up to 150 people, Dunbar's number) work the same way: there's no shared group room.
Every post is signed by its author and travels only over private links between members.

## Problems worth solving

Some of the parts that took the most thought:

- **A QR code that can't be screenshotted.** The pairing code re-draws every 5 seconds with a
  tag only the live screen can make. A forwarded photo is rejected, and the person showing the
  code is told someone tried an old copy.
- **Seeing the code isn't enough.** The code's secret only gets two phones talking. The
  friendship's secret is mixed from a fresh key exchange between them, so a shoulder-surfer gets
  nothing. Friends _introduced_ by a mutual friend start "unsealed": nothing is sent until their
  two phones meet online once and make a new secret the introducer never saw.
- **Secret ballots with no trusted counter.** Polls use linkable ring signatures (LSAG over
  ristretto255, the idea behind Monero's private transactions): a vote proves "one of the members"
  without saying which, and each member counts once. Not even the poll's creator can see who
  voted what.
- **Time capsules.** A group seals a message until a date. The key is split among the members
  (Shamir secret sharing), so no single phone, not even the author's, can open it early.
- **Keeping things without a server.** <img src="docs/screenshots/library.png" alt="A library called Welding: two how-to links, kept on 3 phones" width="170" align="right" />
  Messages fade by design, but some things should last. A crew of welders and mechanics
  wanted a shared catalogue of how-to videos, by task. A **Library** is a group note everyone
  agrees to keep: phones that keep it store it outside the fade-away setting and re-issue the
  lines of people who've left or gone quiet, each taking a different share when it's big. It
  lives as long as any keeper does, with no server and no single phone it depends on.
- **Nobody can post as you.** Your phone's identity key, which the browser won't let anyone
  export, signs the key you post with. A group member can't slip in a fake key under your name.
- **Moving phones without a backdoor.** No cloud backup and no recovery service means nobody
  else can take over your account. Moving to a new phone is a hand-off between the two phones
  (scan, compare words, confirm with your screen lock), then friends switch on proofs only the
  old phone could hand over. Lost phone? Meet your friends again; each one decides, in person.
- **Handing someone the app.** On Android, Campfire can send itself to a friend's phone over
  Quick Share or Bluetooth, no internet or app store needed. In-person, all the way down.
- **Calm by design.** No read receipts, typing indicators, "last seen", notifications, feeds,
  streaks or likes. Group posts can be marked "Helpful" or "Not sure", about the information,
  never a ranking of people.

Every claim here is checked in [docs/WHO_CAN_READ.md](docs/WHO_CAN_READ.md) (who can read and who
can impersonate, path by path) and [docs/PRIVACY_AUDIT.md](docs/PRIVACY_AUDIT.md) (what is
stored, and what leaves the phone).

## What you can do with it

- **Chat** 1:1 and in groups. Replies, reactions, unsend. Messages fade after 1, 7 or 30 days.
- **Events:** times and places, repeating plans, "Going", rides, who's bringing what, "come by",
  "find a day", birthdays and anniversaries.
- **Notes:** a plain note that reads like a page, lists with sub-items and #tags, wish lists
  where claims are hidden from the person they're for, asks & offers, and libraries. Shared
  notes are kept alive by the people in them; their maker chooses who may write, and can share
  one, live and read only, with a friend or another group.
- **Decide together:** secret-ballot polls, chip in, draws (raffles, Secret Santa), surprises
  hidden from one person, time capsules.
- **Personal space** for your own plans and notes, and search across everything, on the phone.

## Status

Campfire V1 is feature-complete against a locked spec ([CAMPFIRE_V1.md](CAMPFIRE_V1.md)) and in
final multi-device testing ([docs/FINAL_TEST.md](docs/FINAL_TEST.md)). It's a portfolio project:
there has been no outside security audit, and the honest limits are below.

**Numbers:** about 18,000 lines of vanilla JavaScript with no UI framework, 368 unit tests,
cross-browser acceptance runs with Playwright (Chrome and WebKit), a strict Content Security
Policy, and a native Android app.

---

## Technical details

### Stack

- **App:** Vite + vanilla JS, installable as a PWA. Text only ever reaches the page through
  `textContent`; ESLint bans `innerHTML`, `Math.random` and `console` in `src/`.
- **Network:** [Trystero](https://github.com/dmotz/trystero) for WebRTC rooms, with Nostr relays
  for finding each other (patched in `patches/` so each room gets its own peer id at the relays).
  A Cloudflare TURN server forwards encrypted traffic when a network blocks direct connections.
- **Crypto:** WebCrypto (AES-GCM, ECDSA and ECDH P-256, HKDF), LSAG ring signatures over
  ristretto255 ([@noble/curves](https://github.com/paulmillr/noble-curves)), Shamir secret
  sharing.
- **On the phone:** messages, contacts and groups are encrypted in IndexedDB with a key the
  browser won't export.
- **Android:** Capacitor, with the app's code bundled inside, plus a small native plugin.
- **Hosting:** a Cloudflare Worker that serves the static build, with one endpoint
  (`/api/turn`) that hands out short-lived TURN credentials.

### Dev setup

Requires Node 22+ (see `.nvmrc`).

```bash
npm ci            # dependency install scripts are off (.npmrc), on purpose
npm run dev       # http://localhost:5173/  (no CSP in dev)
npm test -- --run # 368 unit tests (vitest)
npm run lint      # ESLint
npm run build && npx vite preview   # production build WITH the CSP: check the console is clean
npm run icons     # regenerate PWA icons from public/logo.svg (PNGs are committed)
```

`dev`, `test` and `build` apply our Trystero patch (`patch-package`) themselves, since install
scripts never run.

**Cross-browser runs** (real browsers, real relays): see [tools/e2e/](tools/e2e/README.md).
`shots.mjs` there also makes the screenshots above.

**On an Android phone** (a LAN IP is not a secure context, so WebCrypto and the service worker
would fail): enable USB debugging, plug in, then

```bash
npm run dev -- --port 5173
adb reverse tcp:5173 tcp:5173
```

and open `http://localhost:5173/` in the phone's Chrome. Debug from desktop Chrome at
`chrome://inspect`. To simulate a second person on one laptop, use a Private/Incognito window.

### Hosting: Cloudflare (Workers static assets)

Production: **https://campfire.mknoel88.workers.dev/** (`CANONICAL_ORIGIN` in
[src/config.js](src/config.js)).

A Git-connected Cloudflare **Worker** named `campfire` (Workers Builds) serves `dist/` as static
assets. Worker code ([worker/](worker/)) runs only for `/api/*`. The configuration is in
[wrangler.jsonc](wrangler.jsonc): `workers.dev` on, per-branch preview URLs on, Wrangler
telemetry off, dashboard secrets kept on deploy.

| Setting           | Value                                                 |
| ----------------- | ----------------------------------------------------- |
| Production branch | `main`                                                |
| Build command     | `npm run build`                                       |
| Deploy command    | `npx wrangler deploy` (uses the pinned devDependency) |
| Config            | `wrangler.jsonc` (assets: `./dist`)                   |
| Node version      | from `.nvmrc` (22), backed by `NODE_VERSION=22`       |

- Pushing to `main` deploys production. Merging a PR = deploying it.
- `wrangler` is pinned exactly in `devDependencies`, so builds never fetch an unpinned deploy
  tool.
- GitHub Actions (`.github/workflows/ci.yml`) runs tests, lint and a build on PRs; it never
  deploys.

#### Security headers

The build writes `dist/_headers` for all routes: Content-Security-Policy (with
`frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`,
`Permissions-Policy`, and `Cross-Origin-Opener-Policy`. The same CSP (minus `frame-ancestors`,
which meta tags ignore) is also in `index.html`, and the app refuses to run inside a frame.

Both come from the single `RELAYS` list in [src/config.js](src/config.js): the relays the app
connects to are exactly the ones the CSP allows. WebRTC/STUN traffic is not governed by CSP
`connect-src`.

#### TURN relay fallback (one-time setup)

Some networks (mobile carriers, some home routers) can't make a direct device-to-device
connection. Then the encrypted connection goes through a Cloudflare TURN relay, which only
forwards encrypted packets. `POST /api/turn` hands the app short-lived credentials; the
long-lived key never leaves Cloudflare.

1. Cloudflare dashboard → **Realtime → TURN Server → Create**. Note the **Key ID** and **API token**.
2. Add them as **secrets**: `npx wrangler secret put TURN_TOKEN_ID` and
   `npx wrangler secret put TURN_API_TOKEN`. (Plain-text dashboard variables are removed on
   deploy; secrets persist.) Never put them in code or chat.
3. Redeploy. **Settings → Connection details** should say `TURN relay fallback: available`.

Without the secrets the app still works, with direct connections only. To prove the relay works,
set `localStorage['campfire.debug.relayOnly'] = '1'` on both sides and reload: Connection details
shows `relayed (TURN)`. **Settings → Connection details → "Test: direct connections only"** does
the opposite, to see how often phones connect without it.

### Your identity is tied to the web address

Campfire keeps your identity key and your contacts in the browser's storage for one web address
(`CANONICAL_ORIGIN`). So:

- **Previews and localhost are separate identities.** Any build not served from the real address
  shows a "Preview build" banner. Don't pair with real friends there.
- **Changing the address means everyone re-pairs.** Pick the address once.

Moving to a new phone: **"Moving from another phone?"** on the new one, then scan its code with
the old one ([docs/MOVING_PHONES.md](docs/MOVING_PHONES.md)).

### Android app

A Capacitor app with the web app's code **bundled inside** (`webDir: dist`), so it doesn't depend
on the website to run. It serves that code from the same address (`server.hostname` = the
Workers host), so the app keeps one identity across updates. Native parts are in
`android/app/src/main/java/app/campfire/poc/`:

- `KeepFireService.java`: a small foreground service, so the phone keeps carrying for friends
  with the screen off. With **Hold the flame** on, it also keeps Campfire running in the
  background.
- `CampfirePlugin.java`: confirming it's you with the screen lock (moving phones), adding plans
  to the calendar, sending the app itself to a friend (FileProvider + share sheet), the pairing
  code over NFC, and updates.

App data is never backed up to the cloud (`allowBackup=false`, and the data extraction rules
exclude everything). When a newer APK is published (`LATEST_APK_CODE` in `src/config.js`), the
app offers the update.

Build (needs JDK 21 and the Android SDK, both installed via Homebrew):

```sh
export JAVA_HOME=/opt/homebrew/opt/openjdk@21
export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools
npm run build && npx cap sync android
cd android && ./gradlew assembleDebug
# → android/app/build/outputs/apk/debug/app-debug.apk
```

Install with USB debugging on: `adb install -r <apk>`. **Never uninstall** a phone you use: that
deletes its identity. The app is a separate install from the browser PWA, with its own identity.

#### Release key (backup and restore)

Release builds are signed with a key that lives only in `~/.campfire-release/` on the
maintainer's Mac (`campfire-release.jks` + `keystore.properties`, never in this repo). Android
only accepts updates signed with the same key, so **losing it means everyone has to uninstall
and reinstall**. A text backup is kept in the maintainer's password manager.

To restore on a new machine: create `~/.campfire-release/`, paste the `keystore.properties`
section into `~/.campfire-release/keystore.properties` (fix `storeFile` to the new home folder
path), and decode the key:

```sh
mkdir -p ~/.campfire-release && chmod 700 ~/.campfire-release
# copy the base64 block from the note into the clipboard, then:
pbpaste | base64 -d > ~/.campfire-release/campfire-release.jks
chmod 600 ~/.campfire-release/*
```

Release build: bump `versionCode` / `versionName` in `android/app/build.gradle`, then
`npm run build && npx cap sync android && (cd android && ./gradlew assembleRelease)`, copy
`android/app/build/outputs/apk/release/app-release.apk` to `public/campfire.apk`, and raise
`LATEST_APK_CODE` in `src/config.js` to the new `versionCode`, all in the same PR.

### Honest limits

- **Delivery needs someone online.** Directly when both phones are online; otherwise through
  carriers (group posts, and sealed 1:1 envelopes kept for 7 days). If nobody is online, it waits.
- **Who talks to whom** can be guessed by carriers and relays from timing and envelope tags.
  Hiding that is future work.
- **The web version** loads its code from the website each time, so whoever controls the site
  controls that code. The Android app has its code built in.
- **Connected right now** is visible to friends in a diagnostics panel (Settings → Connection
  details), since their phone is talking to yours. The chats themselves show no presence.
- **Encryption on the phone** protects against copying the phone's storage, not against someone
  using your unlocked phone.
- **Clearing the browser's site data** deletes identity, friends and messages. There's no cloud
  copy, by design.
- **Forget / Remove / Leave** only affect your device. There is no "kick": a new group is a new
  ceremony.
- More in [CAMPFIRE_V1.md](CAMPFIRE_V1.md) sections 3 and 8.

### Outside services

- **Cloudflare (Workers static assets):** serves the static files.
- **Nostr relays** (`RELAYS` in `src/config.js`): used only to exchange encrypted connection
  offers; message content never passes through them.
- **STUN** (Trystero defaults: Google and Cloudflare): helps devices find a direct route.
- **Cloudflare TURN** (via `/api/turn`): relays encrypted traffic only when no direct route exists.

What each one can and can't see: [docs/PRIVACY_AUDIT.md](docs/PRIVACY_AUDIT.md).

### Docs

| Doc                                                | What's in it                                                              |
| -------------------------------------------------- | ------------------------------------------------------------------------- |
| [CAMPFIRE_V1.md](CAMPFIRE_V1.md)                   | The locked V1 spec: principles, message formats, limits                   |
| [docs/WHO_CAN_READ.md](docs/WHO_CAN_READ.md)       | Who can read and who can impersonate, path by path                        |
| [docs/PRIVACY_AUDIT.md](docs/PRIVACY_AUDIT.md)     | What is stored on the phone and what leaves it                            |
| [docs/MOVING_PHONES.md](docs/MOVING_PHONES.md)     | Moving phones, and losing one (why there's no cloud recovery)             |
| [docs/CHANGING_KEYS.md](docs/CHANGING_KEYS.md)     | The daily key chain for carried messages                                  |
| [docs/GROUP_KEYS.md](docs/GROUP_KEYS.md)           | How group members' keys are learned and trusted                           |
| [docs/BROWSER_TESTING.md](docs/BROWSER_TESTING.md) | How testing in real browsers is done (DevTools MCP, Playwright, emulator) |
| [docs/FEATURES.md](docs/FEATURES.md)               | A tour of every feature in screenshots                                    |
| [docs/FINAL_TEST.md](docs/FINAL_TEST.md)           | The multi-device acceptance checklist                                     |
| [docs/FUTURE.md](docs/FUTURE.md)                   | Ideas for after V1                                                        |

`CAMPFIRE_HANDOFF.md` and `CAMPFIRE_CHANGES_v2–v4.md` are earlier specs, kept as history.

### Field notes

Real-device results. Path = what Connection details reports.

| Date       | Devices                                    | Networks                                   | Result                                                                                                    |
| ---------- | ------------------------------------------ | ------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| 2026-11-20 | Android phone ↔ desktop Chrome (2 sites)   | different networks                         | Paired; words shown both sides                                                                            |
| 2026-11-20 | Android phone ↔ MacBook (Chrome)           | same home Wi-Fi                            | **Fail before TURN**: found each other, `peer-connect-failed` (no direct path)                            |
| 2026-11-20 | Android phone ↔ MacBook (Chrome)           | phone on mobile data, laptop on home Wi-Fi | **Fail before TURN**: same `peer-connect-failed` (carrier NAT)                                            |
| 2026-11-20 | Android phone ↔ MacBook (Chrome)           | phone on mobile data, laptop on home Wi-Fi | **Pass with Cloudflare TURN**: paired, both see here/away; contacts persist and reconnect after reopening |
| 2026-12-07 | Chrome ↔ WebKit, three people (Playwright) | one Mac, public relays                     | **Pass**: pairing sealed, introduction waits then seals, group posts reach everyone (5 runs out of 5)     |

Lessons:

- Camera-opened links can land in a different browser (e.g. the Google app), which has separate
  storage; pasting the link into the installed app avoids that.
- Handing a pairing code to a backgrounded installed app doesn't work on Android (it's frozen),
  so the tab that opens the link now pairs itself.
- Direct WebRTC fails on both carrier NAT and some home routers; a TURN fallback is required for
  this to work for normal people.
