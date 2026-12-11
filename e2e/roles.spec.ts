import { expect, test, type Page } from '@playwright/test'

const login = async (page: Page, user: string, password: string) => {
  await page.goto('/')
  await page.getByLabel('Felhasználónév').fill(user)
  await page.getByLabel('Jelszó').fill(password)
  await page.getByRole('button', { name: 'Belépés' }).click()
  await expect(page.getByText('Minta Gyula').first()).toBeVisible()
}

test('the shared login only reads', async ({ page }) => {
  await login(page, 'tester', 'secret-pw')
  await expect(page.getByRole('button', { name: 'Új személy' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Visszavonás' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Felhasználók' })).toHaveCount(0)
  await page.locator('.react-flow__node-person', { hasText: 'Minta Gyula' }).click()
  const panel = page.getByRole('complementary', { name: 'Minta Gyula' })
  await expect(panel.getByRole('term').filter({ hasText: /^Név$/ })).toBeVisible()
  await expect(panel.getByRole('button', { name: /^Szerkesztés/ })).toHaveCount(0)
  await expect(panel.getByText('További mezők hozzáadása')).toHaveCount(0)
  await panel.getByRole('tab', { name: 'Kapcsolatok' }).click()
  await expect(panel.getByRole('button', { name: /^Kapcsolat megszüntetése/ })).toHaveCount(0)
  await expect(panel.getByRole('button', { name: 'Személy törlése' })).toHaveCount(0)
  await panel.getByRole('tab', { name: 'Galéria' }).click()
  await expect(panel.getByRole('button', { name: 'Képek feltöltése' })).toHaveCount(0)
})

test('an admin invites someone, who sets a password and gets the given role', async ({ page, browser }) => {
  await login(page, 'admin@example.com', 'admin-secret-pw')
  await page.getByRole('button', { name: 'Felhasználók' }).click()
  const dialog = page.getByRole('dialog', { name: 'Felhasználók és jogosultságok' })
  await dialog.getByLabel('Email cím').fill('uj.szerkeszto@example.com')
  await dialog.getByLabel('Jogosultság', { exact: true }).click()
  await page.getByRole('option', { name: 'Néző' }).click()
  await dialog.getByRole('button', { name: 'Meghívás' }).click()
  // The e2e API has no mail service, so the link is shown to copy.
  const link = await dialog.getByRole('textbox', { name: 'Link másolása' }).inputValue()
  expect(link).toMatch(/\?meghivo=/)
  await expect(dialog.getByText('uj.szerkeszto@example.com')).toBeVisible()
  await expect(dialog.getByText('meghívva, még nem lépett be')).toBeVisible()
  // admins cannot change their own role
  await expect(dialog.getByLabel('Jogosultság: admin@example.com')).toBeDisabled()

  const other = await browser.newPage()
  await other.goto(link.replace(/^https?:\/\/[^/]+/, ''))
  await other.getByLabel('Új jelszó').fill('a-long-password')
  await other.getByLabel('Jelszó újra').fill('a-long-passwor')
  await other.getByRole('button', { name: 'Jelszó mentése és belépés' }).click()
  await expect(other.getByRole('alert')).toHaveText('A két jelszó nem egyezik')
  await other.getByLabel('Jelszó újra').fill('a-long-password')
  await other.getByRole('button', { name: 'Jelszó mentése és belépés' }).click()
  await expect(other.getByText('Minta Gyula').first()).toBeVisible()
  expect(new URL(other.url()).search).toBe('') // the spent token leaves the address bar
  await expect(other.getByRole('button', { name: 'Új személy' })).toHaveCount(0)

  // promoting to admin applies without logging in again
  await dialog.getByLabel('Jogosultság: uj.szerkeszto@example.com').click()
  await page.getByRole('option', { name: 'Admin' }).click()
  await expect(dialog.getByText('meghívva, még nem lépett be')).toHaveCount(0)
  await other.reload()
  await expect(other.getByRole('button', { name: 'Új személy' })).toBeVisible()

  // removing ends access
  await dialog.getByRole('button', { name: 'Eltávolítás: uj.szerkeszto@example.com' }).click()
  await dialog.getByRole('button', { name: 'Eltávolítás', exact: true }).click()
  await expect(dialog.getByText('uj.szerkeszto@example.com')).toHaveCount(0)
  await other.reload()
  await expect(other.getByRole('button', { name: 'Belépés' })).toBeVisible()
  await other.close()
})
