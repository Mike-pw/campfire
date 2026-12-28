// README and feature-tour screenshots: three people pair, chat, start a group, then make events,
// notes, lists, a share and a poll in real browsers over the public relays. Phone-sized shots go
// to docs/screenshots/ (README) and docs/screenshots/features/ (docs/FEATURES.md).
// Usage: node shots.mjs   (with `npx vite preview --port 4179` running in the repo root)
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const BASE = process.env.URL || 'http://localhost:4179/'
const OUT = new URL('../../docs/screenshots/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const LONG = 90000

async function person(name, { keepCarry = false } = {}) {
  const browser = await chromium.launch({
    args: ['--disable-features=WebRtcHideLocalIpsWithMdns'],
  })
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })
  await ctx.addInitScript(() => {
    try {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (t) => void (window.__clip = t), readText: async () => '' },
        configurable: true,
      })
    } catch {}
  })
  const page = await ctx.newPage()
  await page.goto(BASE)
  await page.locator('#name').fill(name)
  await page.getByRole('button', { name: 'Continue' }).click()
  const p = { browser, page, name }
  if (keepCarry) await snap(p, 'network')
  await page.getByRole('button', { name: 'Not now' }).click({ timeout: 20000 })
  return p
}

async function snap(p, file) {
  await p.page.evaluate(() =>
    ['preview', 'install'].forEach((id) => document.getElementById(id)?.remove()),
  )
  await p.page.waitForTimeout(400)
  await p.page.screenshot({ path: `${OUT}${file}.png`, caret: 'initial' })
  console.log('saved', file)
}

const home = async (p) => {
  for (let i = 0; i < 4; i++) {
    const back = p.page.getByRole('button', { name: 'Back' })
    if (!(await back.isVisible().catch(() => false))) break
    await back.click()
  }
}
async function action(p, label) {
  await p.page.getByRole('button', { name: label }).first().click()
  const opt = p.page.getByRole('button', { name: new RegExp(`^${label}`) }).last()
  if ((await p.page.locator('.sheet').count()) > 0) await opt.click()
}
const row = (p, name) => p.page.getByRole('button', { name: new RegExp(`^${name}`) }).first()
const openChat = async (p, name) => {
  await home(p)
  await row(p, name).click({ timeout: 30000 })
  await p.page.locator('#composer').waitFor()
}
const say = async (p, text) => {
  await p.page.locator('#composer').fill(text)
  await p.page.getByRole('button', { name: 'Send' }).click()
  await p.page.waitForTimeout(300)
}

