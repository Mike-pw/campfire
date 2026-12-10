// Libraries in real browsers: Maya makes one in a group, Sam adds to it (and so keeps it), Jo
// helps keep it. Every phone sees all lines and "kept on 3 phones"; a link opens through
// "Leaving Campfire"; search finds a line by a word in it. Also saves docs/screenshots/library.png.
// Usage: node library.mjs   (with `npx vite preview --port 4179` running in the repo root)
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const BASE = process.env.URL || 'http://localhost:4179/'
const SHOTS = new URL('../../docs/screenshots/', import.meta.url).pathname
const OUT = new URL('./out/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const LONG = 90000
const t0 = Date.now()
const log = (...a) => console.log(`[library ${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a)

async function person(name) {
  const browser = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] })
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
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
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(BASE)
  await page.locator('#name').fill(name)
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Not now' }).click({ timeout: 20000 })
  return { browser, page, name, errors }
}

const home = async (p) => {
  for (let i = 0; i < 5; i++) {
    const back = p.page.getByRole('button', { name: 'Back' })
    if (!(await back.isVisible().catch(() => false))) break
    await back.click()
  }
}
async function action(p, label) {
  await p.page.getByRole('button', { name: label }).first().click()
  if ((await p.page.locator('.sheet').count()) > 0)
    await p.page
      .getByRole('button', { name: new RegExp(`^${label}`) })
      .last()
      .click()
}
const row = (p, name) => p.page.getByRole('button', { name: new RegExp(`^${name}`) }).first()

async function pair(A, B) {
  await home(A)
  await home(B)
  await action(A, 'Add a friend')
  await A.page.getByRole('button', { name: /Copy link/ }).click()
  const link = (await A.page.evaluate(() => window.__clip)).replace(/^https?:\/\/[^/]+\//, BASE)
  await B.page.goto('about:blank')
  await B.page.goto(link)
  const match = (p) => p.page.getByRole('button', { name: /They match/ })
  await match(B).waitFor({ timeout: 60000 })
  await match(A).waitFor({ timeout: 60000 })
  await match(A).click()
  await match(B).click()
  await row(A, B.name).waitFor({ timeout: 30000 })
  await row(B, A.name).waitFor({ timeout: 30000 })
}

const openLibrary = async (p) => {
  await home(p)
  await row(p, 'Shop crew').click({ timeout: 30000 })
  await p.page.getByRole('tab', { name: /^Notes/ }).click()
  await p.page.getByRole('button', { name: /^Library: Welding/ }).click({ timeout: LONG })
  await p.page.locator('#list-add').waitFor()
}
const addLine = async (p, text) => {
  await p.page.locator('#list-add').fill(text)
  await p.page.locator('#list-add').press('Enter')
  await p.page.getByText(text.split(' ').slice(-2).join(' ')).first().waitFor({ timeout: 30000 })
}
const keptOn = (p, n) => p.page.getByText(new RegExp(`On ${n} phones`)).waitFor({ timeout: LONG })

const all = []
try {
  const maya = await person('Maya')
  const sam = await person('Sam')
  const jo = await person('Jo')
  all.push(maya, sam, jo)
  await pair(maya, sam)
  await pair(maya, jo)
  log('paired')

  await home(maya)
  await action(maya, 'Start a group')
  await maya.page.locator('#group-name').fill('Shop crew')
  await maya.page.locator('label', { hasText: 'Sam' }).click()
  await maya.page.locator('label', { hasText: 'Jo' }).click()
  await maya.page.getByRole('button', { name: 'Start group' }).click()
  for (const p of [sam, jo]) {
    await home(p)
    await p.page.getByRole('button', { name: 'Join' }).click({ timeout: LONG })
  }
  log('group "Shop crew" with Sam and Jo')

  // Maya makes a library.
  await home(maya)
  await row(maya, 'Shop crew').click()
  await maya.page.getByRole('button', { name: 'New post, event or note' }).click()
  await maya.page.getByRole('button', { name: /^Note…/ }).click()
  await maya.page.getByRole('button', { name: /^Library/ }).click()
  await maya.page.getByText(/agrees the group keeps their lines/).waitFor()
  await maya.page.locator('#list-title').fill('Welding')
  await maya.page.getByRole('button', { name: 'Create' }).click()
  await maya.page.locator('#list-add').waitFor()
  await maya.page.getByRole('heading', { name: 'Library' }).waitFor()
  await maya.page.getByText(/On 1 phone\b/).waitFor({ timeout: 30000 })
  await addLine(maya, 'https://example.com/tack-jig Tack jig from scrap angle #jig')
  log('Maya made the library and added a line')

  // Sam adds a line: that makes his phone a keeper too.
  await openLibrary(sam)
  await sam.page.getByText('Tack jig from scrap angle').waitFor({ timeout: LONG })
  await addLine(sam, 'https://example.com/spool Spool holder from a bike hub #mig')
  await keptOn(sam, 2)
  log('Sam added a line; kept on 2 phones')

  // Jo just reads, then helps keep it.
  await openLibrary(jo)
  await jo.page.getByText('Spool holder from a bike hub').waitFor({ timeout: LONG })
  await jo.page.getByRole('button', { name: 'Help keep it on this phone' }).click()
  await keptOn(jo, 3)
  await jo.page.getByText(/this one too/).waitFor()
  await keptOn(maya, 3)
  log('Jo helps keep it; kept on 3 phones (seen by Maya too)')

  // Links are tappable and go through "Leaving Campfire".
  await jo.page.getByRole('link', { name: /example\.com\/spool/ }).click()
  await jo.page
    .getByText(/Leaving Campfire|example\.com/)
    .first()
    .waitFor()
  const dialog = await jo.page.locator('.overlay, [role=dialog]').last().innerText()
  log('link dialog:', dialog.replace(/\s+/g, ' ').slice(0, 80))
  await jo.page.getByRole('button', { name: 'Cancel' }).click()

  // Search finds a line by a word in it.
  await home(sam)
  await sam.page.getByRole('button', { name: 'Search everything' }).click()
  await sam.page.locator('#search').fill('jig')
  await sam.page.getByText('Welding').first().waitFor({ timeout: 10000 })
  const hit = await sam.page.locator('.list').last().innerText()
  log('search "jig":', hit.replace(/\s+/g, ' ').slice(0, 90))

  // Every phone sees both lines.
  await openLibrary(maya)
  await maya.page.getByText('Spool holder from a bike hub').waitFor({ timeout: LONG })
  await maya.page.evaluate(() =>
    ['preview', 'install'].forEach((id) => document.getElementById(id)?.remove()),
  )
  await maya.page.screenshot({ path: `${SHOTS}library.png` })
  const keepers = await maya.page.evaluate(() => document.querySelector('.kept-note')?.innerText)
  log('Maya sees:', keepers.replace(/\s+/g, ' ').slice(0, 120))
  log('PASS')
} catch (e) {
  log('FAIL', e.message.split('\n')[0])
  for (const p of all)
    await p.page.screenshot({ path: `${OUT}library-${p.name}-fail.png` }).catch(() => {})
  process.exitCode = 1
} finally {
  for (const p of all) {
    if (p.errors.length) log(`${p.name} page errors:`, p.errors.slice(0, 5))
    await p.browser.close()
  }
}
