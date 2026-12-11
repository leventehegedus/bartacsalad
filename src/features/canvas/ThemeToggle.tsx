import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { hu } from '@/content/hu'
import { otherTheme, type Theme } from '@/lib/theme'
import { applyTheme, currentTheme, saveTheme } from './themeDom'

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(currentTheme)
  useEffect(() => applyTheme(theme), [theme])
  const next = otherTheme(theme)
  const label = next === 'dark' ? hu.theme.toDark : hu.theme.toLight
  const Icon = next === 'dark' ? Moon : Sun
  return (
    <Button
      variant="outline"
      size="sm"
      aria-label={label}
      title={label}
      onClick={() => {
        saveTheme(next)
        setTheme(next)
      }}
    >
      <Icon aria-hidden />
    </Button>
  )
}
