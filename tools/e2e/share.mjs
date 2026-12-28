// Share to…: Maya shares a note from Personal with Sam. Sam reads it (no add box), sees Maya's
// next line arrive, and it goes away when Maya stops sharing.
// Usage: node share.mjs   (with `npx vite preview --port 4179` running in the repo root)
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const BASE = process.env.URL || 'http://localhost:4179/'
const OUT = new URL('./out/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const LONG = 90000
const t0 = Date.now()
const log = (...a) => console.log(`[share ${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a)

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

const all = []
try {
  const maya = await person('Maya')
  const sam = await person('Sam')
  all.push(maya, sam)
  await pair(maya, sam)
  log('paired')

  // Maya writes a note in Personal, then shares it with Sam.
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
  await maya.page.locator('#list-title').fill('Trip ideas')
  await maya.page.getByRole('button', { name: 'Create' }).click()
  const add = async (t) => {
    await maya.page.locator('#list-add').fill(t)
    await maya.page.getByRole('button', { name: 'Add', exact: true }).click()
    await maya.page.getByText(t).first().waitFor()
  }
  await add('Coast road on Saturday')
  await maya.page.getByRole('button', { name: 'Note options' }).click()
  await maya.page.getByRole('button', { name: /^Share to/ }).click()
  await maya.page.getByRole('button', { name: /^With Sam/ }).click()
  log('Maya shared her Personal note with Sam')

  await home(sam)
  await sam.page.getByRole('tab', { name: /^Notes/ }).click()
  await sam.page.getByRole('button', { name: /^Note: Trip ideas/ }).click({ timeout: LONG })
  await sam.page.getByText(/Shared by Maya/).waitFor({ timeout: LONG })
  await sam.page.getByText('Coast road on Saturday').waitFor({ timeout: LONG })
  if (await sam.page.locator('#list-add').isVisible()) throw new Error('Sam can write in it')
  log('Sam reads it, no add box')

  await add('Bakery in the harbour town')
  await sam.page.getByText('Bakery in the harbour town').waitFor({ timeout: LONG })
  log('Maya’s new line showed up for Sam')

  await maya.page.getByRole('button', { name: 'Note options' }).click()
  await maya.page.getByRole('button', { name: /^Share to/ }).click()
  await maya.page.getByRole('button', { name: /^✓ With Sam/ }).click()
  await sam.page.getByText(/no longer here/).waitFor({ timeout: LONG })
  log('Maya stopped sharing: gone for Sam')
  log('PASS')
} catch (e) {
  log('FAIL', e.message.split('\n')[0])
  for (const p of all)
    await p.page.screenshot({ path: `${OUT}share-${p.name}-fail.png` }).catch(() => {})
  process.exitCode = 1
} finally {
  for (const p of all) {
    if (p.errors.length) log(`${p.name} page errors:`, p.errors.slice(0, 5))
    await p.browser.close()
  }
}
