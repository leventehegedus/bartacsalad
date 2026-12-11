import { expect, test } from '@playwright/test'

// Run with: E2E_BIG=1 pnpm test:e2e e2e/perf.spec.ts (needs the API seeded with the 500-person invented family)
test.skip(!process.env.E2E_BIG, 'performance check only with E2E_BIG=1')

test('500 people: loads, pans and selects smoothly', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await page.getByLabel('Felhasználónév').fill('admin@example.com')
  await page.getByLabel('Jelszó').fill('admin-secret-pw')
  const t0 = Date.now()
  await page.getByRole('button', { name: 'Belépés' }).click()
  await page.locator('.react-flow__node-person').first().waitFor()
  const loadMs = Date.now() - t0
  // select a person (highlight recomputes for all 500), then close the panel
  const s0 = Date.now()
  const cards = page.locator('.react-flow__node-person')
  await cards.nth(Math.floor((await cards.count()) / 2)).click()
  await page.getByRole('complementary').waitFor()
  const selectMs = Date.now() - s0
  await page.keyboard.press('Escape')
  // zoom in so panning re-renders visible nodes, then measure frame gaps while dragging the pane
  await page.mouse.move(640, 400)
  for (let i = 0; i < 2; i++) await page.mouse.wheel(0, -200)
  await page.waitForTimeout(300)
  const visibleBeforePan = await page.locator('.react-flow__node-person').count()
  await page.evaluate(() => {
    const w = window as unknown as { gaps: number[] }
    w.gaps = []
    let last = performance.now()
    const tick = (t: number) => {
      w.gaps.push(t - last)
      last = t
      if (w.gaps.length < 120) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await page.mouse.down()
  for (let i = 0; i < 60; i++) await page.mouse.move(640 - i * 4, 400 - i * 2)
  await page.mouse.up()
  const gaps = await page.evaluate(() => (window as unknown as { gaps: number[] }).gaps.slice(5))
  const p95 = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length * 0.95)]!
  console.log(
    JSON.stringify({
      visibleBeforePan,
      visibleAfterPan: await page.locator('.react-flow__node-person').count(),
      loadMs,
      p95FrameMs: Math.round(p95),
      selectMs,
    }),
  )
  expect(p95).toBeLessThan(50)
  expect(selectMs).toBeLessThan(1000)
})
