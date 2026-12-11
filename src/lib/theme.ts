export type Theme = 'light' | 'dark'
export const THEME_KEY = 'barta-theme'

/** Only the two known values count; anything else (missing, tampered) means "follow the OS". */
export function parseTheme(raw: string | null | undefined): Theme | null {
  return raw === 'light' || raw === 'dark' ? raw : null
}

export const resolveTheme = (stored: Theme | null, systemDark: boolean): Theme =>
  stored ?? (systemDark ? 'dark' : 'light')

export const otherTheme = (t: Theme): Theme => (t === 'dark' ? 'light' : 'dark')
