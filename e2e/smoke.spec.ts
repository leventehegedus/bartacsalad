import { expect, test } from '@playwright/test'

test('login, see tree, search, open panel, logout, API is 401', async ({ page, request }) => {
  await page.goto('/')
  await page.getByLabel('Felhasználónév').fill('tester')
  await page.getByLabel('Jelszó').fill('wrong')
  await page.getByRole('button', { name: 'Belépés' }).click()
  await expect(page.getByRole('alert')).toContainText('Hibás')
  await page.getByLabel('Jelszó').fill('secret-pw')
  await page.getByRole('button', { name: 'Belépés' }).click()

  await expect(page.getByText('Minta Gyula').first()).toBeVisible()
  await page.getByRole('combobox', { name: 'Keresés név szerint' }).fill('terez')
  await expect(page.getByText('Nincs ilyen név')).toBeVisible()
  await page.getByRole('combobox', { name: 'Keresés név szerint' }).fill('peldа julianna'.replace('а', 'a'))
  await page.getByRole('option', { name: /Példa Julianna/ }).click()
  const panel = page.getByRole('complementary', { name: 'Példa Julianna' })
  await expect(panel).toBeVisible()
  await expect(panel.getByRole('link', { name: 'https://example.org/julia' })).toBeVisible()
  await panel.getByRole('tab', { name: 'Kapcsolatok' }).click()
  await expect(panel.getByRole('button', { name: /^Minta Péter/ })).toBeVisible()

  // keyboard: focus a card and open it with Enter
  await page.locator('.react-flow__node-person', { hasText: 'Minta Gyula' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('complementary', { name: 'Minta Gyula' })).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Kilépés' }).click()
  await expect(page.getByRole('button', { name: 'Belépés' })).toBeVisible()
  expect((await request.get('http://localhost:3000/api/tree')).status()).toBe(401)
})
