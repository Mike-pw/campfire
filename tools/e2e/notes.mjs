// Sub-items, #tags and the Notes tab's own +, in real browsers: Maya makes a List from the
// Notes tab, adds a sub-item through the line menu; Sam sees it indented, ticks it, filters by a
// tag and searches all notes for it.
// Usage: node notes.mjs   (with `npx vite preview --port 4179` running in the repo root)
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const BASE = process.env.URL || 'http://localhost:4179/'
const OUT = new URL('./out/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const LONG = 90000
const t0 = Date.now()
const log = (...a) => console.log(`[notes ${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a)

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

const lines = (p) =>
  p.page
    .locator('ul.list-items li.list-item')
    .evaluateAll((els) =>
      els.map(
        (e) => (e.classList.contains('sub') ? '  ' : '') + e.innerText.replace(/\s+/g, ' ').trim(),
      ),
    )
const all = []
try {
  const maya = await person('Maya')
  const sam = await person('Sam')
  all.push(maya, sam)
  await pair(maya, sam)
  await home(maya)
  await action(maya, 'Start a group')
  await maya.page.locator('#group-name').fill('Shop crew')
  await maya.page.locator('label', { hasText: 'Sam' }).click()
  await maya.page.getByRole('button', { name: 'Start group' }).click()
  await home(sam)
  await sam.page.getByRole('button', { name: 'Join' }).click({ timeout: LONG })
  log('paired, group made')

  // On the Notes tab, + offers note types straight away (no "Note…" step).
  await home(maya)
  await row(maya, 'Shop crew').click()
  await maya.page.getByRole('tab', { name: /^Notes/ }).click()
  await maya.page.getByRole('button', { name: 'New note' }).click()
  await maya.page.getByRole('button', { name: /^List/ }).last().click()
  await maya.page.locator('#list-title').fill('Shop')
  await maya.page.getByRole('button', { name: 'Create' }).click()
  await maya.page.locator('#list-add').waitFor()
  log('Notes tab + went straight to note types')

  const add = async (t) => {
    await maya.page.locator('#list-add').fill(t)
    await maya.page.locator('#list-add').press('Enter')
    await maya.page.getByText(t.replace(/ #\S+/g, '')).first().waitFor({ timeout: 10000 })
  }
  await add('Welder #tools')
  await add('Grinder')
  // Sub-item under Welder, through the line menu.
  await maya.page.locator('.list-item .swipe', { hasText: 'Welder' }).click()
  await maya.page.getByRole('button', { name: /^Add a sub-item/ }).click()
  await maya.page.getByText(/Adding under “Welder #tools”/).waitFor()
  await add('Rods #mig')
  await maya.page.locator('.list-item.sub', { hasText: 'Rods' }).waitFor()
  log('Maya sees:', await lines(maya))
  const order = await lines(maya)
  if (!/Welder/.test(order[0]) || !/^  .*Rods/.test(order[1]) || !/0\/1 done/.test(order[0]))
    throw new Error('sub-item not under its parent: ' + order.join(' | '))

  // Sam sees the same shape, ticks the sub-item: progress updates.
  await home(sam)
  await row(sam, 'Shop crew').click({ timeout: 30000 })
  await sam.page.getByRole('tab', { name: /^Notes/ }).click()
  await sam.page
    .getByRole('button', { name: /^List: Shop/ })
    .first()
    .click({ timeout: LONG })
  await sam.page.locator('.list-item.sub', { hasText: 'Rods' }).waitFor({ timeout: LONG })
  await sam.page.getByRole('checkbox', { name: /Rods/ }).check()
  await sam.page.getByText('1/1 done').waitFor({ timeout: 10000 })
  await maya.page.getByText('1/1 done').waitFor({ timeout: LONG })
  log('Sam ticked the sub-item; both see 1/1 done')

  // Tags: the tag bar filters; then search all notes for it.
  await sam.page.locator('.tag-bar .tag-chip', { hasText: '#mig' }).click()
  const filtered = await lines(sam)
  log('filtered #mig:', filtered)
  if (filtered.some((l) => /Grinder/.test(l))) throw new Error('filter kept Grinder')
  await sam.page.getByRole('button', { name: '#mig in all notes' }).click()
  const q = await sam.page.locator('#search').inputValue()
  await sam.page.getByText('Shop').first().waitFor({ timeout: 10000 })
  log('search opened with', JSON.stringify(q))
  if (q !== '#mig') throw new Error('search query ' + q)
  await sam.page.getByRole('button', { name: 'Back' }).first().click()
  await sam.page.locator('#list-add').waitFor()
  await sam.page.screenshot({ path: `${OUT}notes-sam.png` })

  // Who can write: Maya makes it hers only; Sam can read but not add or tick.
  await maya.page.getByRole('button', { name: 'Note options' }).click()
  await maya.page.getByRole('button', { name: /^Who can write/ }).click()
  await maya.page.getByRole('button', { name: /^Only me/ }).click()
  await sam.page.getByText(/Only Maya writes here/).waitFor({ timeout: LONG })
  if (await sam.page.locator('#list-add').isVisible()) throw new Error('Sam can still add')
  if (!(await sam.page.getByRole('checkbox', { name: /Rods/ }).isDisabled()))
    throw new Error('Sam can still tick')
  log('Only me: Sam reads only')
  await maya.page.getByRole('button', { name: 'Note options' }).click()
  await maya.page.getByRole('button', { name: /^Who can write/ }).click()
  await maya.page.getByRole('button', { name: /^Choose people/ }).click()
  await maya.page.getByRole('button', { name: /^Sam/ }).click()
  await sam.page.locator('#list-add').waitFor({ timeout: LONG })
  log('Chose Sam: Sam can write again')

  // Sam changes Maya's line; both see the change and who made it.
  await sam.page.locator('.list-item .swipe', { hasText: 'Welder' }).click()
  await sam.page.getByRole('button', { name: /^Edit/ }).click()
  await sam.page.locator('#list-add').fill('Welder (MIG) #tools')
  await sam.page.getByRole('button', { name: 'Save', exact: true }).click()
  await maya.page.getByText('edited by Sam').waitFor({ timeout: LONG })
  await maya.page.getByText('Welder (MIG)').waitFor()
  log('Sam changed Maya’s line: “edited by Sam”')
  log('PASS')
} catch (e) {
  log('FAIL', e.message.split('\n')[0])
  for (const p of all)
    await p.page.screenshot({ path: `${OUT}notes-${p.name}-fail.png` }).catch(() => {})
  process.exitCode = 1
} finally {
  for (const p of all) {
    if (p.errors.length) log(`${p.name} page errors:`, p.errors.slice(0, 5))
    await p.browser.close()
  }
}
