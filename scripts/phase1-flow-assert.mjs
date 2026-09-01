import { chromium } from 'playwright'

const base = process.env.ARIADNE_BASE_URL ?? 'http://127.0.0.1:5173'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })

let failures = 0
async function check(label, test) {
  try {
    const ok = await test()
    console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`)
    if (!ok) failures += 1
  } catch (error) {
    failures += 1
    console.log(`FAIL ${label} — ${error.message}`)
  }
}

try {
  await page.request.post(`${base}/api/reset?archive=false`)
  await page.goto(base, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.ob-trip-form', { timeout: 20_000 })

  await check('trip history entry is visible', async () => await page.locator('.ob-history-entry').isVisible())
  await page.locator('.ob-history-entry').click()
  await check('trip history panel opens', async () => await page.locator('.ob-history-panel').isVisible())
  await page.locator('.ob-history-panel header > button').click()
  await check('language toggle is visible', async () => await page.locator('.language-toggle').isVisible())
  await page.locator('.language-toggle').click()
  await check('English UI activates', async () => (await page.locator('.ob-go').textContent())?.includes('Start planning'))
  await page.locator('.language-toggle').click()

  await page.locator('.ob-field-destination input').fill('Bali')
  await page.locator('.ob-field input[type="date"]').nth(0).fill('2026-09-10')
  await page.locator('.ob-field input[type="date"]').nth(1).fill('2026-09-13')
  const firstAgentRequest = page.waitForRequest((request) => request.url().endsWith('/api/message') && request.method() === 'POST')
  await page.locator('.ob-go').click()
  await check('Chinese UI binds the agent response language', async () => {
    const request = await firstAgentRequest
    const body = request.postDataJSON()
    return typeof body?.text === 'string' && body.text.includes('Response language: Simplified Chinese')
  })

  await page.waitForSelector('.planner-attraction-card', { timeout: 60_000 })
  await check('useful attraction list loads', async () => await page.locator('.planner-attraction-card').count() >= 15)
  await check('map markers load', async () => await page.locator('.map-pin').count() >= 15)

  const firstCard = page.locator('.planner-attraction-card').first()
  await firstCard.click()
  await check('card selection is visible', async () => await firstCard.evaluate((node) => node.classList.contains('is-selected')))
  await check('matching marker highlights', async () => await page.locator('.map-pin.is-selected').count() === 1)

  await firstCard.locator('.planner-status.is-must').click()
  await check('Must Go persists in card state', async () => await firstCard.locator('.planner-status.is-must').evaluate((node) => node.classList.contains('is-active')))

  const secondCard = page.locator('.planner-attraction-card').nth(1)
  await secondCard.locator('.planner-status.is-maybe').click()
  const beforeRemove = await page.locator('.map-pin').count()
  const thirdCard = page.locator('.planner-attraction-card').nth(2)
  await thirdCard.locator('.planner-status.is-pass').click()
  await page.waitForTimeout(250)
  await check('removed place disappears from map', async () => await page.locator('.map-pin').count() === beforeRemove - 1)

  const firstFilter = page.locator('.planner-chip').first()
  await firstFilter.click()
  await page.waitForTimeout(250)
  await check('filter updates list and map', async () => {
    const cards = await page.locator('.planner-attraction-card').count()
    const markers = await page.locator('.map-pin').count()
    return cards > 0 && markers > 0 && cards < 20 && markers <= cards
  })
  const clear = page.locator('.planner-filter-heading button')
  if (await clear.count()) await clear.click()

  await page.locator('.planner-generate-wrap button').click()
  await check('suggested itinerary is generated', async () => {
    await page.waitForSelector('.plan-day', { timeout: 5_000 })
    return await page.locator('.plan-day').count() >= 1
  })

  const generatedDayCount = await page.locator('.plan-day').count()
  await page.getByRole('tab', { name: /景点规划|Planner/ }).click()
  await check('selection survives returning to the planner', async () => {
    await page.waitForSelector('.planner-attraction-card', { timeout: 20_000 })
    return await page.locator('.planner-status.is-must.is-active').count() >= 1
  })
  await page.getByRole('tab', { name: /行程|Itinerary/ }).click()
  await check('generated itinerary survives selection review', async () => {
    return await page.locator('.plan-day').count() === generatedDayCount
  })
} finally {
  await page.request.post(`${base}/api/reset?archive=false`).catch(() => {})
  await browser.close()
}

if (failures > 0) process.exit(1)
console.log('\nPhase 1 browser flow passed.')
