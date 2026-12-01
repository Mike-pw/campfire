# Campfire

A tiny, text-only, peer-to-peer messenger (PWA). Two friends pair in person by QR, then chat
1:1 directly device-to-device. No backend, no accounts, no message storage: when both of you
close the app, the conversation is gone.

> **Status:** proof of concept, under construction (milestone M0: app skeleton). Not audited.
> The full spec lives in [CAMPFIRE_HANDOFF.md](CAMPFIRE_HANDOFF.md).

## Dev setup

Requires Node 22+ (see `.nvmrc`).

```bash
npm ci            # install scripts are disabled (.npmrc ignore-scripts=true) on purpose
npm run dev       # http://localhost:5173/  (no CSP in dev; Vite injects styles via JS)
npm test -- --run # unit tests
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
  address once. (An identity export/move feature may come later.)

## Android test app (spec v4 D5, test build)

A Capacitor shell that loads the real app (`server.url` = the Workers URL) plus a small native
foreground service (`android/app/src/main/java/app/campfire/poc/KeepFireService.java`) so the
phone keeps relaying and carrying for friends with the screen off. App data is never backed up
to the cloud (`allowBackup=false`, data extraction rules exclude everything).

Build (needs JDK 21 + Android SDK; installed via Homebrew):

```sh
export JAVA_HOME=/opt/homebrew/opt/openjdk@21
export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools
npx cap sync android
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

Release build: `npm run build && npx cap sync android && (cd android && ./gradlew assembleRelease)`,
then copy `android/app/build/outputs/apk/release/app-release.apk` to `public/campfire.apk`.

## Known limitations (POC)

- **Friends carry for friends (groups):** any member's open Campfire passes group posts and
  votes on to members who were away (signed by the author, so nothing can be forged or
  altered). Only while the app is open: phones in pockets don't carry until the native Android
  app. Members who can't connect directly route through other members (Trystero `scale()`).
  1:1 chats aren't carried by others yet (spec v4 D3).
- **Groups (up to 20, formed in person):** a new member becomes visible to others once
  anyone who knows them is online at the same time as those others. Leaving a group only
  removes it from your device; there is no "kick" yet (a new group = a new ceremony).
- **Messages are kept on your device, encrypted** (IndexedDB, AES-GCM with a key the browser
  won't let anyone export). Default 7 days; 1 / 7 / 30 in Settings. Never on a server. This
  protects against copying the phone's storage, **not** against someone using your unlocked
  phone with Campfire open (same as other messengers).
- **Both phones still need to be online at the same time** for a message to move. If you write
  while your friend is away, it's delivered the next time you're both online (your phone
  re-offers its own recent messages when it starts).
- **Forget / Remove only affect your device.** Your friend keeps their own copy until their
  setting deletes it.
- **Contacts' and groups' secrets are encrypted too** (since 2026-11-30): kept in memory while Campfire runs and saved in the same encrypted on-device store as messages, never in plain localStorage. Older installs move them over once on start (written, read back, then the plain copy is deleted).
- **Clearing the browser's site data** deletes identity, friends and messages.
- See the spec (§13) for the full list.

## Outside services

- **Cloudflare (Workers static assets):** serves the static files.
- **Nostr relays** (`RELAYS` in `src/config.js`): used by Trystero only to exchange encrypted
  connection offers; message content never passes through them.
- **STUN** (Trystero defaults: Google and Cloudflare): helps devices find a direct route.
- **Cloudflare TURN** (via `/api/turn`): relays encrypted traffic only when no direct route exists.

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
