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

test('Shift+click selects several cards; dragging one moves them all, one undo puts them back', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByLabel('Felhasználónév').fill('admin@example.com')
  await page.getByLabel('Jelszó').fill('admin-secret-pw')
  await page.getByRole('button', { name: 'Belépés' }).click()
  const card = (name: string) => page.locator('.react-flow__node-person', { hasText: name })
  await card('Minta Gyula').waitFor()
  const box = async (name: string) => (await card(name).boundingBox())!
  const gyula0 = await box('Minta Gyula')
  const anna0 = await box('Teszt Anna')
  const zoltan0 = await box('Minta Zoltán')

  await card('Minta Gyula').click({ modifiers: ['Shift'] })
  await card('Teszt Anna').click({ modifiers: ['Shift'] })
  await expect(page.getByRole('complementary')).toHaveCount(0) // Shift+click does not open the panel
  await page.mouse.move(gyula0.x + 40, gyula0.y + 30)
  await page.mouse.down()
  await page.mouse.move(gyula0.x + 40, gyula0.y + 130, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByRole('status')).toHaveText('Elmentve')
  expect((await box('Minta Gyula')).y - gyula0.y).toBeGreaterThan(60)
  expect((await box('Teszt Anna')).y - anna0.y).toBeGreaterThan(60)
  expect(Math.abs((await box('Minta Zoltán')).y - zoltan0.y)).toBeLessThan(2) // not selected: stays

  await page.getByRole('button', { name: 'Visszavonás' }).click()
  await expect(page.getByRole('status')).toHaveText('Elmentve')
  await expect.poll(async () => Math.abs((await box('Minta Gyula')).y - gyula0.y)).toBeLessThan(2)
  expect(Math.abs((await box('Teszt Anna')).y - anna0.y)).toBeLessThan(2)
})

test('Shift+drag on the background selects the cards inside the box; Escape clears it', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Felhasználónév').fill('admin@example.com')
  await page.getByLabel('Jelszó').fill('admin-secret-pw')
  await page.getByRole('button', { name: 'Belépés' }).click()
  const card = (name: string) => page.locator('.react-flow__node-person', { hasText: name })
  await card('Teszt Anna').waitFor()
  const anna = (await card('Teszt Anna').boundingBox())!
  const zoltan = (await card('Minta Zoltán').boundingBox())!
  await page.keyboard.down('Shift')
  await page.mouse.move(anna.x - 10, anna.y - 10)
  await page.mouse.down()
  await page.mouse.move(zoltan.x + zoltan.width + 10, zoltan.y + zoltan.height + 10, { steps: 8 })
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await expect(card('Teszt Anna')).toHaveClass(/selected/)
  await expect(card('Minta Zoltán')).toHaveClass(/selected/)
  await expect(card('Minta Gyula')).not.toHaveClass(/selected/)
  await page.keyboard.press('Escape')
  await expect(card('Teszt Anna')).not.toHaveClass(/selected/)
})

test('the lasso selects the cards inside a free-hand outline, which then drag together', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Felhasználónév').fill('admin@example.com')
  await page.getByLabel('Jelszó').fill('admin-secret-pw')
  await page.getByRole('button', { name: 'Belépés' }).click()
  const card = (name: string) => page.locator('.react-flow__node-person', { hasText: name })
  await card('Teszt Anna').waitFor()
  const anna = (await card('Teszt Anna').boundingBox())!
  const zoltan = (await card('Minta Zoltán').boundingBox())!
  const gyula = (await card('Minta Gyula').boundingBox())!

  await page.getByRole('button', { name: 'Lasszó' }).click()
  await expect(page.getByRole('button', { name: 'Lasszó' })).toHaveAttribute('aria-pressed', 'true')
  // a rough loop around Anna and Zoltán
  const [l, t] = [anna.x - 15, Math.min(anna.y, zoltan.y) - 15]
  const [r, b] = [zoltan.x + zoltan.width + 15, Math.max(anna.y + anna.height, zoltan.y + zoltan.height) + 15]
  await page.mouse.move(l, t)
  await page.mouse.down()
  for (const [x, y] of [
    [(l + r) / 2, t - 10],
    [r, t],
    [r + 10, (t + b) / 2],
    [r, b],
    [(l + r) / 2, b + 10],
    [l, b],
    [l - 10, (t + b) / 2],
  ] as const)
    await page.mouse.move(x, y, { steps: 4 })
  await page.mouse.up()
  await expect(page.getByRole('button', { name: 'Lasszó' })).toHaveAttribute('aria-pressed', 'false')
  await expect(card('Teszt Anna')).toHaveClass(/selected/)
  await expect(card('Minta Zoltán')).toHaveClass(/selected/)
  await expect(card('Minta Gyula')).not.toHaveClass(/selected/)

  await page.mouse.move(anna.x + 40, anna.y + 30)
  await page.mouse.down()
  await page.mouse.move(anna.x + 40, anna.y + 110, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByRole('status')).toHaveText('Elmentve')
  expect((await card('Teszt Anna').boundingBox())!.y - anna.y).toBeGreaterThan(50)
  expect((await card('Minta Zoltán').boundingBox())!.y - zoltan.y).toBeGreaterThan(50)
  expect(Math.abs((await card('Minta Gyula').boundingBox())!.y - gyula.y)).toBeLessThan(2)
})
