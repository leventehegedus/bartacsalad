import { expect, test } from '@playwright/test'

test("one person's family in tree and timeline: line, siblings, aunts/uncles and partners", async ({
  page,
}) => {
  await page.goto('/')
  await page.getByLabel('Felhasználónév').fill('admin@example.com')
  await page.getByLabel('Jelszó').fill('admin-secret-pw')
  await page.getByRole('button', { name: 'Belépés' }).click()
  const cards = page.locator('.react-flow__node-person')
  const showFamily = async (name: string) => {
    await cards.filter({ hasText: name }).click()
    await page.getByRole('complementary', { name }).getByRole('button', { name: 'Családfája' }).click()
  }

  // Péter: parents, himself, his brother, his wife and his daughter
  await showFamily('Minta Péter')
  const peter = ['Minta Gyula', 'Példa Julianna', 'Minta Péter', 'Minta Zoltán', 'Teszt Anna', 'Minta Éva']
  await expect(cards).toHaveCount(peter.length)
  for (const name of peter) await expect(cards.filter({ hasText: name })).toHaveCount(1)
  await page.getByRole('button', { name: 'Mindenki mutatása' }).click()

  // Éva: her uncle Zoltán is in, as an ancestor's sibling
  await showFamily('Minta Éva')
  await expect(page.getByText('6 fő')).toBeVisible()
  await expect(cards.filter({ hasText: 'Minta Zoltán' })).toHaveCount(1)

  await page.getByRole('button', { name: 'Idővonal' }).click()
  const rows = page.getByRole('region', { name: /Idővonal/ }).locator('li')
  await expect(rows).toHaveCount(6)
  await page.getByRole('button', { name: 'Mindenki mutatása' }).click()
  await expect(page.getByRole('button', { name: 'Mindenki mutatása' })).toHaveCount(0)
})
