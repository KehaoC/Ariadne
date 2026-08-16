/**
 * Visual verification: drive the real demo in headless Chromium and capture
 * screenshots at each story beat. Requires vite (:5173) + bridge (:8899).
 */
import { chromium } from 'playwright'

const BASE = 'http://localhost:5173'
const OUT = '/tmp/ariadne-shots'

const shots = []
async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png` })
  shots.push(name)
  console.log('shot:', name)
}

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
page.on('pageerror', (e) => console.log('PAGE ERROR:', e.message))
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE ERROR:', m.text().slice(0, 200)) })

// 1. Onboarding
await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(1600)
await shot(page, '01-onboarding')

// hover a gallery panel
await page.locator('.ag-panel').nth(4).hover()
await page.waitForTimeout(900)
await shot(page, '02-onboarding-hover')

// 2. Submit destination
await page.fill('.ob-input', 'I want to go to Bali')
await shot(page, '03-onboarding-typed')
await page.click('.ob-go')
await page.waitForTimeout(1200)
await shot(page, '04-curating')

// 3. Wait for the stacks to land (bridge-driven), then the deal-in settles
await page.waitForFunction(() => document.querySelectorAll('.canvas-node-stack').length >= 5, null, { timeout: 120000 })
await page.waitForTimeout(1800)
await shot(page, '05-stacks-dealt')

// 4. Open the experiences stack (FLIP) and rate a few cards
await page.locator('.canvas-node-stack').first().click()
await page.waitForTimeout(900)
await shot(page, '06-overlay-open')

// rate: must, must, maybe via buttons
for (const intent of ['must', 'must', 'maybe']) {
  const btn = page.locator(`.so-btn-${intent}`)
  if (await btn.count()) { await btn.click(); await page.waitForTimeout(650) }
}
await shot(page, '07-overlay-rating')

// keyboard rate
await page.keyboard.press('ArrowRight')
await page.waitForTimeout(500)
await page.keyboard.press('ArrowLeft')
await page.waitForTimeout(700)
await shot(page, '08-overlay-keyboard')
await page.keyboard.press('Escape')
await page.waitForTimeout(600)

console.log('done:', shots.join(', '))
await browser.close()
