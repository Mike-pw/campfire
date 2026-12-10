// README screenshots: three people pair, chat and start a group in real browsers over the public
// relays; phone-sized shots of the screens that tell the story go to docs/screenshots/.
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
} catch (e) {
  console.log('FAIL', e.message.split('\n')[0])
  for (const p of all)
    await p.page.screenshot({ path: `${OUT}../fail-${p.name}.png` }).catch(() => {})
  process.exitCode = 1
} finally {
  for (const p of all) await p.browser.close()
}
