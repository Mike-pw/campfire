# Cross-browser acceptance runs

Real browsers (Playwright), real public relays, a preview build of the app. Each browser is a
separate person with its own identity.

```sh
npm run build && npx vite preview --port 4179 --strictPort   # in the repo root
cd tools/e2e && npm install --ignore-scripts=false && npx playwright install chromium webkit
node pair.mjs chromium webkit            # pair, sealed, a message each way, "Delivered"
node trio.mjs chromium webkit chromium   # + introduction (waits, then seals) and a group
node library.mjs                         # a library: keepers, tappable links, search
node notes.mjs                           # Notes tab +, sub-items, progress, #tag filter
node tour.mjs                            # every main screen at 360px: flags anything too wide
node share.mjs                           # Share to…: a live, read-only copy for a friend
node page.mjs                            # a plain note reads like a page (one person)
```

`URL=… node pair.mjs …` points at another build. Screenshots land in `out/`.

Limits on one machine with no relay fallback (the local preview has no `/api/turn`): Chromium
is started with local addresses visible; two WebKits can't reach each other; Playwright's
Firefox makes no WebRTC connections on macOS. Those pairs need real devices (docs/FINAL_TEST.md).

`node shots.mjs` remakes the README screenshots in `docs/screenshots/` (Maya, Sam and Jo pair,
chat and start a group; the preview banner and install button are left out of the shots).

How these were built, and how to explore with the Chrome DevTools MCP first: [docs/BROWSER_TESTING.md](../../docs/BROWSER_TESTING.md).
