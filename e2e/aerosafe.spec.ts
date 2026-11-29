import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const forecastTimes = Array.from({ length: 48 }, (_, index) =>
  new Date(Date.now() + index * 60 * 60 * 1000).toISOString(),
)
const forecastPm25 = Array.from({ length: 48 }, (_, index) => 92 + index)
const forecastAqi = forecastPm25.map((value) => Math.round(value * 1.8))

const dailyPlan = {
  riskLevel: 'moderate',
  headline: 'A practical lower-exposure day',
  planGeneratedAt: new Date().toISOString(),
  dataSource: ['live', 'forecast', 'user-profile', 'general-guidance'],
  dailySchedule: [
    {
      time: '08:00',
      activity: 'Commute',
      recommendedAction: 'Consider public transport where available.',
      reason: 'It may reduce individual travel emissions.',
      estimatedImpact: 'Approximate benefit; route conditions vary.',
      confidence: 'medium',
      category: 'commute',
    },
  ],
  indoorActions: [],
  sustainableAlternatives: [],
  healthWarnings: [],
  dataLimitations: ['Forecasts can differ from conditions on your route.'],
  confidenceScore: 65,
  isFallback: false,
}

async function mockOpenMeteo(page: Page): Promise<void> {
  await page.route('https://geocoding-api.open-meteo.com/**', (route) =>
    route.fulfill({
      json: {
        results: [
          {
            name: 'Delhi',
            latitude: 28.6139,
            longitude: 77.209,
            country: 'India',
            timezone: 'Asia/Kolkata',
          },
        ],
      },
    }),
  )
  await page.route('https://air-quality-api.open-meteo.com/**', (route) =>
    route.fulfill({
      json: {
        latitude: 28.6139,
        longitude: 77.209,
        timezone: 'Asia/Kolkata',
        current: {
          pm2_5: 92,
          pm10: 120,
          nitrogen_dioxide: 34,
          ozone: 28,
          carbon_monoxide: 420,
          sulphur_dioxide: 8,
          european_aqi: 110,
          us_aqi: 180,
        },
        current_units: { pm2_5: 'µg/m³' },
        hourly: {
          time: forecastTimes,
          pm2_5: forecastPm25,
          pm10: forecastPm25.map((value) => value * 1.3),
          nitrogen_dioxide: forecastPm25.map(() => 34),
          ozone: forecastPm25.map(() => 28),
          carbon_monoxide: forecastPm25.map(() => 420),
          sulphur_dioxide: forecastPm25.map(() => 8),
          european_aqi: forecastAqi,
          us_aqi: forecastAqi,
        },
      },
    }),
  )
  await page.route('https://api.open-meteo.com/**', (route) =>
    route.fulfill({
      json: {
        current: {
          temperature_2m: 12,
          relative_humidity_2m: 60,
          wind_speed_10m: 5,
          weather_code: 2,
        },
        hourly: {
          time: forecastTimes,
          temperature_2m: forecastTimes.map(() => 12),
          relative_humidity_2m: forecastTimes.map(() => 60),
          wind_speed_10m: forecastTimes.map(() => 5),
          weather_code: forecastTimes.map(() => 2),
        },
      },
    }),
  )
}

async function chooseDelhi(page: Page): Promise<void> {
  await page.getByLabel('Search for a city or locality').fill('Delhi')
  await page.getByRole('button', { name: 'Delhi' }).click()
  await expect(
    page.getByRole('heading', { name: 'Delhi, India' }),
  ).toBeVisible()
}

async function createProfile(page: Page): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Family Profile' })
    .click()
  await expect(page.locator('main#main-content')).toBeFocused()
  await page.getByLabel('Name or label').fill('Household')
  await page.getByRole('button', { name: '5. Review' }).click()
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(
    page.getByRole('heading', { name: 'Profile summary' }),
  ).toBeVisible()
}

async function openDailyPlan(page: Page): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Daily plan' })
    .click()
  await page
    .getByRole('button', { name: 'Continue and send plan context' })
    .click()
}

test.beforeEach(async ({ page }) => {
  await mockOpenMeteo(page)
})

test('main flow searches a city, saves a profile, and shows an impact summary', async ({
  page,
}) => {
  await page.goto('/')
  await expect(
    page
      .locator('section#daily-plan')
      .getByText('Available now', { exact: true }),
  ).toBeVisible()
  await chooseDelhi(page)
  await createProfile(page)
  await page.route('**/api/daily-plan', (route) =>
    route.fulfill({ json: dailyPlan }),
  )
  await openDailyPlan(page)

  await expect(
    page.getByRole('heading', { name: dailyPlan.headline }),
  ).toBeVisible()
  await expect(page.getByText('Impact explainer')).toBeVisible()
})

test('daily plan displays the rule-based fallback when the AI route fails', async ({
  page,
}) => {
  await page.goto('/')
  await chooseDelhi(page)
  await createProfile(page)
  await page.route('**/api/daily-plan', (route) =>
    route.fulfill({ status: 500, json: { error: 'Plan unavailable.' } }),
  )
  await openDailyPlan(page)

  await expect(
    page.getByText(
      'The plan could not be generated. Showing a rule-based fallback plan.',
    ),
  ).toBeVisible()
  await expect(
    page.getByText('Rule-based fallback plan', { exact: true }),
  ).toBeVisible()
})

test('suggested chat questions return a grounded reply', async ({ page }) => {
  await page.goto('/')
  const methodResponse = await page.request.get('/api/chat')
  expect(methodResponse.status()).toBe(405)
  expect(methodResponse.headers()['x-content-type-options']).toBe('nosniff')
  expect(methodResponse.headers()['x-frame-options']).toBe('DENY')
  expect(methodResponse.headers()['content-security-policy']).toContain(
    "frame-ancestors 'none'",
  )
  expect(methodResponse.headers()['content-security-policy']).toContain(
    "style-src 'self'",
  )
  expect(methodResponse.headers()['content-security-policy']).not.toContain(
    'unsafe-inline',
  )
  const crossOriginResponse = await page.request.post('/api/chat', {
    headers: { Origin: 'https://attacker.example' },
    data: {},
  })
  expect(crossOriginResponse.status()).toBe(403)

  await page.route('**/api/chat', (route) =>
    route.fulfill({
      json: {
        reply: 'Current PM2.5 is 92 µg/m³ in the supplied context.',
        source: 'fallback',
      },
    }),
  )
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Ask AeroSafe' })
    .click()
  await page.getByRole('button', { name: 'Best time for a walk?' }).click()

  await expect(
    page.getByText('Current PM2.5 is 92 µg/m³ in the supplied context.'),
  ).toBeVisible()
})

test('language and contrast settings apply and the overview has no axe violations', async ({
  page,
}) => {
  await page.goto('/')
  const skipLink = page.getByRole('link', { name: 'Skip to main content' })
  await skipLink.focus()
  await skipLink.press('Enter')
  await expect(page.locator('main#main-content')).toBeFocused()

  await page
    .locator('summary[aria-label="Open accessibility settings"]')
    .click()
  await page.getByLabel('High contrast').check()
  await page.getByLabel('Language', { exact: true }).selectOption('Hindi')

  await expect(page.locator('html')).toHaveAttribute('lang', 'hi')
  await expect(page.locator('html')).toHaveAttribute(
    'data-high-contrast',
    'true',
  )

  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations).toEqual([])
})
