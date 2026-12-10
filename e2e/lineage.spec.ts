import { expect, test } from '@playwright/test'

test("one person's family line: ancestors and descendants only, in tree and timeline", async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Felhasználónév').fill('tester')
  await page.getByLabel('Jelszó').fill('secret-pw')
  await page.getByRole('button', { name: 'Belépés' }).click()
  await page.locator('.react-flow__node-person', { hasText: 'Minta Péter' }).click()
  await page
    .getByRole('complementary', { name: 'Minta Péter' })
    .getByRole('button', { name: 'Családfája' })
    .click()

  const cards = page.locator('.react-flow__node-person')
  const expected = ['Minta Gyula', 'Példa Julianna', 'Minta Péter', 'Minta Éva']
  await expect(cards).toHaveCount(expected.length)
  for (const name of expected) await expect(cards.filter({ hasText: name })).toHaveCount(1)
  await expect(page.getByText('4 fő')).toBeVisible()

  await page.getByRole('button', { name: 'Idővonal' }).click()
  const rows = page.getByRole('region', { name: /Idővonal/ }).locator('li')
  await expect(rows).toHaveCount(expected.length)
  await expect(rows.filter({ hasText: 'Teszt Anna' })).toHaveCount(0) // partner: not blood
  await expect(rows.filter({ hasText: 'Minta Zoltán' })).toHaveCount(0) // sibling: not up or down

  await page.getByRole('button', { name: 'Mindenki mutatása' }).click()
  await expect(rows.filter({ hasText: 'Teszt Anna' })).toHaveCount(1)
})
