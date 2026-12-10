// Three browsers: Ana (chromium) pairs with Ben (webkit) and Cal (chromium), introduces Ben and Cal,
// then starts a group with both. Checks: intro waits until sealed, then delivers; group posts reach all.
import { chromium, firefox, webkit } from 'playwright'
import { mkdirSync } from 'node:fs'

const ENGINES = { chromium, firefox, webkit }
const BASE = process.env.URL || 'http://localhost:4179/'
const OUT = new URL('./out/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const [ea = 'chromium', eb = 'webkit', ec = 'chromium'] = process.argv.slice(2)
const tag = `trio-${ea}-${eb}-${ec}`
const t0 = Date.now()
const log = (...a) => console.log(`[${tag} ${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a)
const LONG = 90000

async function person(engine, name) {
  const browser = await ENGINES[engine].launch(
    engine === 'chromium' ? { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] } : {},
  )
  const ctx = await browser.newContext({ viewport: { width: 400, height: 820 } })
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
  await page.getByRole('button', { name: 'Add a friend' }).first().waitFor({ timeout: 20000 })
  return { browser, page, errors, name }
}

const home = async (p) => {
  for (let i = 0; i < 4; i++) {
    if (
      await p.page
        .getByRole('button', { name: 'Settings' })
        .isVisible()
        .catch(() => false)
    )
      break
    const back = p.page.getByRole('button', { name: 'Back' })
    if (!(await back.isVisible().catch(() => false))) break
    await back.click()
  }
}
// A home action: the empty-state button, or the + sheet's option once there are chats.
async function action(p, label) {
  await p.page.getByRole('button', { name: label }).first().click()
  const opt = p.page.getByRole('button', { name: new RegExp(`^${label}`) }).last()
  if (await opt.isVisible().catch(() => false)) {
    if ((await p.page.locator('.sheet, [role=dialog]').count()) > 0) await opt.click()
  }
}
const openChat = async (p, name) => {
  await p.page.waitForTimeout(500)
  if (
    !(await p.page
      .locator('#composer')
      .isVisible()
      .catch(() => false))
  )
    await row(p, name).click({ timeout: 30000 })
  await p.page.locator('#composer').waitFor()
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
  log(`${A.name} + ${B.name} paired`)
}

const say = async (p, text) => {
  await p.page.locator('#composer').fill(text)
  await p.page.getByRole('button', { name: 'Send' }).click()
}
const friends = (p) => p.page.evaluate(() => globalThis.campfireDebug?.friends?.())
const shot = (p, n) =>
  p.page.screenshot({ path: `${OUT}${tag}-${p.name}-${n}.png` }).catch(() => {})

let all = []
try {
  const ana = await person(ea, 'Ana')
  const ben = await person(eb, 'Ben')
  const cal = await person(ec, 'Cal')
  all = [ana, ben, cal]
  await pair(ana, ben)
  await pair(ana, cal)

  // Ana introduces Ben to Cal.
  await home(ana)
  await row(ana, 'Ben').click()
  await ana.page.getByRole('button', { name: /^About Ben/ }).click()
  await ana.page.getByRole('button', { name: /Introduce Ben to a friend/ }).click()
  await ana.page.getByRole('button', { name: /^Cal/ }).click()
  await ana.page.getByText('Introduced Ben and Cal.').waitFor({ timeout: 30000 })
  log('Ana introduced Ben and Cal')

  // Ben accepts and writes first; Cal hasn't accepted yet: it must wait.
  await home(ben)
  await ben.page.getByRole('button', { name: 'Meet' }).click({ timeout: LONG })
  await openChat(ben, 'Cal')
  await say(ben, 'hi Cal, Ben here')
  await ben.page.getByText(/Waiting here until you and Cal/).waitFor({ timeout: 30000 })
  log('Ben → Cal waits (unsealed):', JSON.stringify(await friends(ben)))

  // Cal accepts: both phones seal, the message goes out, the reply comes back.
  await home(cal)
  await cal.page.getByRole('button', { name: 'Meet' }).click({ timeout: LONG })
  await openChat(cal, 'Ben')
  await cal.page.getByText('hi Cal, Ben here').waitFor({ timeout: LONG })
  log('Cal got the waiting message')
  await say(cal, 'hey Ben')
  await ben.page.getByText('hey Ben').waitFor({ timeout: LONG })
  await cal.page.getByText('Delivered').waitFor({ timeout: LONG })
  const fb = await friends(ben)
  const fc = await friends(cal)
  log('sealed after intro:', JSON.stringify({ ben: fb, cal: fc }))
  if (![...fb, ...fc].every((f) => f.sealed)) throw new Error('intro friendship not sealed')

  // A group: Ana invites Ben and Cal (friends met in person).
  await home(ana)
  await action(ana, 'Start a group')
  await ana.page.locator('#group-name').fill('Band')
  await ana.page.locator('label', { hasText: 'Ben' }).click()
  await ana.page.locator('label', { hasText: 'Cal' }).click()
  await ana.page.getByRole('button', { name: 'Start group' }).click()
  for (const p of [ben, cal]) {
    await home(p)
    await p.page.getByRole('button', { name: 'Join' }).click({ timeout: LONG })
  }
  log('Ben and Cal joined Band')

  // Cal posts; Ana and Ben must see it. Then Ben posts; Ana and Cal must see it.
  const post = async (p, title) => {
    await home(p)
    await row(p, 'Band').click({ timeout: 30000 })
    await p.page.getByRole('button', { name: 'New post, event or note' }).click()
    await p.page.getByRole('button', { name: /^New post Ideas/ }).click()
    await p.page.locator('#topic-title').fill(title)
    await p.page.getByRole('button', { name: 'Post', exact: true }).click()
  }
  const sees = async (p, title) => {
    await home(p)
    await row(p, 'Band').click({ timeout: 30000 })
    await p.page.getByText(title).first().waitFor({ timeout: LONG })
  }
  await post(cal, 'Practice Thursday?')
  await sees(ana, 'Practice Thursday?')
  await sees(ben, 'Practice Thursday?')
  log("Cal's post reached Ana and Ben")
  await post(ben, 'Ben brings snacks')
  await sees(ana, 'Ben brings snacks')
  await sees(cal, 'Ben brings snacks')
  log("Ben's post reached Ana and Cal")
  const keys = await Promise.all(
    all.map((p) => p.page.evaluate(() => globalThis.campfireDebug.groupKeys())),
  )
  log('group keys:', JSON.stringify(keys))
  for (const p of all) await shot(p, 'end')
  log('PASS')
} catch (e) {
  log('FAIL', e.message.split('\n')[0])
  for (const p of all) await shot(p, 'fail')
  process.exitCode = 1
} finally {
  for (const p of all) {
    if (p.errors.length) log(`${p.name} page errors:`, p.errors.slice(0, 5))
    await p.browser.close()
  }
}
