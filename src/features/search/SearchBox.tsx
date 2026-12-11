import { useId, useState } from 'react'
import type { Person } from '@shared/schemas'
import { Input } from '@/components/ui/input'
import { hu } from '@/content/hu'
import { personLabel, searchPeople } from '@/lib/people'

export function SearchBox({
  people,
  onPick,
  label = hu.tree.search,
}: {
  people: Person[]
  onPick: (id: string) => void
  label?: string
}) {
  const [q, setQ] = useState('')
  const listId = useId()
  const hits = searchPeople(people, q)
  const pick = (id: string) => {
    onPick(id)
    setQ('')
  }
  return (
    <div className="relative w-full sm:w-64">
      <Input
        type="search"
        role="combobox"
        aria-expanded={hits.length > 0}
        aria-controls={listId}
        aria-label={label}
        placeholder={label}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && hits[0]) pick(hits[0].id)
          if (e.key === 'Escape') setQ('')
        }}
      />
      {q.trim() && (
        <ul
          id={listId}
          role="listbox"
          className="bg-popover absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-ui border text-foreground"
        >
          {hits.length === 0 && (
            <li className="text-muted-foreground px-3 py-2 text-sm">{hu.tree.searchNone}</li>
          )}
          {hits.map((p) => (
            <li key={p.id} role="option" aria-selected={false}>
              <button
                type="button"
                className="hover:bg-accent w-full px-3 py-2 text-left text-sm"
                onClick={() => pick(p.id)}
              >
                {personLabel(p)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
