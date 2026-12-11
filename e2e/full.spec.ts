import { expect, test } from '@playwright/test'

// 2x2 PNG, invented test image.
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==',
  'base64',
)

test('section 12 smoke: person, child, field, photo, reload, logout, 401', async ({ page, request }) => {
  page.on('console', (m) => m.type() === 'error' && console.log('BROWSER', m.text()))
  await page.goto('/')
  await page.getByLabel('Felhasználónév').fill('admin@example.com')
  await page.getByLabel('Jelszó').fill('admin-secret-pw')
  await page.getByRole('button', { name: 'Belépés' }).click()

  // add a person
  await page.getByRole('button', { name: 'Új személy' }).click()
  const panel = page.getByRole('complementary')
  await expect(panel.getByRole('heading', { name: 'Új személy' })).toBeVisible()
  await panel.getByLabel('Név', { exact: true }).fill('Próba Szülő')
  await panel.getByRole('button', { name: 'Mentés' }).first().click()
  await expect(panel.getByRole('heading', { name: 'Próba Szülő' })).toBeVisible()

  // add a child
  await panel.getByRole('tab', { name: 'Kapcsolatok' }).click()
  await panel.getByRole('button', { name: 'Gyerek', exact: true }).click()
  await panel.getByRole('tab', { name: 'Adatok' }).click()
  await panel.getByLabel('Név', { exact: true }).fill('Próba Gyerek')
  await panel.getByRole('button', { name: 'Mentés' }).first().click()
  await expect(panel.getByRole('heading', { name: 'Próba Gyerek' })).toBeVisible()

  // custom field
  await panel.getByRole('button', { name: 'Új mező' }).click()
  await panel.getByLabel('Megnevezés').fill('Iskola')
  await panel.getByLabel('Érték').fill('Teszt Általános')
  await panel.getByRole('button', { name: 'Mentés' }).last().click()
  await expect(page.getByRole('status')).toHaveText('Elmentve')

  // story with year
  await panel.getByRole('tab', { name: 'Történetek' }).click()
  await panel.getByLabel('Dátum').fill('1990')
  await panel.getByLabel('Cím').fill('Első iskolanap')
  await panel.getByRole('combobox', { name: 'Családtag hozzáadása' }).fill('próba szülő')
  await panel.getByRole('option', { name: /Próba Szülő/ }).click()
  await panel.getByRole('button', { name: 'Új történet' }).click()
  await expect(panel.getByText('Első iskolanap')).toBeVisible()

  // photo with year and description
  await panel.getByRole('tab', { name: 'Galéria' }).click()
  await panel
    .locator('input[type=file]')
    .setInputFiles({ name: 'proba.png', mimeType: 'image/png', buffer: png })
  await expect(panel.getByText('Kész')).toBeVisible()
  // the gallery is a grid; details are edited in the viewer
  await panel.getByRole('button', { name: /^Kép megnyitása/ }).click()
  const viewer = page.getByRole('dialog')
  await viewer.getByLabel('Év').fill('1999')
  await viewer.getByLabel('Leírás').fill('Ballagás')
  await viewer.getByRole('button', { name: 'Mentés' }).click()
  await expect(viewer.getByRole('heading', { name: '1999' })).toBeVisible()
  await viewer.getByRole('button', { name: 'Legyen profilkép' }).click()
  await expect(viewer.getByText('Profilkép', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')

  // reload, all still there
  await page.reload()
  await page.getByRole('combobox', { name: 'Keresés név szerint' }).fill('proba gyerek')
  await page.getByRole('option', { name: /Próba Gyerek/ }).click()
  const p2 = page.getByRole('complementary')
  await expect(p2.getByRole('definition').filter({ hasText: 'Teszt Általános' })).toBeVisible()
  await p2.getByRole('tab', { name: 'Kapcsolatok' }).click()
  await expect(p2.getByRole('button', { name: /^Próba Szülő/ })).toBeVisible()
  await p2.getByRole('tab', { name: 'Történetek' }).click()
  await expect(p2.getByText('Első iskolanap')).toBeVisible()
  await p2.getByRole('tab', { name: 'Galéria' }).click()
  const img = p2.getByRole('img', { name: 'Ballagás' })
  await expect(img).toBeVisible()
  expect(await img.evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBe(2)
  await p2.getByRole('button', { name: 'Kép megnyitása: Ballagás' }).click()
  await expect(page.getByRole('dialog').getByLabel('Év')).toHaveValue('1999')
  await expect(page.getByRole('dialog').getByLabel('Leírás')).toHaveValue('Ballagás')
  await page.keyboard.press('Escape')
  await expect(
    page.locator('.react-flow__node-person', { hasText: 'Próba Gyerek' }).locator('img'),
  ).toBeVisible()

  // viewer with keyboard
  await img.click()
  await expect(page.getByRole('dialog')).toContainText('1999')
  await page.keyboard.press('Escape')

  // the tagged parent sees the story too
  await page.getByRole('combobox', { name: 'Keresés név szerint' }).fill('proba gyerek')
  await page.getByRole('option', { name: /Próba Gyerek/ }).click()
  await p2.getByRole('tab', { name: 'Történetek' }).click()
  await p2.getByRole('button', { name: 'Próba Szülő', exact: true }).click()
  await expect(p2.getByRole('heading', { name: 'Próba Szülő' })).toBeVisible()
  await p2.getByRole('tab', { name: 'Történetek' }).click()
  await expect(p2.getByText('Első iskolanap')).toBeVisible()
  await expect(p2.getByRole('button', { name: 'Próba Gyerek', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Kilépés' }).click()
  await expect(page.getByRole('button', { name: 'Belépés' })).toBeVisible()
  expect((await request.get('http://localhost:3099/api/tree')).status()).toBe(401)
})
