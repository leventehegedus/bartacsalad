import { expect, test } from '@playwright/test'

// 2x2 PNG, invented test image.
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==',
  'base64',
)

test('story with photo, people tagged on the photo, stories and photos on the timeline', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Felhasználónév').fill('admin@example.com')
  await page.getByLabel('Jelszó').fill('admin-secret-pw')
  await page.getByRole('button', { name: 'Belépés' }).click()
  const open = async (q: string, name: RegExp) => {
    await page.getByRole('combobox', { name: 'Keresés név szerint' }).fill(q)
    await page.getByRole('option', { name }).click()
  }
  const panel = page.getByRole('complementary')

  // a story with a photo, uploaded from the story
  await open('minta gyula', /Minta Gyula/)
  await panel.getByRole('tab', { name: 'Történetek' }).click()
  await panel.getByLabel('Dátum').fill('1975.6.12')
  await panel.getByLabel('Cím').fill('Közös kirándulás')
  await panel.getByLabel('Leírás').fill('Egész nap esett.')
  await panel.getByRole('button', { name: 'Új történet' }).click()
  await expect(panel.getByRole('heading', { name: 'Közös kirándulás' })).toBeVisible()
  await expect(panel.getByText('1975.06.12')).toBeVisible()
  await panel.locator('input[type=file]').setInputFiles({ name: 'k.png', mimeType: 'image/png', buffer: png })
  await expect(panel.getByRole('button', { name: /^Kép megnyitása/ })).toBeVisible()

  // the photo is in the gallery with the story's year; tag another person on it
  await panel.getByRole('tab', { name: 'Galéria' }).click()
  await expect(panel.getByLabel('Év')).toHaveValue('1975')
  await panel.getByRole('combobox', { name: 'Családtag hozzáadása' }).fill('minta éva')
  await panel.getByRole('option', { name: /Minta Éva/ }).click()
  await panel.getByRole('button', { name: 'Mentés' }).click()
  await expect(page.getByRole('status')).toHaveText('Elmentve')

  // the tagged person sees the photo in her gallery, with a link back to its owner
  await open('minta éva', /Minta Éva/)
  await panel.getByRole('tab', { name: 'Galéria' }).click()
  // only the name shows; the birth date is a hover hint
  const owner = panel.getByRole('button', { name: 'Minta Gyula', exact: true })
  await expect(owner).toBeVisible()
  await expect(owner).toHaveAttribute('title', '1940.03.02')
  await panel.getByRole('button', { name: 'Bezárás' }).click()

  // timeline: stories and photos only when switched on
  await page.getByRole('button', { name: 'Idővonal' }).click()
  await expect(page.getByText('Közös kirándulás')).toHaveCount(0)
  await page.getByRole('button', { name: 'Történetek' }).click()
  // only the title on the timeline; the whole story opens in a dialog
  await expect(page.getByRole('button', { name: 'Közös kirándulás' })).toBeVisible()
  await expect(page.getByText('Egész nap esett.')).toHaveCount(0)
  await page.getByRole('button', { name: 'Közös kirándulás' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Egész nap esett.')
  // the story can be edited right here
  await dialog.getByRole('button', { name: 'Szerkesztés' }).click()
  await dialog.getByLabel('Cím').fill('Kirándulás a Balatonon')
  await dialog.getByRole('button', { name: 'Mentés' }).click()
  await expect(dialog.getByRole('heading', { name: 'Kirándulás a Balatonon', level: 3 })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Kirándulás a Balatonon' })).toBeVisible()

  // photos: open one and tag who is in it
  await page.getByRole('button', { name: 'Képek' }).click()
  await expect(page.getByRole('img', { name: 'Kép' })).toBeVisible()
  await page.getByRole('button', { name: 'Kép megnyitása: 1975' }).click()
  await dialog.getByRole('combobox', { name: 'Családtag hozzáadása' }).fill('minta péter')
  await page.getByRole('option', { name: /Minta Péter/ }).click()
  await expect(dialog.getByRole('listitem').filter({ hasText: 'Minta Péter' })).toBeVisible()
  await page.keyboard.press('Escape')
  const photoRow = page.getByRole('listitem').filter({ has: page.getByRole('img', { name: 'Kép' }) })
  await expect(photoRow.getByRole('button', { name: 'Minta Péter', exact: true })).toBeVisible()
})
