import { Download } from 'lucide-react'
import { useState } from 'react'
import type { Tree } from '@shared/schemas'
import { Button } from '@/components/ui/button'
import { hu } from '@/content/hu'
import { treeToSvg } from '@/lib/svg'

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
        <div className="bg-popover absolute right-0 z-30 mt-1 flex w-40 flex-col rounded-md border p-1 shadow-md">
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
            onClick={() => {
              download('barta-csaladfa.svg', 'image/svg+xml', treeToSvg(tree.people, tree.unions))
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
