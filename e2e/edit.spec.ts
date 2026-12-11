import { expect, test } from '@playwright/test'

test('add child, rename, custom field, persist after reload, undo, delete', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Felhasználónév').fill('admin@example.com')
  await page.getByLabel('Jelszó').fill('admin-secret-pw')
  await page.getByRole('button', { name: 'Belépés' }).click()
  await page.getByText('Minta Zoltán').first().click()

  const panel = page.getByRole('complementary')
  await panel.getByRole('tab', { name: 'Kapcsolatok' }).click()
  await panel.getByRole('button', { name: 'Gyerek', exact: true }).click()
  await expect(panel.getByRole('heading', { name: 'Új személy' })).toBeVisible()

  await panel.getByRole('tab', { name: 'Adatok' }).click()
  await panel.getByLabel('Név', { exact: true }).fill('Teszt Gyerek')
  await panel.getByRole('button', { name: 'Mentés' }).first().click()
  await expect(panel.getByRole('heading', { name: 'Teszt Gyerek' })).toBeVisible()

  await panel.getByRole('button', { name: 'Új mező' }).click()
  await panel.getByLabel('Megnevezés').fill('Becenév')
  await panel.getByLabel('Érték').fill('Gyerkőc')
  await panel.getByRole('button', { name: 'Mentés' }).last().click()
  await expect(page.getByRole('status')).toHaveText('Elmentve')

  // empty standard field from the "add more" section, then edit it in place
  await panel.getByRole('button', { name: 'Születési hely' }).click()
  await panel.getByLabel('Születési hely').fill('Tesztfalu')
  await panel.getByRole('button', { name: 'Mentés' }).click()
  await expect(panel.getByRole('definition').filter({ hasText: 'Tesztfalu' })).toBeVisible()
  const pencil = panel.getByRole('button', { name: 'Szerkesztés: Születési hely' })
  await expect(pencil).toHaveCSS('opacity', '0')
  await panel.getByRole('definition').filter({ hasText: 'Tesztfalu' }).hover()
  await expect(pencil).toHaveCSS('opacity', '1')
  await pencil.click()
  await page.keyboard.press('Escape') // cancels the editor, keeps the panel open
  await expect(panel.getByLabel('Születési hely', { exact: true })).toHaveCount(0)
  await expect(panel).toBeVisible()

  await page.reload()
  await page.getByText('Teszt Gyerek').first().click()
  const p2 = page.getByRole('complementary')
  await expect(p2.getByRole('definition').filter({ hasText: 'Gyerkőc' })).toBeVisible()

  // undo (stack is per session, so edit again after the reload)
  await p2.getByRole('button', { name: 'Szerkesztés: Név' }).click()
  await p2.getByLabel('Név', { exact: true }).fill('Másik Név')
  await p2.getByRole('button', { name: 'Mentés' }).first().click()
  await expect(p2.getByRole('heading', { name: 'Másik Név' })).toBeVisible()
  await page.getByRole('button', { name: 'Visszavonás' }).click()
  await expect(p2.getByRole('heading', { name: 'Teszt Gyerek' })).toBeVisible()

  // delete with confirmation
  await page.getByRole('complementary').getByRole('tab', { name: 'Kapcsolatok' }).click()
  await page.getByRole('button', { name: 'Személy törlése' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Személy törlése' }).click()
  await expect(page.getByText('Teszt Gyerek')).toHaveCount(0)
})
