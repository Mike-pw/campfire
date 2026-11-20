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

## Your identity is tied to the web address

Campfire keeps your identity key and your contacts in the browser's storage for one web address
(`CANONICAL_ORIGIN` in [src/config.js](src/config.js)). That has two consequences:

- **Previews and localhost are separate identities.** Any build not served from the real address
  shows a "Preview build" banner. Don't pair with real friends there: those contacts exist only
  on that preview address.
- **Changing the address means everyone re-pairs.** Moving to a new domain (or renaming
  the `workers.dev` subdomain) starts everyone with a fresh identity and an empty contact list. Pick the
  address once. (An identity export/move feature may come later.)

## Outside services

- **Cloudflare (Workers static assets):** serves the static files.
- **Nostr relays** (`RELAYS` in `src/config.js`): used by Trystero only to exchange encrypted
  connection offers; message content never passes through them.
- **STUN** (Trystero defaults: Google and Cloudflare): helps devices find a direct route.

## Going public later

1. Scan the history for secrets, then make the GitHub repo public.
2. Either keep Cloudflare (recommended: it can send the real security headers), or move to
   GitHub Pages. GitHub Pages can't send headers, so you'd lose `_headers` and rely on the meta
   CSP + the frame-busting check only. You'd also need to set `base` to `/<repo>/` if not
   served from a domain root.