async function pair(A, B, { shoot = false } = {}) {
  await home(A)
  await home(B)
  await action(A, 'Add a friend')
  await A.page.getByRole('button', { name: /Copy link/ }).waitFor()
  if (shoot) {
    // The code screen, without the test-only copy button.
    await A.page.waitForTimeout(800)
    await A.page.evaluate(() =>
      [...document.querySelectorAll('button')]
        .filter((b) => /Copy link/.test(b.textContent))
        .forEach((b) => (b.hidden = true)),
    )
    await snap(A, 'add-friend')
    await A.page.evaluate(() =>
      [...document.querySelectorAll('button')].forEach((b) => (b.hidden = false)),
    )
  }
  await A.page.getByRole('button', { name: /Copy link/ }).click()
  const link = (await A.page.evaluate(() => window.__clip)).replace(/^https?:\/\/[^/]+\//, BASE)
  await B.page.goto('about:blank')
  await B.page.goto(link)
  const match = (p) => p.page.getByRole('button', { name: /They match/ })
  await match(B).waitFor({ timeout: 60000 })
  await match(A).waitFor({ timeout: 60000 })
  if (shoot) await snap(B, 'compare-words')
  await match(A).click()
  await match(B).click()
  await row(A, B.name).waitFor({ timeout: 30000 })
  await row(B, A.name).waitFor({ timeout: 30000 })
}

const all = []
try {
  const maya = await person('Maya', { keepCarry: true })
  const sam = await person('Sam')
  const jo = await person('Jo')
  all.push(maya, sam, jo)
  await pair(maya, sam, { shoot: true })
  await pair(maya, jo)

  // A 1:1 chat.
  await openChat(maya, 'Sam')
  await openChat(sam, 'Maya')
  await say(sam, 'That was such a good night 🔥')
  await maya.page.getByText('That was such a good night').waitFor({ timeout: LONG })
  await say(maya, 'Right? Your guitar sounded great')
  await sam.page.getByText('Your guitar sounded').waitFor({ timeout: LONG })
  await say(sam, 'Same spot next Friday?')
  await maya.page.getByText('Same spot next Friday?').waitFor({ timeout: LONG })
  await say(maya, "I'm in. I'll bring the marshmallows")
  await maya.page.getByText('Delivered').waitFor({ timeout: LONG })
  await snap(maya, 'chat')

  // A group, by invites to friends met in person.
  await home(maya)
  await action(maya, 'Start a group')
  await maya.page.locator('#group-name').fill('Friday fire')
  await maya.page.locator('label', { hasText: 'Sam' }).click()
  await maya.page.locator('label', { hasText: 'Jo' }).click()
  await maya.page.getByRole('button', { name: 'Start group' }).click()
  for (const p of [sam, jo]) {
    await home(p)
    await p.page.getByRole('button', { name: 'Join' }).click({ timeout: LONG })
  }
  const post = async (p, title, text = '') => {
    await home(p)
    await row(p, 'Friday fire').click({ timeout: 30000 })
    await p.page.getByRole('button', { name: 'New post, event or note' }).click()
    await p.page.getByRole('button', { name: /^New post Ideas/ }).click()
    await p.page.locator('#topic-title').fill(title)
    if (text) await p.page.locator('#topic-text').fill(text)
    await p.page.getByRole('button', { name: 'Post', exact: true }).click()
  }
  const sees = async (p, title) => {
    await home(p)
    await row(p, 'Friday fire').click({ timeout: 30000 })
    await p.page.getByText(title).first().waitFor({ timeout: LONG })
  }
  await post(jo, 'Who has a spare camping chair?')
  await sees(maya, 'Who has a spare camping chair?')
  await post(sam, 'Song requests for Friday', 'I can learn two new ones by then')
  await sees(maya, 'Song requests for Friday')
  await post(maya, 'Firewood is sorted 🪵')
  await sees(jo, 'Firewood is sorted')
  await sees(sam, 'Firewood is sorted')
  await snap(sam, 'group')

  await home(maya)
  await snap(maya, 'home')

  // ---- Feature tour (docs/FEATURES.md): docs/screenshots/features/ ----
  const F = 'features/'
  mkdirSync(`${OUT}${F}`, { recursive: true })
  const group = async (p, tab) => {
    await home(p)
    const chats = p.page.getByRole('tab', { name: /^Chats/ })
    if (await chats.count()) await chats.click()
    await row(p, 'Friday fire').click({ timeout: 30000 })
    if (tab) await p.page.getByRole('tab', { name: new RegExp(`^${tab}`) }).click()
  }
  const newNote = async (p, kind, title) => {
    await group(p, 'Notes')
    await p.page.getByRole('button', { name: 'New note' }).click()
    await p.page
      .getByRole('button', { name: new RegExp(`^${kind}`) })
      .last()
      .click()
    await p.page.locator('#list-title').fill(title)
    await p.page.getByRole('button', { name: 'Create' }).click()
    await p.page.locator('#list-add').waitFor()
  }
  const addLines = async (p, lines) => {
    for (const t of lines) {
      await p.page.locator('#list-add').fill(t)
      await p.page.getByRole('button', { name: 'Add', exact: true }).click()
      await p.page.waitForTimeout(250)
    }
  }

  // Events: Let's meet, with Going / Maybe / Can't.
  await group(maya, 'Events')
  await maya.page.getByRole('button', { name: 'New event' }).click()
  await snap(maya, `${F}event-menu`)
  await maya.page
    .getByRole('button', { name: /^Let's meet/ })
    .last()
    .click()
  await maya.page.locator('#plan-title').fill('Friday fire at the lake')
  const friday = new Date(Date.now() + ((5 - new Date().getDay() + 7) % 7 || 7) * 86400000)
  await maya.page.locator('#plan-date').fill(friday.toISOString().slice(0, 10))
  await maya.page.locator('#plan-time').fill('19:30')
  await maya.page.locator('#plan-place').fill('North beach, by the big rock')
  await snap(maya, `${F}event-form`)
  await maya.page.getByRole('button', { name: 'Share', exact: true }).click()
  await group(sam, 'Events')
  await sam.page.getByText('Friday fire at the lake').first().click({ timeout: LONG })
  await sam.page
    .getByRole('button', { name: /^Going/ })
    .first()
    .click()
  await sam.page.waitForTimeout(500)
  await snap(sam, `${F}event`)

  // A plain note reads like a page.
  await newNote(maya, 'Note', 'Song ideas')
  await addLines(maya, [
    'Something everyone knows the words to for the start, then quieter ones once the fire is low.',
    '# Requests',
    'Wagon Wheel (Sam)',
    'Anything by the Tragically Hip #singalong',
  ])
  await snap(maya, `${F}note-page`)

  // A list with sub-items, progress and #tags; someone else ticks one.
  await newNote(maya, 'List', 'Camping kit')
  await addLines(maya, ['Tent #gear', 'Stove #gear', 'Marshmallows #food'])
  await maya.page.locator('.list-item .swipe', { hasText: 'Tent' }).click()
  await maya.page.getByRole('button', { name: /^Add a sub-item/ }).click()
  await addLines(maya, ['Pegs', 'Ground sheet'])
  await maya.page.locator('.sub-note').getByRole('button', { name: 'Cancel' }).click()
  await group(jo, 'Notes')
  await jo.page.getByRole('button', { name: /^List: Camping kit/ }).click({ timeout: LONG })
  await jo.page.locator('.list-item.sub', { hasText: 'Pegs' }).waitFor({ timeout: LONG })
  await jo.page.getByRole('checkbox', { name: /Pegs/ }).check()
  await maya.page.getByText('1/2 done').waitFor({ timeout: LONG })
  await snap(maya, `${F}list`)
  await maya.page.locator('.tag-bar .tag-chip', { hasText: '#gear' }).click()
  await snap(maya, `${F}list-tag`)
  await maya.page.locator('.tag-bar .tag-chip.on').click()

  // Who can write.
  await maya.page.getByRole('button', { name: 'Note options' }).click()
  await maya.page.getByRole('button', { name: /^Who can write/ }).click()
  await snap(maya, `${F}who-can-write`)
  await maya.page.getByRole('button', { name: /Everyone here/ }).click()

  // The Notes tab's own +.
  await group(maya, 'Notes')
  await maya.page.getByRole('button', { name: 'New note' }).click()
  await snap(maya, `${F}note-menu`)
  await maya.page.getByRole('button', { name: 'Cancel' }).last().click()

  // Share to…: a Personal note, read only and live for a friend.
  await home(maya)
  await maya.page
    .getByRole('button', { name: /^Personal/ })
    .first()
    .click()
  await maya.page
    .getByRole('button', { name: /^Add|New|\+/ })
    .last()
    .click()
  await maya.page.getByRole('button', { name: /^Note/ }).last().click()
  await maya.page.locator('#list-title').fill('Road trip in June')
  await maya.page.getByRole('button', { name: 'Create' }).click()
  await addLines(maya, [
    'Drive the coast road, stop at the lighthouse and the bakery in the harbour town.',
    'Two nights at the bay campground, one in town if it rains.',
  ])
  await maya.page.getByRole('button', { name: 'Note options' }).click()
  await maya.page.getByRole('button', { name: /^Share to/ }).click()
  await snap(maya, `${F}share-to`)
  await maya.page.getByRole('button', { name: /^With Jo/ }).click()
  await home(jo)
  await jo.page.getByRole('tab', { name: /^Notes/ }).click()
  await jo.page.getByRole('button', { name: /^Note: Road trip in June/ }).click({ timeout: LONG })
  await jo.page.getByText(/Shared by Maya/).waitFor({ timeout: LONG })
  await snap(jo, `${F}shared-read-only`)

  // A secret-ballot poll.
  await group(sam, 'More')
  await sam.page.getByRole('button', { name: /^New poll/ }).click()
  await sam.page.getByRole('button', { name: /^Poll/ }).last().click()
  await sam.page.locator('#poll-q').fill('Which Friday works best?')
  const opts = sam.page.locator('.plan-form input[type=text], .plan-form input:not([type])')
  await sam.page.getByPlaceholder('Option 1').fill('This Friday')
  await sam.page.getByPlaceholder('Option 2').fill('Next Friday')
  void opts
  await sam.page.getByRole('button', { name: 'Share', exact: true }).click()
  await group(jo, 'More')
  await jo.page.getByText('Which Friday works best?').first().click({ timeout: LONG })
  await jo.page.getByText('This Friday').first().click()
  await snap(jo, `${F}poll`)

  // Home: everything from every place, by kind.
  await home(maya)
  await maya.page.getByRole('tab', { name: /^Events/ }).click()
  await snap(maya, `${F}home-events`)
  await maya.page.getByRole('tab', { name: /^Notes/ }).click()
  await snap(maya, `${F}home-notes`)
  await maya.page.getByRole('tab', { name: /^Chats/ }).click()
} catch (e) {
  console.log('FAIL', e.message.split('\n')[0])
  for (const p of all)
    await p.page.screenshot({ path: `${OUT}../fail-${p.name}.png` }).catch(() => {})
  process.exitCode = 1
} finally {
  for (const p of all) await p.browser.close()
}
