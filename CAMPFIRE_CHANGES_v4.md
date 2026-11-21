# Campfire — Spec Change v4: friends are the relays (decided 2026-11-20)

> Applies on top of v3. Where this conflicts, **v4 wins**.
> Goal: the network is the people. Any member's open Campfire passes messages along for the
> others and carries copies for whoever is offline. Public Nostr relays and Cloudflare TURN
> become the last-resort bootstrap, not the backbone. Native Android (background) comes next
> and runs the same protocol; iPhone stays a web app and benefits fully.

## D1. Live relaying inside a group (Trystero `scale()`)
- Group rooms use Trystero's `scale()` plugin: when two members can't connect directly, their
  traffic routes through members who can (multi-hop; packets stay signed + encrypted end to
  end by Trystero). TURN remains the fallback when no member can bridge.
- 1:1 rooms unchanged (two people: nothing to route through).

## D2. Carrying copies (store-and-forward) inside a group
- Problem: Trystero drops a member's slot when they go offline, so today a post only reaches
  members who are online at the same time as its author.
- Every group post (topic, comment) and every member's votes are **signed by the author** with
  a per-device **post key** (ECDSA P-256, generated in WebCrypto, non-extractable, kept in the
  encrypted vault's key store). Signature covers `[groupId, authorUserId, post]`.
- Slot v2: `{ v: 2, name, admitted, keys, votes, vt, vsig, posts: [{ id, kind, ts, body, sig }] }`
  - `keys`: `{ userId: postKey }` for every member this person knows (self included). An
    author's own entry is authoritative; others' entries are accepted only from members
    (same trust model as `admitted`). First key seen for a member wins; conflicts are logged
    as an error code and ignored.
  - `vt` / `vsig`: votes timestamp + signature, so votes can be carried too (newest wins).
- On meeting a member in the group room, each side sends an **inventory** (per author: post ids
  it holds) via action `carry:have`; the other replies with what's missing via `carry:give`
  (signed posts + votes, ≤ 64 KB per message, chunked). Receivers verify signature + member +
  post rules, then store (vault) and display; they carry it on in turn.
- Limits: only within retention (1/7/30 days, sender's and receiver's own settings apply),
  max 50 posts per author carried, 2 MB per group per device.
- Settings → **Carry for friends** (default on). Off = only your own posts are shared.

## D3. 1:1 messages carried by mutual friends (spec only; later)
- Sealed envelopes: encrypted with a key derived from the pair secret, addressed by a rotating
  tag (`derive(pairSecret, 'mailbox/v1', day)`) so carriers can't tell who it's for.
- Carriers: friends you both share (contacts or group members). Exchanged in any room the
  carrier shares with you. Built after D2 proves out.

## D4. Living QR (pairing and ceremony)
- The QR changes every 5 s. Each frame carries a counter + `HMAC(secret, counter)` tag; the
  scanner presents it in its hello, and the shower accepts only tags < 30 s old (20 s proved tight: camera app → browser → relays
  takes several seconds). A forwarded
  screenshot goes stale before it's useful: you have to be looking at the screen.

## D0. Principle: the users are the infrastructure (decided 2026-11-21)
- Not Big Tech, and not Campfire the project either: every person running Campfire is part
  of the network. Using Campfire means contributing (relaying and carrying for friends), like
  seeding a torrent. The only alternative is routing everything through Google's push servers.
- So relaying is **on by default**, explained once at setup ("Campfire passes encrypted
  messages along for your friends"), with an off switch in Settings. Ask for as few
  permissions as possible and keep battery cost low: nobody should regret installing it.

## D5. Native Android (findings 2026-11-21, emulator + Galaxy S22 / Android 16)
- **Shell:** Capacitor around the same web code (one codebase). Own Java foreground service
  `KeepFireService` (specialUse, partial wake lock). No cloud backup of app data.
- **Finding:** a web view that leaves the screen pauses its page within ~5 minutes (timers
  and network events stop), even with the foreground service, wake lock, Doze exemption and
  resumed timers. Android does not freeze the process: Chromium pauses hidden pages. A
  native "pulse" only runs sync code and fakes liveness (rejected).
- **Fix (verified):** when the app leaves the screen, move the web view onto a small private
  virtual display (own content only, no extra permission); the page stays "visible" and keeps
  relaying. Verified after 8+ min screen-off on the emulator (deep Doze) and the S22
  (plugged in): timers fire, messages arrive instantly. Pending: S22 unplugged ~1 h + battery.
- **Rejected:** Node.js on Android (nodejs-mobile is stuck on Node 18, out of security
  support since 2025-04); overlay windows (scary permission, Play policy). Fallback if the
  virtual display fails somewhere: a small native Kotlin relay core (Google's WebRTC library).
- **Next (A2):**
  1. **Survive swiping the app away:** the page must live in the background service, not in
     the app window (today closing the window tears the page down; the service survives).
     The service owns the web view on the virtual display; the app window just shows it.
  2. **Notifications like a normal app (reverses v3 D2 for Android):** new messages create a
     notification **on the phone itself** (from the background service; no push server, no
     Google). Per-conversation, tap opens the chat. Off switch in Settings.
  3. **The permanent status line:** lowest importance (no status-bar icon on most phones,
     collapsed at the bottom), proper small campfire icon, and useful text
     ("2 friends nearby · carrying 3 messages"). Users may deny it or swipe it away; Campfire
     keeps running. Android requires it to exist for background work.
  4. **Fewest permissions:** re-test without the battery-optimisation exemption; drop the
     prompt if the foreground service alone keeps the network in deep sleep.
  5. App icon and name (Campfire logo instead of Capacitor's), signed release build.
- **Later:** NFC tap-to-pair (host card emulation), "Give Campfire to a friend" (app file over
  Wi-Fi, NFC starts it; Google developer verification likely needed), nearby sync without
  internet (Bluetooth / Wi-Fi Direct), opening scanned Campfire QR links straight in the app
  (Android App Links).
- **iPhone / computers:** stay on the PWA; they benefit from Android phones carrying for them.
- **Decided 2026-11-21 (done):** one app per platform (Android: APK; iPhone: Home Screen web
  app; computers: web app; phone browsers get the "get the app" page); QR is the main way to
  connect, with an in-app Scan button; NFC tap is an optional Android extra; message
  notifications are created on the phone (no push server); release signing key kept off the repo.

## State at end of 2026-11-21 (ready for the in-person demo)
- Live: web app (computers), Android app 0.3.0 at /campfire.apk (release-signed; key in
  ~/.campfire-release/, backup in the maintainer's password manager), phone browsers get the
  "get the app" page. In-app Scan (QR main, NFC tap optional on Android), living QR, message
  notifications on Android (created on the phone), vouch invites to groups (first-degree,
  in-person contacts only), "how it works" on welcome + download pages, plain-language errors.
- Tested on a Galaxy S22: background relaying with the screen off (27/27 min unplugged),
  ~0.4% battery over 95 min, QR → app links, install from the website, scan, notifications.
- Not yet tested: a fresh install on a second phone (friend), NFC tap between two phones.

## Next session (proposed order)
1. **Demo feedback** from Mike's wife and friend; fix whatever got in the way.
2. **Distribution decision — open.** The APK download feels sketchy without the Play Store
   (Android warns for every sideloaded app). Recommended: **B — PWA first, Android app as an
   optional upgrade** for people who want to relay in the background and get notifications
   ("volunteers hold the flame"); C — Play Store internal testing — stays an option later
   (Google only distributes the app; messages never touch it). Not doing C for now.
3. If B: **one you across devices** (link your PWA and app, or Mac and phone, in person) so
   upgrading doesn't mean re-pairing. Then relax the Android-browser "get the app" page to
   "use here, or get the app for more".
4. "Hold the flame" opt-in (keep relaying after swipe-away); release-build checklist.

## Future (TODO, not scheduled)
- **Social recovery:** lose your phone without losing your friends. A few chosen friends each
  hold a piece of a recovery secret; meeting enough of them in person restores your identity
  and contacts on a new phone. (Mike loves this idea.)
- **One you across devices (merging identities):** today your Mac and your phone are two
  separate contacts. Link them in person (scan between your own devices) so friends see one
  "you", messages reach all your devices, and the browser-era identity can move into the app.
- **Group types (brainstorm 2026-11-21, Mike):**
  - **Close circle:** everyone in the group must have met everyone in person. A newcomer joins
    only when every member's app confirms "they're in my contacts" (unanimous + in person).
    Twist: the in-person ceremony pairs everyone with everyone, so a ceremony group is a close
    circle by default. Trade-off: members learn who is paired with whom (only among themselves).
  - **Sealed circle:** fixed members chosen at creation, nobody can ever be added; if anyone
    leaves, a signed "dissolve" record makes every member's app delete the group and its
    messages. Honest limits: can't force deletion on a device that never comes back or stop
    screenshots; a lost phone can't leave, so needs a rule (e.g. dissolve after N days away).
  - **Campfire vault:** shared storage that only opens when all key holders are in the same
    room: the key is split (secret sharing, every member holds one share), and opening means
    everyone scans each other's living codes in person; shares combine on the spot and the vault
    re-locks when apart. (Mike's day-one "split key" idea.) Limit: what's shown can be copied.
- **"Hold the flame":** optional setting to keep relaying after the app is swiped away.
- **1:1 messages carried by friends** (D3 / M10).


## Milestones
- **M8 — Groups relay and carry:** D1 + D2 (+ setting), tests (signatures, key vouching,
  inventory diff, limits), 3-profile browser test: A posts while B is offline, A leaves,
  C stays, B returns → B gets A's post from C.
- **M9 — Living QR:** D4 for pairing and ceremony, tests (tag freshness).
- **A1 — Android shell (test build):** D5 shell + foreground service + uptime probe; PR stays
  open until the overnight phone test.
- **A2 — Android for real:** D5 next steps 1–5 (survive swipe-away, local notifications,
  quiet status line, fewest permissions, icon + signed build).
- **M10 — 1:1 carried envelopes:** D3.

## Model (for expectations, see chat 2026-11-20)
Chance a friend's device is up to carry a message, phones only, no hearth:
web app everywhere 14–37%; native Android + web iPhone 91–99.9% (US mix) / 99%+ (worldwide).
