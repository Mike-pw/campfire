// A tour of the screens at a narrow phone width (360px): flags anything wider than the screen
// and saves a screenshot of each to out/tour-*.png. Two people, one group.
// Usage: node tour.mjs   (with `npx vite preview --port 4179` running in the repo root)
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const BASE = process.env.URL || 'http://localhost:4179/'
const OUT = new URL('./out/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const LONG = 90000
const t0 = Date.now()
const log = (...a) => console.log(`[tour ${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a)

async function person(name) {
  const browser = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] })
  const ctx = await browser.newContext({
    viewport: { width: 360, height: 740 },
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

// Anything wider than the screen: the page itself, or an element poking past the right edge.
const overflow = (p) =>
  p.page.evaluate(() => {
    const w = innerWidth
    const out = []
    if (document.documentElement.scrollWidth > w)
      out.push(`page ${document.documentElement.scrollWidth}px`)
    for (const e of document.querySelectorAll('body *')) {
      const r = e.getBoundingClientRect()
      if (r.width && r.right > w + 1 && getComputedStyle(e).position !== 'fixed') {
        const cs = getComputedStyle(e.parentElement)
        if (cs.overflowX === 'auto' || cs.overflowX === 'scroll' || cs.overflowX === 'hidden')
          continue
        out.push(
          `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} "${(e.innerText || '').slice(0, 30).replace(/\s+/g, ' ')}" →${Math.round(r.right)}`,
        )
      }
    }
    return out.slice(0, 6)
  })
const problems = []
const shot = async (p, name) => {
  await p.page.waitForTimeout(250)
  const o = await overflow(p)
  if (o.length) problems.push([name, o])
  await p.page.screenshot({ path: `${OUT}tour-${name}.png` })
  log(name, o.length ? `OVERFLOW ${JSON.stringify(o)}` : 'ok')
}
const back = (p) => p.page.getByRole('button', { name: 'Back' }).first().click()
const sheetPick = async (p, fabName, item) => {
  await p.page.getByRole('button', { name: fabName }).click()
  await p.page
    .getByRole('button', { name: new RegExp(`^${item}`) })
    .last()
    .click()
}
const all = []
try {
  const maya = await person('Maya')
  const sam = await person('Sam')
  all.push(maya, sam)
  await shot(maya, 'home-empty')
  await pair(maya, sam)
  await home(maya)
  await action(maya, 'Start a group')
  await shot(maya, 'group-form')
  await maya.page.locator('#group-name').fill('Thursday football club')
  await maya.page.locator('label', { hasText: 'Sam' }).click()
  await maya.page.getByRole('button', { name: 'Start group' }).click()
  await home(sam)
  await sam.page.getByRole('button', { name: 'Join' }).click({ timeout: LONG })
  await home(maya)
  for (const t of ['Chats', 'Events', 'Notes', 'Polls']) {
    const tab = maya.page.getByRole('tab', { name: new RegExp(`^${t}`) })
    if (await tab.count()) {
      await tab.first().click()
      await shot(maya, `home-${t}`)
    }
  }
  await maya.page
    .getByRole('tab', { name: /^Chats/ })
    .first()
    .click()
    .catch(() => {})
  await row(maya, 'Thursday football').click()
  await shot(maya, 'group-posts')
  const G = 'New post, event or note'
  await sheetPick(maya, G, 'New post')
  await shot(maya, 'post-form')
  await back(maya)
  for (const [tab, fabName, item, name] of [
    ['Events', 'New event', "Let's meet", 'plan-form'],
    ['Events', 'New event', 'Find a day', 'find-form'],
    ['Events', 'New event', 'Time capsule', 'capsule-form'],
    ['Notes', 'New note', 'Note', 'note-form'],
    ['Notes', 'New note', 'List', 'list-form'],
    ['More', 'New poll, draw, chip-in or surprise', 'Poll', 'poll-form'],
    ['More', 'New poll, draw, chip-in or surprise', 'Chip in', 'chip-form'],
    ['More', 'New poll, draw, chip-in or surprise', 'Draw', 'draw-form'],
    ['More', 'New poll, draw, chip-in or surprise', 'Surprise', 'surprise-form'],
  ]) {
    await maya.page.getByRole('tab', { name: new RegExp(`^${tab}`) }).click()
    await sheetPick(maya, fabName, item)
    await shot(maya, name)
    await back(maya)
  }
  // A real list with long lines, sub-items and tags.
  await maya.page.getByRole('tab', { name: /^Notes/ }).click()
  await sheetPick(maya, 'New note', 'List')
  await maya.page.locator('#list-title').fill('Things to bring to the season opener barbecue')
  await maya.page.getByRole('button', { name: 'Create' }).click()
  for (const t of [
    'https://www.youtube.com/watch?v=abcdefghijklmnopqrstuvwxyz0123456789 #video',
    'Supercalifragilisticexpialidociousandthensomemorewithoutspaces',
    'Folding chairs #gear #borrowed',
  ]) {
    await maya.page.locator('#list-add').fill(t)
    await maya.page.locator('#list-add').press('Enter')
    await maya.page.waitForTimeout(300)
  }
  await shot(maya, 'list-screen')
  await maya.page.getByRole('button', { name: /Checkboxes/ }).click()
  await maya.page.getByRole('heading', { name: 'Note', exact: true }).waitFor()
  await shot(maya, 'list-unchecked')
  await back(maya)
  await shot(maya, 'group-lists')
  log(problems.length ? `DONE with ${problems.length} overflow screens` : 'PASS, no overflow')
  if (problems.length) process.exitCode = 1
} catch (e) {
  log('FAIL', e.message.split('\n')[0])
  for (const p of all)
    await p.page.screenshot({ path: `${OUT}tour-${p.name}-fail.png` }).catch(() => {})
  process.exitCode = 1
} finally {
  for (const p of all) {
    if (p.errors.length) log(`${p.name} page errors:`, p.errors.slice(0, 5))
    await p.browser.close()
  }
}
