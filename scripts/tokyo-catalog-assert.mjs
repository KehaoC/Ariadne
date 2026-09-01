import { chromium } from 'playwright'

const base = process.env.ARIADNE_BASE_URL ?? 'http://127.0.0.1:5173'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })

try {
  await page.request.post(`${base}/api/reset?archive=false`)
  await page.goto(base, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.setItem('ariadne-language', 'zh'))
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.ob-field-destination input').fill('Tokyo')
  await page.locator('.ob-field input[type="date"]').nth(0).fill('2026-10-10')
  await page.locator('.ob-field input[type="date"]').nth(1).fill('2026-10-14')
  await page.locator('.ob-go').click()
  await page.waitForSelector('.planner-attraction-card', { timeout: 60_000 })

  const initial = await page.locator('.planner-attraction-card').count()
  const initialDescriptions = await page.locator('.planner-attraction-body > p').count()
  const initialImages = await page.locator('.planner-attraction-image').count()
  if (initial < 20 || initialDescriptions !== initial || initialImages < 10) {
    throw new Error(`Tokyo initial coverage is too low: ${initial} cards, ${initialDescriptions} descriptions, ${initialImages} images`)
  }

  await page.locator('.attraction-planner-panel').evaluate((element) => {
    element.scrollTop = element.scrollHeight
    element.dispatchEvent(new Event('scroll'))
  })
  await page.waitForFunction((before) => document.querySelectorAll('.planner-attraction-card').length > before, initial, { timeout: 60_000 })
  const after = await page.locator('.planner-attraction-card').count()
  if (after <= 30) throw new Error(`Infinite loading did not exceed 30 places: ${after}`)

  console.log(`PASS Tokyo catalog: ${initial} initial cards, ${initialImages} initial images, ${after} cards after scrolling.`)
} finally {
  await page.request.post(`${base}/api/reset?archive=false`).catch(() => {})
  await browser.close()
}
