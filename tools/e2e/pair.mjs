// Cross-engine acceptance: two different browser engines pair over the public relays, then chat.
// Usage: node pair.mjs <engineA> <engineB>
import { chromium, firefox, webkit } from 'playwright'
import { mkdirSync } from 'node:fs'

const ENGINES = { chromium, firefox, webkit }
const BASE = process.env.URL || 'http://localhost:4179/'
const [ea, eb] = process.argv.slice(2)
const OUT = new URL('./out/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const tag = `${ea}-${eb}`
const log = (...a) => console.log(`[${tag}]`, ...a)

async function person(engine, name) {
  const browser = await ENGINES[engine].launch(
    engine === 'chromium'
      ? { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] }
      : engine === 'firefox'
        ? {
            firefoxUserPrefs: {
              'media.peerconnection.ice.obfuscate_host_addresses': false,
              'media.peerconnection.ice.loopback': true,
            },
          }
        : {},
  )
  const ctx = await browser.newContext({ viewport: { width: 400, height: 820 } })
  await ctx.addInitScript(() => {
    // Capture "Copy link" without a real clipboard.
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
  page.on(
    'console',
    (m) => m.type() === 'error' && errors.push(m.text() + ' ' + (m.location()?.url ?? '')),
  )
  await page.goto(BASE)
  await page.locator('#name').fill(name)
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Not now' }).click({ timeout: 20000 })
  await page.getByRole('button', { name: 'Add a friend' }).first().waitFor({ timeout: 20000 })
  return { browser, page, errors, name, engine }
}

const shot = (p, n) =>
  p.page.screenshot({ path: `${OUT}${tag}-${p.name}-${n}.png` }).catch(() => {})

let A, B
const t0 = Date.now()
try {
  A = await person(ea, `A-${ea}`)
  B = await person(eb, `B-${eb}`)
  log('both onboarded', Date.now() - t0, 'ms')

  await A.page.getByRole('button', { name: 'Add a friend' }).first().click()
  await A.page.getByRole('button', { name: /Copy link/ }).click()
  const link = await A.page.evaluate(() => window.__clip)
  if (!link?.includes('#pair=')) throw new Error('no pairing link')
  const local = link.replace(/^https?:\/\/[^/]+\//, BASE)
  await B.page.goto('about:blank')
  await B.page.goto(local)
  const match = (p) => p.page.getByRole('button', { name: /They match/ })
  await match(B).waitFor({ timeout: 60000 })
  await match(A).waitFor({ timeout: 60000 })
  log('confirm screens up', Date.now() - t0, 'ms')
  await match(A).click()
  await match(B).click()

  const openFriend = async (p, other) => {
    await p.page
      .getByRole('button', { name: new RegExp(`^${other.name}`) })
      .first()
      .click({ timeout: 30000 })
    await p.page.locator('#composer').waitFor()
  }
  await openFriend(A, B)
  await openFriend(B, A)
  log('paired', Date.now() - t0, 'ms')

  const say = async (p, text) => {
    await p.page.locator('#composer').fill(text)
    await p.page.getByRole('button', { name: 'Send' }).click()
  }
  await say(A, `hello from ${ea}`)
  await B.page.getByText(`hello from ${ea}`).waitFor({ timeout: 60000 })
  await A.page.getByText('Delivered').waitFor({ timeout: 60000 })
  log('A→B delivered', Date.now() - t0, 'ms')
  await say(B, `hi back from ${eb}`)
  await A.page.getByText(`hi back from ${eb}`).waitFor({ timeout: 60000 })
  await B.page.getByText('Delivered').waitFor({ timeout: 60000 })
  log('B→A delivered', Date.now() - t0, 'ms')

  const sealed = await Promise.all(
    [A, B].map((p) => p.page.evaluate(() => globalThis.campfireDebug?.friends?.() ?? 'no debug')),
  )
  log('sealed', JSON.stringify(sealed))
  await shot(A, 'end')
  await shot(B, 'end')
  log('PASS')
} catch (e) {
  log('FAIL', e.message.split('\n')[0])
  if (A) await shot(A, 'fail')
  if (B) await shot(B, 'fail')
  process.exitCode = 1
} finally {
  for (const p of [A, B].filter(Boolean)) {
    const bad = p.errors.filter((e) => !/favicon|ERR_|WebSocket|net::|relay/i.test(e))
    if (bad.length) log(`${p.name} errors:`, bad.slice(0, 5))
    await p.browser.close()
  }
}
