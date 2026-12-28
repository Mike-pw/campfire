// A plain note reads like a page: one person pastes a few paragraphs into a note in Personal.
// Usage: node page.mjs   (with `npx vite preview --port 4179` running in the repo root)
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const BASE = process.env.URL || 'http://localhost:4179/'
const OUT = new URL('./out/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch()
const page = await (
  await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2 })
).newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
try {
  await page.goto(BASE)
  await page.locator('#name').fill('Maya')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Not now' }).click({ timeout: 20000 })
  await page
    .getByRole('button', { name: /^Personal/ })
    .first()
    .click()
  await page
    .getByRole('button', { name: /^Add|New|\+/ })
    .last()
    .click()
  await page.getByRole('button', { name: /^Note/ }).last().click()
  await page.locator('#list-title').fill('Trip ideas')
  await page.getByRole('button', { name: 'Create' }).click()
  const box = page.locator('#list-add')
  await box.fill(
    'Drive the coast road on Saturday, stop at the lighthouse and the bakery in the harbour town everyone keeps talking about, then camp at the bay if the weather holds and nobody is too tired to put the tents up.\nBring the big cooler #gear\n\nAsk Jo about the kayaks #gear',
  )
  await box.press('Enter') // a new line in the box, not a save
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByText('Ask Jo about the kayaks').waitFor()
  const n = await page.locator('ul.list-items li.list-item').count()
  await page.screenshot({ path: `${OUT}page-note.png` })
  console.log('lines:', n, errors.length ? errors : 'no errors')
  if (n !== 4) process.exitCode = 1
} catch (e) {
  console.log('FAIL', e.message.split('\n')[0])
  await page.screenshot({ path: `${OUT}page-fail.png` })
  process.exitCode = 1
} finally {
  await browser.close()
}
