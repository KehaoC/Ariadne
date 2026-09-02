import { chromium } from 'playwright'

const base = process.env.ARIADNE_BASE_URL ?? 'http://127.0.0.1:5173'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } })

const iso = (date) => date.toISOString().slice(0, 10)
const start = new Date()
start.setHours(0, 0, 0, 0)
start.setDate(start.getDate() + 2)
const end = new Date(start)
end.setDate(end.getDate() + 2)
const dates = [0, 1, 2].map((offset) => {
  const date = new Date(start)
  date.setDate(date.getDate() + offset)
  return iso(date)
})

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

  const forecastResponse = await page.request.get(`${base}/api/weather?destination=Tokyo&startDate=${dates[0]}&endDate=${dates[2]}`)
  const forecast = await forecastResponse.json()
  await check('near dates use a true daily forecast', async () => forecastResponse.ok() && forecast.mode === 'forecast' && forecast.days.length === 3)
  await check('forecast includes core weather fields and provenance', async () => forecast.days.every((day) => Number.isFinite(day.temperatureHigh) && Number.isFinite(day.temperatureLow) && day.dataType === 'forecast') && forecast.source?.sourceUrl)

  const climateResponse = await page.request.get(`${base}/api/weather?destination=Tokyo&startDate=2027-03-28&endDate=2027-03-30`)
  const climate = await climateResponse.json()
  await check('far dates are clearly historical climate, not forecast', async () => climateResponse.ok() && climate.mode === 'historical_climate' && climate.days.every((day) => day.dataType === 'historical_climate' && day.precipitationProbability === undefined))
  await check('Tokyo season timing matches verified cherry blossom window', async () => climate.seasonality.some((item) => item.id === 'tokyo-cherry-blossom' && item.timing === 'excellent' && item.source?.verified === true))

  const now = new Date().toISOString()
  const document = {
    version: 1,
    id: 'phase2-weather-check',
    meta: { title: 'Tokyo weather check', createdAt: now, updatedAt: now, destination: 'Tokyo', startDate: dates[0], endDate: dates[2], categoryFilters: [] },
    phase: 'plan',
    nodes: [],
    edges: [],
    camera: { x: 0, y: 0, zoom: 1 },
    selection: [],
    activeStack: null,
  }
  const plan = {
    title: 'Tokyo weather check', destination: 'Tokyo', startDate: dates[0], endDate: dates[2], summary: 'Phase 2 verification',
    days: dates.map((date, index) => ({ day: index + 1, date, title: `Day ${index + 1}`, notes: '', activities: [] })),
  }
  await page.request.post(`${base}/api/document`, { data: { document, from: 'agent' } })
  await page.request.post(`${base}/api/ui-state`, { data: { plan, updatedAt: now } })

  await page.addInitScript(() => localStorage.setItem('ariadne-language', 'zh'))
  await page.goto(base, { waitUntil: 'domcontentloaded' })
  await page.getByRole('tab', { name: /天气行李|Weather/ }).click()
  await page.waitForSelector('.weather-day-card', { timeout: 30_000 })
  await check('weather panel renders all daily cards', async () => await page.locator('.weather-day-card').count() === 3)
  await check('rule-based clothing advice is visible', async () => await page.locator('.weather-section').filter({ hasText: '穿衣建议' }).isVisible())
  await check('packing checklist is generated', async () => await page.locator('.packing-item').count() >= 8)

  const firstItem = page.locator('.packing-item').first()
  await firstItem.locator('input').check()
  await page.locator('.packing-add input').fill('相机电池')
  await page.locator('.packing-add button').click()
  await check('packing supports checking and custom items', async () => await firstItem.evaluate((node) => node.classList.contains('checked')) && await page.getByText('相机电池', { exact: true }).isVisible())

  const countBeforeDelete = await page.locator('.packing-item').count()
  await page.locator('.packing-item').nth(1).locator('button').click()
  await check('packing item can be deleted', async () => await page.locator('.packing-item').count() === countBeforeDelete - 1)
  await page.waitForTimeout(900)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByRole('tab', { name: /天气行李|Weather/ }).click()
  await page.waitForSelector('.packing-item', { timeout: 15_000 })
  await check('packing edits persist in the shared document', async () => {
    const customVisible = await page.getByText('相机电池', { exact: true }).isVisible().catch(() => false)
    const checkedCount = await page.locator('.packing-item.checked').count()
    const itemCount = await page.locator('.packing-item').count()
    if (!customVisible || checkedCount < 1 || itemCount !== countBeforeDelete - 1) {
      console.log(`  persistence details: custom=${customVisible} checked=${checkedCount} items=${itemCount} expected=${countBeforeDelete - 1}`)
    }
    return customVisible && checkedCount >= 1 && itemCount === countBeforeDelete - 1
  })

  await page.getByRole('tab', { name: /行程|Itinerary/ }).click()
  await page.waitForSelector('.plan-day', { timeout: 10_000 })
  await check('itinerary shows dated weather without auto-changing activities', async () => await page.locator('.plan-weather').count() === 3 && await page.locator('.plan-day .activity').count() === 0)
} finally {
  await page.request.post(`${base}/api/reset?archive=false`).catch(() => {})
  await browser.close()
}

if (failures > 0) process.exit(1)
console.log('\nPhase 2 weather flow passed.')
