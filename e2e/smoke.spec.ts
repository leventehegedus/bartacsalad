import { expect, test } from '@playwright/test'

test('login, see tree, search, open panel, logout, API is 401', async ({ page, request }) => {
  await page.goto('/')
  await page.getByLabel('Felhasználónév').fill('admin@example.com')
  await page.getByLabel('Jelszó').fill('wrong')
  await page.getByRole('button', { name: 'Belépés' }).click()
  await expect(page.getByRole('alert')).toContainText('Hibás')
  await page.getByLabel('Jelszó').fill('admin-secret-pw')
  await page.getByRole('button', { name: 'Belépés' }).click()

  await expect(page.getByText('Minta Gyula').first()).toBeVisible()
  await page.getByRole('combobox', { name: 'Keresés név szerint' }).fill('terez')
  await expect(page.getByText('Nincs ilyen név')).toBeVisible()
  await page.getByRole('combobox', { name: 'Keresés név szerint' }).fill('peldа julianna'.replace('а', 'a'))
  await page.getByRole('option', { name: /Példa Julianna/ }).click()
  const panel = page.getByRole('complementary', { name: 'Példa Julianna' })
  await expect(panel).toBeVisible()
  await expect(panel.getByRole('link', { name: 'https://example.org/julia' })).toBeVisible()
  await expect(panel.getByRole('term').filter({ hasText: /^Házasság$/ })).toBeVisible()
  await expect(panel.getByRole('definition').filter({ hasText: 'Minta Gyula (1965.06.12)' })).toBeVisible()
  await panel.getByRole('tab', { name: 'Kapcsolatok' }).click()
  await expect(panel.getByRole('button', { name: /^Minta Péter/ })).toBeVisible()
  // unlinking asks first; cancel keeps the link
  await panel.getByRole('button', { name: 'Kapcsolat megszüntetése: Minta Péter' }).click()
  const confirm = page.getByRole('dialog', { name: 'Biztosan megszünteted a kapcsolatot?' })
  await expect(confirm).toContainText('Példa Julianna – Minta Péter (gyerekek)')
  await confirm.getByRole('button', { name: 'Mégse' }).click()
  await expect(confirm).toBeHidden()
  await expect(panel.getByRole('button', { name: /^Minta Péter/ })).toBeVisible()

  // keyboard: focus a card and open it with Enter
  await page.locator('.react-flow__node-person', { hasText: 'Minta Gyula' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('complementary', { name: 'Minta Gyula' })).toBeVisible()
  await page.keyboard.press('Escape')

  // timeline: birth order, click opens the panel
  await page.getByRole('button', { name: 'Idővonal' }).click()
  const timeline = page.getByRole('region', { name: /Idővonal/ })
  const names = await timeline
    .locator('li')
    .evaluateAll((els) => els.map((e) => e.querySelector('button')?.textContent))
  // other specs share the server and may add people without a birth date; check the seeded ones
  expect(names.filter((n) => n && /^(Minta|Példa|Teszt) /.test(n))).toEqual([
    'Minta Gyula',
    'Példa Julianna',
    'Minta Péter',
    'Teszt Anna',
    'Minta Zoltán',
    'Minta Éva',
  ])
  const row = (name: string) =>
    timeline.locator('li').filter({ has: page.getByRole('button', { name, exact: true }) })
  await expect(row('Minta Gyula')).toContainText('† 2015')
  await expect(row('Minta Éva')).toContainText('Minta Éva (Minta Péter, Teszt Anna)')
  // parent names are links to the parent
  await row('Minta Éva').getByRole('button', { name: 'Szülő: Minta Péter' }).click()
  await expect(page.getByRole('complementary', { name: 'Minta Péter' })).toBeVisible()
  // ...and jumps to the parent's row
  await expect(row('Minta Péter').getByRole('button', { name: 'Minta Péter', exact: true })).toBeFocused()
  await expect(row('Minta Péter')).toBeInViewport()
  await timeline.getByRole('button', { name: /^Minta Zoltán/ }).click()
  await expect(page.getByRole('complementary', { name: 'Minta Zoltán' })).toBeVisible()
  await page.getByRole('button', { name: 'Fa', exact: true }).click()
  await expect(page.locator('.react-flow__node-person').first()).toBeVisible()

  await page.getByRole('button', { name: 'Kilépés' }).click()
  await expect(page.getByRole('button', { name: 'Belépés' })).toBeVisible()
  expect((await request.get('http://localhost:3099/api/tree')).status()).toBe(401)
})
