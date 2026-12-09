# Testing Campfire in real browsers: how it has been done

A handoff for an agent that will write the testing instructions and workflows for this repo. It
records how the previous agent (Claude Code) used the **Chrome DevTools MCP** server and
**Playwright** on Campfire, what each is good for, the recipes that worked, and every trap that
cost time. Everything here was used for real between 2026-11-20 and 2026-12-08.

---

## 1. The two tools, and when to use which

|                     | Chrome DevTools MCP                                                                                                    | Playwright (`tools/e2e/`)                                                                      |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **What it is**      | An MCP server (`npx -y chrome-devtools-mcp@latest`) that drives one real Chrome, through tool calls made one at a time | A Node library that drives Chromium, WebKit and Firefox from a script                          |
| **Best for**        | Exploring, debugging, one-off checks, reading or seeding app state, "why does this screen look wrong"                  | Repeatable flows with several people, cross-engine runs, regression checks, README screenshots |
| **People per test** | Several, using `isolatedContext` (separate storage per name)                                                           | Several, one browser instance per person                                                       |
| **Engines**         | Chrome only                                                                                                            | Chromium, WebKit (Safari's engine); Firefox can't do WebRTC here (section 5.5)                 |
| **Repeatable**      | No: each run is a conversation of tool calls                                                                           | Yes: `node tools/e2e/<script>.mjs`                                                             |
| **Cost**            | Many tool calls; each result enters the agent's context                                                                | One command; only the log lines come back                                                      |

**Rule of thumb:** explore and debug with DevTools MCP. Once a flow works, write it down as a
Playwright script so it can be rerun without thinking. The previous agent did exactly this:
pairing, introductions, groups and libraries were first checked by hand over the MCP, then
became `pair.mjs`, `trio.mjs` and `library.mjs`.

---

## 2. What to know about the app before testing

- **Builds and ports:**
  - `npm run dev` (Vite dev server, default 5173; other free ports such as 5199 also used) serves
    **source modules**, so a page can `await import('/src/contacts.js')`. It has **no CSP and no
    service worker**.
  - `npm run build && npx vite preview --port 4179 --strictPort` serves the **production build**,
    with the CSP and the service worker. Use this for anything that should match what users
    get. All Playwright scripts default to `http://localhost:4179/` (override with `URL=`).
- **Identities are per web address.** Anything not on the production address shows a "Preview
  build" banner and has its own identities. Never pair real friends on a preview, and never test
  on the production address with Mike's identity.
- **Test-only affordances** exist only off the production address (`isRealApp()` false):
  - "Copy link (test builds only)" on the Add-a-friend screen, so a second browser can join
    without a camera.
  - `globalThis.campfireDebug` (src/main.js), with read-only helpers such as `friends(codeSecret)`
    (sealed / waiting / introduced, no secrets), `groupKeys()`, `links()`, `commits()`,
    `markMet()` and `capsuleSoon()`. Use these to check internal state instead of guessing from
    the screen. Add new helpers there when a test needs a fact the UI doesn't show. Never return
    secrets from them.
- **First run** is: `#name` field → **Continue** → "Keep the fire going / We are the network"
  screen → **I'll help carry** or **Not now**.
- **Locally there is no TURN.** `/api/turn` returns 404 on a preview, so connections are direct
  only. Ignore those 404s in console checks.
- **Storage:** messages and contacts are encrypted in IndexedDB with non-extractable keys. You
  can't read them from DevTools storage panels, so use `campfireDebug` or the UI.
- **Rate limit:** at most one message a second per conversation. A second send within the second
  waits its turn (since 2026-12-07).

---

## 3. Chrome DevTools MCP: how it was used

### 3.1 Tools that mattered (from the transcripts)

| Tool                                  | Calls  | How it was used                                                                  |
| ------------------------------------- | ------ | -------------------------------------------------------------------------------- |
| `evaluate_script`                     | 165    | The workhorse: run an async function in the page, act and read state in one call |
| `new_page`                            | 27     | Always with `isolatedContext: "<person>"` so each person has their own storage   |
| `close_page`                          | 21     | Tidy up after each scenario                                                      |
| `navigate_page`                       | 16     | Open a pairing link in the second person's page; reload                          |
| `take_snapshot`                       | 15     | The accessibility tree with `uid`s, to click reliably                            |
| `take_screenshot`                     | 12     | Look at a screen (layout bugs, overlaps)                                         |
| `click`                               | 12     | By `uid` from the latest snapshot                                                |
| `emulate`                             | 3      | Phone viewport: `"390x844x2,mobile,touch"`                                       |
| `list_console_messages`, `list_pages` | 1 each | Console errors; recovering page ids                                              |

### 3.2 Recipe: two or three people on one machine

```text
new_page  { url: "http://localhost:4179/", isolatedContext: "ana3" }   → pageId 19
new_page  { url: "http://localhost:4179/", isolatedContext: "ben3" }   → pageId 20
new_page  { url: "http://localhost:4179/", isolatedContext: "cal3" }   → pageId 21
emulate   { pageId: 19, viewport: "390x844x2,mobile,touch" }           (optional)
```

Give each scenario **fresh context names** (`ana3`, not `ana`), so old identities and friends
don't leak in from an earlier run.

### 3.3 Recipe: onboarding and acting through `evaluate_script`

One call can fill, submit, wait and return what's on screen:

```js
;async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const name = document.querySelector('#name')
  name.value = 'Ana'
  name.form.requestSubmit()
  await wait(1500)
  ;[...document.querySelectorAll('button')].find((b) => b.textContent === 'Not now')?.click()
  await wait(500)
  return document.body.innerText.slice(0, 700)
}
```

Return **short text**: the result goes into the agent's context, and whole pages waste it.

### 3.4 Recipe: pairing two pages (no camera)

1. In Ana's page, stub the clipboard, then press the test-only copy button:
   ```js
   ;async () => {
     navigator.clipboard.writeText = async (t) => (window.__clip = t)
     ;[...document.querySelectorAll('button')]
       .find((b) => b.textContent.includes('Add a friend'))
       .click()
     await new Promise((r) => setTimeout(r, 800))
     ;[...document.querySelectorAll('button')]
       .find((b) => b.textContent.includes('Copy link'))
       .click()
     return window.__clip
   }
   ```
   (`navigator.clipboard.readText()` timed out in the MCP's Chrome; capturing `writeText` works.)
2. `navigate_page` Ben's page to that link (rewrite the origin to the local one if needed).
3. Click **They match — save** on both pages. The words must match, and the inviter shows its
   confirm screen only after the scanner's hello arrives.
4. Check: `campfireDebug.friends()` shows `sealed: true`, and with the code's secret,
   `isCodeSecret: false`.

### 3.5 Recipe: seeding state from source modules (dev server only)

On `npm run dev`, a page can import the app's own modules and build a situation directly. That's
much faster than clicking through, for states that are hard to reach:

```js
;async () => {
  const store = await import('/src/store.js')
  store.setName('Mike')
  const c = await import('/src/contacts.js')
  const crypto = await import('/src/crypto.js')
  c.addContact({ userId: 'S'.repeat(22), name: 'Sam', pairSecret: crypto.randomBase64url(32) })
  location.reload()
  return 'seeded'
}
```

Use it for UI states (a held message, a moved friend, a card). Don't use it to prove that the
network paths work: for those, pair for real.

### 3.6 Recipe: clicking by uid

`take_snapshot` → find the element's `uid` in the tree → `click { pageId, uid }`. Pass
`includeSnapshot: true` on the click to get the next tree without another call. This was more
reliable than text search for friend rows and sheet items whose text repeats.

### 3.7 Traps hit with the MCP

| Symptom                                              | Cause                                         | Fix                                                                                     |
| ---------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------- |
| The page runs an **old build** after `npm run build` | The preview's service worker serves its cache | In the page: unregister service workers, delete all caches, then reload (snippet below) |
| `history.back()` broke every later call              | It destroyed the page's execution context     | Navigate to the URL instead (`navigate_page`)                                           |
| Clipboard reads time out                             | No clipboard permission in the MCP's Chrome   | Stub `writeText` as in 3.4                                                              |
| Finding buttons by text clicked the wrong thing      | Labels repeat (home button vs sheet item)     | Snapshot + `uid`, or filter on the sheet (`.sheet`)                                     |
| Old friends appear in a "new" person                 | The context name was reused                   | New `isolatedContext` names per scenario                                                |
| Can't see whether a friendship is sealed             | It's in encrypted storage                     | `campfireDebug.friends()` (add helpers there)                                           |

```js
;async () => {
  const regs = await navigator.serviceWorker.getRegistrations()
  await Promise.all(regs.map((r) => r.unregister()))
  for (const k of await caches.keys()) await caches.delete(k)
  location.reload()
  return regs.length
}
```

---

## 4. The Android app's WebView (emulator), over raw CDP

The MCP drives desktop Chrome, not an app's WebView, so the emulator was driven like this:

1. Emulator running (`emulator -avd campfire-test -no-window -no-audio -no-snapshot-save`),
   debug build installed with **`adb install -r`**. On Mike's real phone, **never uninstall**:
   that deletes its identity.
2. Forward the WebView's DevTools socket:
   ```sh
   PID=$(adb shell pidof app.campfire.poc)
   adb forward tcp:9444 localabstract:webview_devtools_remote_$PID
   ```
   (9333 was also used; any free port works. The PID changes when the app restarts, so forward
   again then.)
3. Run expressions with a 25-line CDP script (Node 22+ has `fetch` and `WebSocket` built in):
   ```js
   // cdp-eval.mjs: node cdp-eval.mjs <port> "<expression>"
   const [port, expression] = process.argv.slice(2)
   const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
   const page = targets.find((t) => t.type === 'page' && t.url.includes('campfire'))
   if (!page) (console.log(JSON.stringify(targets.map((t) => [t.type, t.url]))), process.exit(1))
   const ws = new WebSocket(page.webSocketDebuggerUrl)
   await new Promise((r) => ws.addEventListener('open', r))
   ws.send(
     JSON.stringify({
       id: 1,
       method: 'Runtime.evaluate',
       params: { expression, awaitPromise: true, returnByValue: true },
     }),
   )
   const msg = await new Promise((r) =>
     ws.addEventListener('message', (e) => {
       const m = JSON.parse(e.data)
       if (m.id === 1) r(m)
     }),
   )
   console.log(JSON.stringify(msg.result?.result?.value ?? msg.result ?? msg.error))
   ws.close()
   ```
4. For native parts that JS can't see (the share sheet for "Give Campfire to a friend",
   permission dialogs), use `adb shell screencap -p /sdcard/s.png && adb pull /sdcard/s.png`
   and look at the image. (Not tried yet, but worth adding: `adb shell uiautomator dump` for
   the native view tree.)

---

## 5. Playwright: how it was used

### 5.1 Setup (kept apart from the app)

Playwright has its own `tools/e2e/package.json` so it never enters the app's dependencies.

```sh
npm run build && npx vite preview --port 4179 --strictPort   # repo root, keep running
cd tools/e2e && npm install --ignore-scripts=false && npx playwright install chromium webkit
node pair.mjs chromium webkit
```

The repo's `.npmrc` turns install scripts off, which is fine for Playwright: browsers come from
`npx playwright install`, not from an install script.

### 5.2 The scripts

| Script                         | What it proves                                                                                                                  | Typical time |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| `pair.mjs <engineA> <engineB>` | Pair across engines; both sealed; secret ≠ the code's; a message each way, "Delivered"                                          | 2–3 s        |
| `trio.mjs <a> <b> <c>`         | + introduction (the message waits while unsealed, then seals and arrives) and a group by invites (posts reach all, 3 of 3 keys) | ~9 s         |
| `library.mjs`                  | A library: made, added to, "Help keep it", "On 3 phones", links open through "Leaving Campfire", search finds a line            | ~8 s         |
| `shots.mjs`                    | README screenshots in `docs/screenshots/` (Maya, Sam, Jo)                                                                       | ~15 s        |

Each prints one line per step with elapsed time, then **PASS** or **FAIL <first error line>**,
saves screenshots of every person on failure to `tools/e2e/out/`, and lists uncaught page
errors.

### 5.3 Patterns the scripts share

- **One browser per person**, phone viewport (`390×844`, `deviceScaleFactor: 2` for shots).
- **Clipboard stub** via `context.addInitScript` (defines `navigator.clipboard.writeText` to
  save into `window.__clip`), then press "Copy link (test builds only)".
- **Opening a pairing link in the second browser:** `goto('about:blank')` then `goto(link)`.
  A `goto` that only changes the `#hash` doesn't re-route, and reloading after the app has read
  the link fails, because the app clears the hash once it has used it.
- **Selectors** are roles and labels the app already has, not CSS:
  - `#name`, `#composer`, `#list-add`, `#list-title`, `#group-name`, `#topic-title`, `#search`;
  - buttons: `Continue`, `Not now`, `Send`, `They match — save` (`/They match/`),
    `New post, plan or note`, `Search everything`, `Help keep it on this phone`;
  - a chat or group row: `getByRole('button', { name: /^Sam/ })`;
  - **group tabs are `role="tab"`** with counts ("Notes 1"): `getByRole('tab', { name: /^Notes/ })`.
- **The + sheet:** once you have chats, "Add a friend" and "Start a group" live in a sheet
  (`.sheet`, `role="dialog"`). Click the home button, then the sheet item:
  `getByRole('button', { name: /^Add a friend/ }).last()`. Sheet items' names include their
  hint ("New post Ideas, questions, news"), so match with `^` and enough words to be unique.
- **"Meet" (introductions) and "Join" (group invites)** open the chat or group by themselves:
  check whether `#composer` is visible before clicking a row.
- **Back to home:** press `Back` until it's gone.
- **Wait for outcomes, not time:** `getByText('Delivered').waitFor()`, a message's text on the
  other side, `campfireDebug` values. Use timeouts of 60–90 s for network steps.

### 5.4 Screenshots for docs

- Remove the preview banner and the install button first:
  `['preview', 'install'].forEach((id) => document.getElementById(id)?.remove())`.
- Hide test-only buttons (`Copy link…`) before shooting the code screen.
- Use believable names and content (Maya, Sam, Jo; "Same spot next Friday?").
- **Check every image by looking at it.** That's how the install button covering the + button
  was found, along with the truncated library lines.

### 5.5 Engines on one Mac, and what can't be tested here

| Pair                | Status                                       | Why                                                                                                                                                                            |
| ------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Chromium ↔ Chromium | Reliable                                     | Launch with `--disable-features=WebRtcHideLocalIpsWithMdns` so local addresses are usable                                                                                      |
| Chromium ↔ WebKit   | Works; **about 1 run in 4 fails to connect** | WebKit hides local addresses and Playwright can't switch that off. With no TURN locally, some runs get "couldn't connect directly". Proven to be the setup, not the code (5.7) |
| WebKit ↔ WebKit     | Fails                                        | Both hide local addresses                                                                                                                                                      |
| Firefox ↔ anything  | Fails                                        | Playwright's Firefox gathers **no ICE candidates** on this Mac, not even page to itself (checked with a two-`RTCPeerConnection` loopback in one page)                          |

So **Firefox, Safari↔Safari and iPhone Safari stay manual** (docs/FINAL_TEST.md, Browsers).

### 5.6 Other uses of Playwright that paid off

- **CSP warnings:** a "Refused to apply a stylesheet" in WebKit came from Playwright's own
  screenshot (it injects a style to hide the caret). Proved by counting the warnings before and
  after one screenshot. Campfire itself injects no styles.
- **Mermaid diagrams:** README diagrams were rendered with `mermaid` (npm) inside a Playwright
  page to check they parse and read well before pushing.
- **Probes:** for any "why is this stuck", write a 10-line script that loads the page, does the
  step, and prints the buttons (`getByRole('button').allInnerTexts()`) or takes a screenshot.
  That's how the second first-run screen was found.

### 5.7 Telling a flaky network from a regression

When a cross-engine run fails after a change:

1. Look at the failure screenshots. "Found your friend, but your devices couldn't connect
   directly" means the network layer; a stuck screen usually means the script.
2. Build the **previous commit** in a scratch clone and serve it on another port:
   ```sh
   git clone -q --branch <branch> <repo> /tmp/old && cd /tmp/old && git checkout <sha>
   npm ci && npx patch-package && npx vite build && npx vite preview --port 4180 --strictPort
   ```
3. Alternate runs: `URL=http://localhost:4180/ node pair.mjs chromium webkit` and the new one,
   four rounds each. On 2026-12-08 both failed now and then, so it was the setup.

---

## 6. Running long commands (agent harness lessons)

- **Don't pipe a long run through `tail`.** It holds every line until the end, so a hung run
  shows nothing. Run plain, or in the background, and read the log.
- macOS has no `timeout` command. Use Playwright's own timeouts, or the harness's.
- Prefer one command that runs several scripts and `grep`s for `PASS|FAIL|errors`: it's cheap in
  context.
- A loop over engine pairs needs separate arguments: `for pr in chromium:webkit …; do node
pair.mjs ${pr%%:*} ${pr##*:}; done` (quoting `"a b"` passes one argument).

---

## 7. What a run must never do

- Never uninstall Campfire on a real phone (`adb install -r` only).
- Never test on the production address with a real identity, and never pair real friends on a
  preview.
- Never return secrets from `campfireDebug` or log them. Pairing links in logs are test-only and
  expire in minutes, but keep them out of committed files.
- Don't merge on a red `test` check. The Cloudflare "Workers Builds" check always fails on
  branches (setup, not code). On `main` it must pass.

---

## 8. Where results are recorded

- `docs/FINAL_TEST.md`: the real-device checklist, plus a Browsers section with automated
  results and what's left by hand.
- `docs/WHO_CAN_READ.md`: each security claim, with the browser test that showed it.
- README "Field notes": dated real-device and cross-browser results.
- `tools/e2e/README.md`: how to run the scripts.

## 9. Ideas for the workflows you write

- A **pre-merge workflow**: build → preview → `pair.mjs chromium chromium` →
  `trio.mjs chromium webkit chromium` → `library.mjs`; retry a WebKit failure once before calling
  it real (5.5).
- A **"new feature" workflow**: explore with DevTools MCP (seed state on the dev server, look at
  screenshots) → write a Playwright script with the same steps → add a `campfireDebug` helper for
  any fact the screen doesn't show → record the result in FINAL_TEST.md.
- A **docs-images workflow**: `shots.mjs` → look at every image → commit.
- An **Android workflow**: emulator + `adb install -r` + port forward + `cdp-eval.mjs` for
  state, `screencap` for native screens.
