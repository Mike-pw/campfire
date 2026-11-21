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

## D5. Native Android (next)
- Capacitor shell around the same web code + a small **own** Kotlin foreground service (no
  extra dependency) so Android phones keep relaying/carrying in the background. Quiet,
  permanent status line ("Keeping the fire going"), no alerts. Overnight uptime + battery
  test on a real phone decides whether the web view can do the background work or a native
  relay core is needed.
- Later: NFC tap-to-pair (Android host card emulation), "Give Campfire to a friend"
  (app file over Wi-Fi, NFC starts it), nearby sync without internet.

## Milestones
- **M8 — Groups relay and carry:** D1 + D2 (+ setting), tests (signatures, key vouching,
  inventory diff, limits), 3-profile browser test: A posts while B is offline, A leaves,
  C stays, B returns → B gets A's post from C.
- **M9 — Living QR:** D4 for pairing and ceremony, tests (tag freshness).
- **A1 — Android shell (test build):** D5 shell + foreground service + uptime probe; PR stays
  open until the overnight phone test.
- **M10 — 1:1 carried envelopes:** D3.

## Model (for expectations, see chat 2026-11-20)
Chance a friend's device is up to carry a message, phones only, no hearth:
web app everywhere 14–37%; native Android + web iPhone 91–99.9% (US mix) / 99%+ (worldwide).
