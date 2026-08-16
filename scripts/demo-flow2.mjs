/** Round-2 flow verification: feed rail, pile stacks, next-stack flow, board. */
import { chromium } from 'playwright'

const BASE = 'http://localhost:5173'
let pass = 0
let fail = 0
const check = (name, ok, extra = '') => {
  console.log(`${ok ? '✅' : '❌'} ${name}${extra ? ` — ${extra}` : ''}`)
  ok ? pass++ : fail++
}
const shot = (page, name) => page.screenshot({ path: `/tmp/ariadne-shots/${name}.png` }).then(() => console.log('shot:', name))

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
page.on('pageerror', (e) => console.log('PAGE ERROR:', e.message))

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.ob-bar', { timeout: 20000 })
await page.waitForTimeout(1500)

// --- onboard ---------------------------------------------------------------
await page.fill('.ob-input', 'I want to go to Bali')
await page.click('.ob-go')

// chat tool activities stream while the agent works
const sawActivity = await page
  .waitForSelector('.chat-act', { timeout: 30000 })
  .then(() => true)
  .catch(() => false)
check('tool activities stream in chat', sawActivity)

await page.waitForFunction(() => document.querySelectorAll('.canvas-node-stack').length >= 5, null, { timeout: 120000 })
await page.waitForTimeout(2400)

// feed rail intentionally hidden during explore
check('feed hidden in explore', await page.locator('.float-feed').count() === 0)

// pile stacks: 3 layers each
const layers = await page.locator('.canvas-node-stack').first().locator('img').count()
check('stack shows a photo pile (3 layers)', layers >= 3, `${layers} imgs`)
const w = await page.locator('.canvas-node-stack').first().evaluate((el) => el.getBoundingClientRect().width)
check('stack is big', w > 240, `${Math.round(w)}px (screen)`)
await shot(page, 'r2-01-stacks')

// --- rating flow: finish stack 1, "Next" leads to stack 2 -------------------
await page.locator('.canvas-node-stack').first().click()
await page.waitForTimeout(900)
for (let i = 0; i < 8; i++) {
  if (await page.locator('.so-done').count()) break
  await page.keyboard.press(i % 3 === 2 ? 'ArrowDown' : 'ArrowRight')
  await page.waitForTimeout(420)
}
check('done panel after rating stack 1', await page.locator('.so-done').count() === 1)
const nextBtn = page.locator('.so-cta')
const nextText = await nextBtn.textContent()
check('done CTA goes to NEXT stack', /Next:/.test(nextText ?? ''), nextText?.trim())
await shot(page, 'r2-02-next-stack')
await nextBtn.click()
await page.waitForTimeout(900)
const title2 = await page.locator('.so-title').textContent()
check('second stack opened', !/Experiences/.test(title2 ?? ''), title2?.trim())

// rate stack 2-5 quickly via keyboard until no more stacks have unrated cards
for (let s = 0; s < 5; s++) {
  for (let i = 0; i < 9; i++) {
    if (await page.locator('.so-done').count()) break
    await page.keyboard.press(i % 4 === 3 ? 'ArrowLeft' : 'ArrowRight')
    await page.waitForTimeout(380)
  }
  const cta = page.locator('.so-cta')
  const t = await cta.textContent().catch(() => '')
  if (/Next:/.test(t ?? '')) { await cta.click(); await page.waitForTimeout(700) }
  else break
}
const finalCta = await page.locator('.so-cta').textContent().catch(() => '')
check('last stack offers Start planning', /Start planning/.test(finalCta ?? ''), finalCta?.trim())
await shot(page, 'r2-03-all-rated')

// --- plan: board columns ----------------------------------------------------
await page.locator('.so-cta').click() // Start planning → sends message
await page.waitForTimeout(1000)
await page.waitForFunction(
  () => document.querySelectorAll('[id], .canvas-node-text').length > 0 && document.querySelectorAll('.canvas-node-text').length >= 4,
  null,
  { timeout: 180000 },
).catch(() => {})
// wait for day headers specifically
await page.waitForFunction(
  () => [...document.querySelectorAll('.canvas-node-text')].some((el) => el.textContent?.includes('Day 1')),
  null,
  { timeout: 180000 },
)
await page.waitForTimeout(2600)
const headers = await page.locator('.canvas-node-text').allTextContents()
check('day headers on canvas', headers.filter((h) => /Day \d/.test(h)).length >= 4, headers.join(' | '))
const timeRails = await page.locator('.place-time').count()
check('place cards carry time chips', timeRails >= 5, `${timeRails} timed stops`)
check('phase switched to plan', (await page.locator('.phase-btn.is-active').textContent())?.includes('Plan'))
await shot(page, 'r2-04-plan-board')

// feed joins in plan phase with catalog-only discoveries
const feedCards = await page.locator('.discover-card').count()
check('feed has cards in plan phase', feedCards > 3, `${feedCards} cards`)
const reasons = await page.locator('.discover-reason').allTextContents()
check('feed shows recommendation reasons', reasons.length > 0, reasons.slice(0, 3).join(' / '))
// feed "＋" pins a leftover card into a day column
const before = await page.locator('.canvas-node-place').count()
const addBtn = page.locator('.discover-add').first()
if (await addBtn.count()) {
  await addBtn.click()
  await page.waitForTimeout(900)
  const after = await page.locator('.canvas-node-place').count()
  check('feed ＋ pins card onto the board', after > before, `${before} → ${after}`)
} else {
  check('feed ＋ pins card onto the board', false, 'no add button')
}
await shot(page, 'r2-05-feed-add')

await browser.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
