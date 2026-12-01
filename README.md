# Campfire

Peer-to-peer messenger where identity is verified in person by friends and devices create the distributed network. No servers, accounts or bots.

A messenger for people who have **met in person**. You add someone by scanning a code on their
phone while you're together. Messages go phone to phone, end-to-end encrypted, and live only on
the devices of the people in the conversation. There are no accounts, no phone numbers and no
servers that hold messages: the people using Campfire are its network.

- **Web app (PWA):** https://campfire.mknoel88.workers.dev
- **Android app:** opening the site in an Android browser offers the download
  (`/campfire.apk`). The app runs the same code, bundled inside it.

> **Status:** V1 is being built against a locked spec, [CAMPFIRE_V1.md](CAMPFIRE_V1.md) (guiding
> principles, message formats, limits, and what's left). There has been no outside security
> audit. Our own privacy check is in [docs/PRIVACY_AUDIT.md](docs/PRIVACY_AUDIT.md). Ideas for
> after V1 are in [docs/FUTURE.md](docs/FUTURE.md). `CAMPFIRE_HANDOFF.md` and
> `CAMPFIRE_CHANGES_v2–v4.md` are earlier specs, kept as history.

## What it does

- **Chats:** 1:1 with friends you paired with in person, and groups (up to 150, Dunbar's number)
  formed in person or by a friend vouching for someone. Replies, reactions, link previews shown as
  the site's name, unsend. Messages are kept 1, 7 or 30 days, then they fade.
- **Plans:** times and places, repeating plans, "Going", who's bringing what, special days
  (birthdays, anniversaries) with memories, "come by", and "Find a day".
- **Notes:** Text and List types (drag to reorder, swipe to remove), wish lists where claims are
  hidden from the person they're for, and "Up for grabs / Looking for" lists.
- **Polls and decisions:** secret ballots (nobody, not even the poll's creator, can see who voted
  what).
- **Small building blocks:** chip in, draws (raffles, Secret Santa, who makes supper),
  "Surprise for…" (a hidden space for everyone except one person), pins, and time capsules
  (sealed until a date, then opened together).
- **Personal:** your own plans, notes and lists, only on your phone.
- **Search everything:** groups, names, titles, notes and lists, all searched on the phone.
- **Calm by design:** no read receipts, no online status, no typing indicators, no
  notifications, no feeds or streaks. Group posts can be marked "Helpful", and a calm sort lets
  helpful posts rise a little, not win a popularity contest.
- **Recovery and moving phones:** your backup is split into pieces held by 2 or 3 friends.
  Moving to a new phone tells friends and groups, with 7 days to say "That's not me".

## How it works (in short)

- **Finding each other:** phones meet through Nostr relays (public servers), which only see
  scrambled room names and encrypted connection offers. Then they connect directly with WebRTC.
  When a network blocks direct connections, a Cloudflare TURN server forwards the encrypted
  traffic. Replacing the public relays with friends' phones is the next big step
  (CAMPFIRE_V1.md 8b).
- **Friends carry for friends:** your friends' phones pass along group posts and sealed 1:1
  envelopes for people who are away, so messages arrive even if you're never online at the same
  time. Everything is signed by its author, so nothing can be forged or changed on the way.
- **On the phone:** messages, contacts, groups, and all bookkeeping that names a friend or group
  are encrypted in IndexedDB. The key is one the browser won't let anyone export. See
  [docs/PRIVACY_AUDIT.md](docs/PRIVACY_AUDIT.md) for exactly what is stored and what leaves the
  phone.
- **Stack:** Vite + vanilla JS PWA, [Trystero](https://github.com/dmotz/trystero) for WebRTC
  rooms, WebCrypto (AES-GCM, ECDSA, HKDF), ristretto255 for secret ballots, Shamir secret sharing
  for recovery and time capsules, Capacitor for Android, and a small Cloudflare Worker for TURN
  credentials.

## Dev setup

Requires Node 22+ (see `.nvmrc`).

```bash
npm ci            # install scripts are disabled (.npmrc ignore-scripts=true) on purpose
npm run dev       # http://localhost:5173/  (no CSP in dev; Vite injects styles via JS)
npm test -- --run # unit tests (vitest, ~320 tests)
npm run lint      # ESLint, incl. bans on innerHTML, Math.random, console in src/
npm run build && npx vite preview   # production build WITH the CSP — check the console is clean
npm run icons     # regenerate PWA icons from public/logo.svg (PNGs are committed)
```

**On an Android phone** (a LAN IP is not a secure context, so WebCrypto and the service worker
would fail): enable USB debugging, plug in, then

```bash
npm run dev -- --port 5173
adb reverse tcp:5173 tcp:5173
```

and open `http://localhost:5173/` in the phone's Chrome. Debug from desktop Chrome at
`chrome://inspect`. To simulate a second person on one laptop, use a Private/Incognito window.

## Hosting: Cloudflare (Workers static assets)

Production: **https://campfire.mknoel88.workers.dev/** (`CANONICAL_ORIGIN` in
[src/config.js](src/config.js)). The site is static and served from the origin root.

It's a Git-connected Cloudflare **Worker** named `campfire` (Workers Builds) that serves `dist/`
as static assets. The configuration lives in [wrangler.jsonc](wrangler.jsonc): no Worker code,
just the assets directory, `workers.dev` on, per-branch preview URLs on, and Wrangler telemetry
off. Cloudflare applies `dist/_headers` natively.

| Setting           | Value                                                 |
| ----------------- | ----------------------------------------------------- |
| Production branch | `main`                                                |
| Build command     | `npm run build`                                       |
| Deploy command    | `npx wrangler deploy` (uses the pinned devDependency) |
| Config            | `wrangler.jsonc` (assets: `./dist`)                   |
| Node version      | from `.nvmrc` (22), backed by `NODE_VERSION=22`       |

- Pushing to `main` deploys production. Merging a PR = deploying it.
- `wrangler` is pinned exactly in `devDependencies`, so builds never fetch an unpinned deploy
  tool. Install scripts stay disabled: an assets-only deploy needs neither `esbuild` nor
  `workerd` binaries (verified with `npx wrangler deploy --dry-run`).
- Branch previews: Worker → Settings → Build → Branch control.
- GitHub Actions (`.github/workflows/ci.yml`) only runs tests, lint and a build on PRs; it never
  deploys.

### Security headers

The build writes `dist/_headers` (Cloudflare `_headers` format) for all routes:
Content-Security-Policy (with `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`,
`Referrer-Policy: no-referrer`, `Permissions-Policy`, and `Cross-Origin-Opener-Policy`. The same
CSP (minus `frame-ancestors`, which meta tags ignore) is also injected into `index.html` as a
fallback, and the app refuses to run inside a frame.

Both are generated from the single `RELAYS` list in [src/config.js](src/config.js): the relays
the app connects to are exactly the ones the CSP allows. Changing relays means a new build.
Note that WebRTC/STUN traffic is not governed by CSP `connect-src`.

### TURN relay fallback (one-time setup)

Some networks (mobile carriers, some home routers) can't make a direct device-to-device
connection. Then the encrypted connection goes through a Cloudflare TURN relay, which only
forwards encrypted packets. The Worker's `POST /api/turn` (code in [worker/](worker/)) hands the
app short-lived credentials; the long-lived key never leaves Cloudflare.

1. Cloudflare dashboard → **Realtime → TURN Server → Create**. Note the **Key ID** and **API token**.
2. Add two **secrets** — easiest from a terminal, which always creates real secrets:
   `npx wrangler secret put TURN_TOKEN_ID` and `npx wrangler secret put TURN_API_TOKEN`.
   Or Workers & Pages → **campfire → Settings → Variables and Secrets** → add two **secrets**:
   `TURN_TOKEN_ID` (the TURN **Key ID**) and `TURN_API_TOKEN` (its **API token**). Use type
   **Secret**, not plain text: `wrangler deploy` removes plain-text dashboard variables on every
   deploy, while secrets persist (and are encrypted). Never put them in code or chat.
3. Redeploy (or wait for the next push). **Settings → Connection details** should say
   `TURN relay fallback: available`.

Without the secrets the app still works, with direct connections only (`not configured`).
To prove the relay works, set `localStorage['campfire.debug.relayOnly'] = '1'` in DevTools on both
sides and reload: Connection details should show `relayed (TURN)`. Remove the key to go back.

## Your identity is tied to the web address

Campfire keeps your identity key and your contacts in the browser's storage for one web address
(`CANONICAL_ORIGIN` in [src/config.js](src/config.js)). That has two consequences:

- **Previews and localhost are separate identities.** Any build not served from the real address
  shows a "Preview build" banner. Don't pair with real friends there: those contacts exist only
  on that preview address.
- **Changing the address means everyone re-pairs.** Moving to a new domain (or renaming
  the `workers.dev` subdomain) starts everyone with a fresh identity and an empty contact list. Pick the
  address once.

To move to a new phone, use Settings → Recovery: the new phone gets your friends and groups back
from friends who hold pieces of your backup (or from the old phone), and tells everyone you
moved.

## Android app

A Capacitor app with the web app's code **bundled inside** (`webDir: dist`), so it doesn't depend
on the website to run. It serves that code from the same address (`server.hostname` = the
Workers host), so the app keeps one identity across updates. Native parts are in
`android/app/src/main/java/app/campfire/poc/`:

- `KeepFireService.java`: a small foreground service, so the phone keeps carrying for friends
  with the screen off. With **Hold the flame** on, it also keeps Campfire itself running in the
  background.
- `CampfirePlugin.java`: confirming it's you with the screen lock (for recovery), and adding
  plans to the phone's calendar (including repeating ones).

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

Install on a phone with USB debugging on: `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`.
The app is a separate install from the browser PWA: it has its own identity, so pair again.

**Overnight test:** pair the phone app with Campfire in a browser on the Mac, leave both
running, phone screen off, Mac awake. In the morning, Settings → Connection details → Uptime
shows how much of the night the phone app stayed alive and reachable; Android Settings →
Battery shows its battery use.

## Android release key (backup and restore)

Release builds are signed with a key that lives only in `~/.campfire-release/` on the
maintainer's Mac (`campfire-release.jks` + `keystore.properties`, never in this repo). Android
only accepts updates signed with the same key, so **losing it means everyone has to uninstall
and reinstall**. A text backup is kept in the maintainer's password manager (Secure Note).

To restore on a new machine: create `~/.campfire-release/`, paste the `keystore.properties`
section into `~/.campfire-release/keystore.properties` (fix `storeFile` to the new home
folder path), and decode the key:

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

## Known limitations

- **Moving messages needs someone online.** A message goes directly when both phones are
  online. Otherwise friends' phones carry it (group posts, and sealed 1:1 envelopes kept for
  7 days). If nobody who could carry it is online, it waits until someone is.
- **Forget / Remove only affect your device.** Your friend keeps their own copy until their
  setting deletes it.
- **Encryption on the phone** protects against copying the phone's storage, **not** against
  someone using your unlocked phone with Campfire open (same as other messengers).
- **Clearing the browser's site data** deletes identity, friends and messages, unless you set up
  recovery with friends.
- **Leaving a group** only removes it from your device. There is no "kick": a new group is a new
  ceremony.
- **The Nostr relays can link a session's rooms:** one device uses the same random session id in
  every room it joins. They still can't tell who you are or what the rooms are. Fixing this is
  part of the plan to replace the relays (docs/PRIVACY_AUDIT.md).
- More in [CAMPFIRE_V1.md](CAMPFIRE_V1.md) sections 3 and 8.

## Outside services

- **Cloudflare (Workers static assets):** serves the static files.
- **Nostr relays** (`RELAYS` in `src/config.js`): used by Trystero only to exchange encrypted
  connection offers; message content never passes through them.
- **STUN** (Trystero defaults: Google and Cloudflare): helps devices find a direct route.
- **Cloudflare TURN** (via `/api/turn`): relays encrypted traffic only when no direct route exists.

What each one can and can't see, with evidence: [docs/PRIVACY_AUDIT.md](docs/PRIVACY_AUDIT.md).

## Going public later

1. Scan the history for secrets, then make the GitHub repo public.
2. Either keep Cloudflare (recommended: it can send the real security headers), or move to
   GitHub Pages. GitHub Pages can't send headers, so you'd lose `_headers` and rely on the meta
   CSP + the frame-busting check only. You'd also need to set `base` to `/<repo>/` if not
   served from a domain root.

## Field notes

Real-device results (spec §12). Path = what Connection details reports.

| Date       | Devices                                  | Networks                                   | Result                                                                                                    |
| ---------- | ---------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| 2026-11-20 | Android phone ↔ desktop Chrome (2 sites) | different networks                         | Paired; words shown both sides                                                                            |
| 2026-11-20 | Android phone ↔ MacBook (Chrome)         | same home Wi-Fi                            | **Fail before TURN**: found each other, `peer-connect-failed` (no direct path)                            |
| 2026-11-20 | Android phone ↔ MacBook (Chrome)         | phone on mobile data, laptop on home Wi-Fi | **Fail before TURN**: same `peer-connect-failed` (carrier NAT)                                            |
| 2026-11-20 | Android phone ↔ MacBook (Chrome)         | phone on mobile data, laptop on home Wi-Fi | **Pass with Cloudflare TURN**: paired, both see here/away; contacts persist and reconnect after reopening |

Lessons:

- Camera-opened links can land in a different browser (e.g. the Google app), which has separate
  storage; pasting the link into the installed app avoids that.
- Handing a pairing code to a backgrounded installed app doesn't work on Android (it's frozen),
  so the tab that opens the link now pairs itself.
- Direct WebRTC fails on both carrier NAT and some home routers; a TURN fallback is required for
  this to work for normal people.
