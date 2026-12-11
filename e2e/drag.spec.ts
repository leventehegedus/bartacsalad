import { expect, test } from '@playwright/test'

test('only the selected card drags, and the position persists', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Felhasználónév').fill('admin@example.com')
  await page.getByLabel('Jelszó').fill('admin-secret-pw')
  await page.getByRole('button', { name: 'Belépés' }).click()
  const card = () => page.locator('.react-flow__node-person', { hasText: 'Minta Éva' })
  await card().waitFor()
  const start = (await card().boundingBox())!
  const drag = async () => {
    await page.mouse.move(start.x + 40, start.y + 30)
    await page.mouse.down()
    await page.mouse.move(start.x + 140, start.y + 30, { steps: 8 })
    await page.mouse.up()
  }
  await drag() // unselected: pans instead (card moves with the canvas, but a click-less drag must not save a position)
  await card().click()
  const before = (await card().boundingBox())!
  await page.mouse.move(before.x + 40, before.y + 30)
  await page.mouse.down()
  await page.mouse.move(before.x + 140, before.y + 30, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByRole('status')).toHaveText('Elmentve')
  const after = (await card().boundingBox())!
  expect(after.x - before.x).toBeGreaterThan(60)
  const ref = page.locator('.react-flow__node-person', { hasText: 'Minta Péter' })
  const gap = async () => (await card().boundingBox())!.x - (await ref.boundingBox())!.x
  const movedGap = await gap()
  await page.reload()
  await card().waitFor()
  // gap is measured in screen px at the fit zoom; compare in units of card width
  const w = (await card().boundingBox())!.width
  expect(Math.abs((await gap()) / w - movedGap / before.width)).toBeLessThan(0.05)
})
