import { parseTheme, resolveTheme, THEME_KEY, type Theme } from '@/lib/theme'

const read = (): Theme | null => {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY))
  } catch {
    return null // storage can be blocked; the choice then lasts until reload
  }
}

/** Current theme: the saved choice, else the OS setting. */
export const currentTheme = (): Theme =>
  resolveTheme(read(), matchMedia('(prefers-color-scheme: dark)').matches)

/** shadcn tokens switch on the `dark` class of <html>. */
export const applyTheme = (t: Theme) => void document.documentElement.classList.toggle('dark', t === 'dark')

export function saveTheme(t: Theme) {
  try {
    localStorage.setItem(THEME_KEY, t)
  } catch {
    // ignore: the switch still works for this page view
  }
}
