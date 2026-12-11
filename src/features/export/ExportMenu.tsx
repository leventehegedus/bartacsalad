import { Download } from 'lucide-react'
import { useState } from 'react'
import type { Tree } from '@shared/schemas'
import { Button } from '@/components/ui/button'
import { hu } from '@/content/hu'
import { treeToSvg } from '@/lib/svg'
import latinExtUrl from '@fontsource-variable/google-sans/files/google-sans-latin-ext-wght-normal.woff2?url'
import latinUrl from '@fontsource-variable/google-sans/files/google-sans-latin-wght-normal.woff2?url'

// Latin + Latin Extended (Hungarian ő, ű) only; ranges copied from the package's index.css.
const FACES = [
  [
    latinUrl,
    'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  ],
  [
    latinExtUrl,
    'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF',
  ],
] as const

const dataUrl = async (url: string) => {
  const blob = await (await fetch(url)).blob()
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

/** Embedded @font-face rules, so the exported SVG uses Google Sans without it being installed. */
async function embeddedFontCss(): Promise<string> {
  const faces = await Promise.all(
    FACES.map(
      async ([url, range]) =>
        `@font-face{font-family:'Google Sans Variable';font-weight:100 900;src:url(${await dataUrl(url)}) format('woff2');unicode-range:${range}}`,
    ),
  )
  return faces.join('')
}

function download(name: string, type: string, data: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

export function ExportMenu({ tree }: { tree: Tree }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <Button
        variant="outline"
        size="sm"
        aria-expanded={open}
        aria-label={hu.edit.export}
        title={hu.edit.export}
        onClick={() => setOpen(!open)}
      >
        <Download aria-hidden />
        <span className="hidden sm:inline">{hu.edit.export}</span>
      </Button>
      {open && (
        <div className="bg-popover absolute right-0 z-30 mt-1 flex w-40 flex-col rounded-ui border p-1">
          <Button
            variant="ghost"
            size="sm"
            className="justify-start"
            onClick={async () => {
              const res = await fetch('/api/export', { credentials: 'same-origin' })
              if (res.ok) download('barta-csaladfa.json', 'application/json', await res.text())
              setOpen(false)
            }}
          >
            {hu.edit.exportJson}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="justify-start"
            onClick={async () => {
              // Fonts are a nicety: if they fail to load, export with the fallback font.
              const fontCss = await embeddedFontCss().catch(() => '')
              download('barta-csaladfa.svg', 'image/svg+xml', treeToSvg(tree.people, tree.unions, fontCss))
              setOpen(false)
            }}
          >
            {hu.edit.exportSvg}
          </Button>
        </div>
      )}
    </div>
  )
}
