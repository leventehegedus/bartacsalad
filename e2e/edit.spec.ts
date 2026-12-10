import { expect, test } from '@playwright/test'

test('add child, rename, custom field, persist after reload, undo, delete', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Felhasználónév').fill('tester')
  await page.getByLabel('Jelszó').fill('secret-pw')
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

  await page.reload()
  await page.getByText('Teszt Gyerek').first().click()
  await expect(page.getByRole('complementary').getByLabel('Érték')).toHaveValue('Gyerkőc')

  // undo (stack is per session, so edit again after the reload)
  const p2 = page.getByRole('complementary')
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
