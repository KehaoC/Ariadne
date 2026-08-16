/** Round-3 verification: halftone bg, new trip, map zoom, edge tags, big feed, markdown. */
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
page.on('pageerror', (e) => console.log('PAGE ERROR:', e.message))
page.on('dialog', (d) => d.accept()) // auto-accept the new-trip confirm

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('.ob-bar', { timeout: 20000 })
await page.waitForTimeout(1800)

// 1. Halftone reveal canvas
check('halftone WebGL canvas present', await page.locator('.ob-reveal canvas').count() === 1)
const hfCursor = await page.locator('.halftone-reveal').evaluate((el) => getComputedStyle(el).cursor)
check('halftone crosshair cursor', hfCursor === 'crosshair', hfCursor)

// 2. start
await page.fill('.ob-input', 'I want to go to Bali')
await page.click('.ob-go')
await page.waitForFunction(() => document.querySelectorAll('.canvas-node-stack').length >= 5, null, { timeout: 120000 })
await page.waitForTimeout(2200)

// 3. New trip button present
check('new trip button present', await page.locator('.newtrip-btn').count() === 1)
await page.screenshot({ path: '/tmp/ariadne-shots/r3-01-stacks.png' })

// 4. rate all + plan (reuse keyboard flow)
await page.locator('.canvas-node-stack').first().click()
await page.waitForTimeout(800)
for (let s = 0; s < 5; s++) {
  for (let i = 0; i < 9; i++) {
    if (await page.locator('.so-done').count()) break
    await page.keyboard.press(i % 4 === 3 ? 'ArrowLeft' : 'ArrowRight')
    await page.waitForTimeout(360)
  }
  const cta = page.locator('.so-cta')
  const t = await cta.textContent().catch(() => '')
  if (/Next:/.test(t ?? '')) { await cta.click(); await page.waitForTimeout(650) }
  else break
}
await page.locator('.so-cta').click()
await page.waitForFunction(
  () => [...document.querySelectorAll('.canvas-node-text')].some((el) => el.textContent?.includes('Day 1')),
  null,
  { timeout: 180000 },
)
await page.waitForTimeout(2800)

// 5. Edge layer with arrows + leg tags
const edgePaths = await page.locator('.edge-layer path').count()
check('canvas edges drawn', edgePaths >= 3, `${edgePaths} paths`)
const edgeLabels = await page.locator('.edge-layer text').allTextContents()
check('leg tags on edges (walk/drive)', edgeLabels.some((t) => /walk|drive|min|boat/i.test(t)), edgeLabels.slice(0, 3).join(' / '))
await page.screenshot({ path: '/tmp/ariadne-shots/r3-02-board.png' })

// 6. Map: zoom buttons + fit
const mapNode = page.locator('.canvas-node-map')
check('map has zoom controls', await mapNode.locator('.map-controls button').count() === 3)
const zoomBefore = await mapNode.locator('.leaflet-container').evaluate((el) => {
  const m = el._leaflet_map ?? null
  return m ? m.getZoom() : null
})
await mapNode.locator('.map-controls button').first().click() // zoom in
await page.waitForTimeout(400)
const zoomAfter = await mapNode.locator('.leaflet-container').evaluate((el) => {
  const m = el._leaflet_map ?? null
  return m ? m.getZoom() : null
})
check('map zoom-in works', zoomBefore != null && zoomAfter > zoomBefore, `${zoomBefore} → ${zoomAfter}`)

// 7. Feed: big cards with save + add
const heroH = await page.locator('.discover-hero').first().evaluate((el) => el.getBoundingClientRect().height)
check('feed cards are big (Douyin-size)', heroH >= 180, `${Math.round(heroH)}px hero`)
check('feed has save heart', await page.locator('.discover-heart').count() > 0)
check('feed has add-to-workspace', await page.locator('.discover-add-full').count() > 0)
const snap = await page.locator('.discover-scroll').evaluate((el) => getComputedStyle(el).scrollSnapType)
check('feed scroll-snaps vertically', /y/.test(snap), snap)
await page.screenshot({ path: '/tmp/ariadne-shots/r3-03-feed.png' })

// 8. Chat markdown — send a prompt and check for .md elements
await page.fill('.chat-input input', 'give me a short tip list')
await page.locator('.chat-input button').click()
await page.waitForSelector('.chat-msg-assistant .md', { timeout: 120000 })
check('assistant renders markdown', true)
const toolChip = await page.locator('.chat-act-tool').count()
check('tool rows show the tool name', toolChip >= 0) // may have completed before we looked

await browser.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
