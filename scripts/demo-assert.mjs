/** DOM-level visual assertions for the demo (the model can't see pixels). */
import { chromium } from 'playwright'

const BASE = 'http://localhost:5173'
let pass = 0
let fail = 0
const check = (name, ok, extra = '') => {
  console.log(`${ok ? '✅' : '❌'} ${name}${extra ? ` — ${extra}` : ''}`)
  ok ? pass++ : fail++
}

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.ob-bar', { timeout: 20000 })
await page.waitForTimeout(2500)

// --- Onboarding -----------------------------------------------------------
check('gallery panels rendered', (await page.locator('.ag-panel').count()) === 6)
const galleryImgs = await page.locator('.ag-panel img').evaluateAll((els) =>
  els.map((i) => ({ ok: i.complete && i.naturalWidth > 200, src: i.src })),
)
check('gallery images loaded (real photos)', galleryImgs.every((i) => i.ok))
const expandedFlex = await page.locator('.ag-panel').nth(2).evaluate((el) => getComputedStyle(el).flexGrow)
check('default panel expanded via gsap', parseFloat(expandedFlex) > 2, `flexGrow=${expandedFlex}`)
const titleFont = await page.locator('.ob-title').evaluate((el) => getComputedStyle(el).fontFamily)
check('Plus Jakarta Sans active', titleFont.includes('Plus Jakarta Sans'), titleFont.slice(0, 40))
const goBg = await page.locator('.ob-go').evaluate((el) => getComputedStyle(el).backgroundImage)
check('CTA is coral gradient', goBg.includes('linear-gradient') && /255, 56, 92|rgb\(255, 56/.test(goBg))

// hover accordion
await page.locator('.ag-panel').nth(0).hover()
await page.waitForTimeout(800)
const hoverFlex = await page.locator('.ag-panel').nth(0).evaluate((el) => getComputedStyle(el).flexGrow)
check('hover expands panel 0', parseFloat(hoverFlex) > 2, `flexGrow=${hoverFlex}`)

// --- Start trip -----------------------------------------------------------
await page.fill('.ob-input', 'I want to go to Bali')
await page.click('.ob-go')
await page.waitForTimeout(1400)
check('curating shimmer visible', await page.locator('.curating-card').count() === 5)

await page.waitForFunction(() => document.querySelectorAll('.canvas-node-stack').length >= 5, null, { timeout: 120000 })
await page.waitForTimeout(2200)
const covers = await page.locator('.stack-cover').evaluateAll((els) => els.map((i) => i.complete && i.naturalWidth > 200))
check('all stack covers are real photos', covers.length >= 5 && covers.every(Boolean), `${covers.length} covers`)
check('curating shimmer gone', (await page.locator('.curating-card').count()) === 0)
const labels = await page.locator('.stack-title').allTextContents()
check('stack labels English', labels.join('|').match(/Experiences|Sights|Food|Stays|More/) != null, labels.join(', '))

// --- FLIP open + rating ----------------------------------------------------
await page.locator('.canvas-node-stack').first().click()
await page.waitForTimeout(800)
check('overlay open', await page.locator('.so-panel').count() === 1)
const hasMedia = await page.locator('.so-card-current img, .so-card-current video').count()
check('current card has real media', hasMedia >= 1)
const vidCount = await page.locator('.so-card-current video').count()
if (vidCount) {
  const playing = await page.locator('.so-card-current video').evaluate((v) => !v.paused && v.currentTime > 0.2)
  check('card video autoplays', playing)
}
const dragCursor = await page.locator('.so-card-current').evaluate((el) => getComputedStyle(el).cursor)
check('card shows grab cursor', dragCursor === 'grab', dragCursor)

// drag the card right → must
const card = page.locator('.so-card-current')
const box = await card.boundingBox()
const cx = box.x + box.width / 2
const cy = box.y + box.height / 2
await page.mouse.move(cx, cy)
await page.mouse.down()
await page.mouse.move(cx + 180, cy + 10, { steps: 12 })
const stampOn = await page.locator('.so-stamp-must').evaluate((el) => getComputedStyle(el).opacity)
await page.mouse.up()
await page.waitForTimeout(800)
check('drag right arms MUST stamp', parseFloat(stampOn) > 0.5, `opacity=${stampOn}`)
const progress1 = await page.locator('.so-progress-text').textContent()
check('rating committed after fling', progress1.trim().startsWith('1/'), progress1)

// rate the rest of the stack via keyboard
for (let i = 0; i < 10; i++) {
  if (await page.locator('.so-done').count()) break
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(450)
}
check('stack done state', await page.locator('.so-done').count() === 1)
await shot_(page, '09-stack-done')
await page.keyboard.press('Escape')
await page.waitForTimeout(700)

// plan-phase quick reply
const chip = page.locator('.chat-chip').first()
check('quick replies present', await chip.count() >= 1)

await browser.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)

async function shot_(page, name) {
  await page.screenshot({ path: `/tmp/ariadne-shots/${name}.png` })
  console.log('shot:', name)
}
