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
  // a click opens the whole story in a dialog; photos are uploaded there
  await panel.getByRole('button', { name: 'Közös kirándulás' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Kép feltöltése a történethez' })).toBeVisible()
  await dialog
    .locator('input[type=file]')
    .setInputFiles({ name: 'k.png', mimeType: 'image/png', buffer: png })
  // the photo shows on top of the story and again in the grid at the bottom
  await expect(dialog.getByRole('button', { name: /^Kép megnyitása/ })).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  // the story's photo is not in the owner's gallery until he is tagged on it
  await panel.getByRole('tab', { name: 'Galéria' }).click()
  await expect(panel.getByText('Még nincs kép')).toBeVisible()
  await panel.getByRole('tab', { name: 'Történetek' }).click()
  await panel.getByRole('button', { name: 'Közös kirándulás' }).click()
  await dialog.getByRole('button', { name: 'Kép megnyitása: 1975.06.12' }).first().click()
  for (const [q, name] of [
    ['minta gyula', /Minta Gyula/],
    ['minta éva', /Minta Éva/],
  ] as const) {
    await dialog.getByRole('combobox', { name: 'Családtag hozzáadása' }).fill(q)
    await page.getByRole('option', { name }).click()
    await expect(dialog.getByRole('listitem').filter({ hasText: name })).toBeVisible()
  }
  await page.keyboard.press('Escape') // the photo
  await expect(dialog.getByRole('heading', { name: 'Közös kirándulás', level: 3 })).toBeVisible()
  await page.keyboard.press('Escape') // the story
  await expect(dialog).toHaveCount(0)
  // in the gallery the story's photo carries the story's date, which is not edited there
  await panel.getByRole('tab', { name: 'Galéria' }).click()
  await panel.getByRole('button', { name: 'Kép megnyitása: 1975.06.12' }).click()
  await expect(dialog.getByRole('heading', { name: '1975.06.12' })).toBeVisible()
  await expect(dialog.getByLabel('Év', { exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')

  // the tagged person sees it too; names only, the birth date is a hover hint
  await open('minta éva', /Minta Éva/)
  await panel.getByRole('tab', { name: 'Galéria' }).click()
  await panel.getByRole('button', { name: /^Kép megnyitása/ }).click()
  await expect(dialog.locator('li[title="1940.03.02"]')).toHaveText(/^Minta Gyula/)
  await page.keyboard.press('Escape')
  await panel.getByRole('button', { name: 'Bezárás' }).click()

  // timeline: stories and photos only when switched on
  await page.getByRole('button', { name: 'Idővonal' }).click()
  await expect(page.getByText('Közös kirándulás')).toHaveCount(0)
  await page.getByRole('button', { name: 'Történetek' }).click()
  // title and a short preview on the timeline; the whole story opens in a dialog
  await expect(page.getByRole('button', { name: 'Közös kirándulás' })).toBeVisible()
  await expect(page.getByText('Egész nap esett.')).toBeVisible()
  await page.getByRole('button', { name: 'Közös kirándulás' }).click()
  await expect(dialog).toContainText('Egész nap esett.')
  // the story can be edited right here
  await dialog.getByRole('button', { name: 'Szerkesztés' }).click()
  await dialog.getByLabel('Cím').fill('Kirándulás a Balatonon')
  await dialog.getByRole('button', { name: 'Mentés' }).click()
  await expect(dialog.getByRole('heading', { name: 'Kirándulás a Balatonon', level: 3 })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Kirándulás a Balatonon' })).toBeVisible()

  // photos switched on: the story's photo sits under the story, not on a row of its own
  await page.getByRole('button', { name: 'Képek' }).click()
  await expect(page.getByRole('button', { name: 'Kép megnyitása: 1975' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Kép megnyitása: 1975' }).click()
  await dialog.getByRole('combobox', { name: 'Családtag hozzáadása' }).fill('minta péter')
  await page.getByRole('option', { name: /Minta Péter/ }).click()
  await expect(dialog.getByRole('listitem').filter({ hasText: 'Minta Péter' })).toBeVisible()
  await page.keyboard.press('Escape')

  // stories off: the photo gets its own row, with no names on it
  await page.getByRole('button', { name: 'Történetek' }).click()
  const photoRow = page.getByRole('listitem').filter({ has: page.getByRole('img', { name: 'Kép' }) })
  await expect(photoRow).toHaveCount(1)
  await expect(photoRow).not.toContainText('Minta')
})
