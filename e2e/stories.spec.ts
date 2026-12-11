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
  await expect(panel.getByRole('button', { name: 'Minta Gyula (1940.03.02)' })).toBeVisible()
  await panel.getByRole('button', { name: 'Bezárás' }).click()

  // timeline: stories and photos only when switched on
  await page.getByRole('button', { name: 'Idővonal' }).click()
  await expect(page.getByText('Közös kirándulás')).toHaveCount(0)
  await page.getByRole('button', { name: 'Történetek' }).click()
  // only the title on the timeline; the whole story opens in a dialog
  await expect(page.getByRole('button', { name: 'Közös kirándulás' })).toBeVisible()
  await expect(page.getByText('Egész nap esett.')).toHaveCount(0)
  await page.getByRole('button', { name: 'Közös kirándulás' }).click()
  await expect(page.getByRole('dialog')).toContainText('Egész nap esett.')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Képek' }).click()
  await expect(page.getByRole('img', { name: 'Kép' })).toBeVisible()
})
