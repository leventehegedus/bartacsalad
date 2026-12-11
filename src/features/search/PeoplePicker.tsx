import { useState } from 'react'
import type { Person } from '@shared/schemas'
import { hu } from '@/content/hu'
import { byName } from '@/lib/people'
import { SearchBox } from './SearchBox'

/** Chips for the chosen people plus a search box to add more. */
/** Birth date as a hover hint next to a bare name. */
const birthHint = (people: Person[], id: string) => people.find((p) => p.id === id)?.birthDate || undefined

export function PeoplePicker({
  people,
  value,
  onChange,
  exclude,
  nameOf,
  label = hu.stories.people,
}: {
  label?: string
  people: Person[]
  value: string[]
  onChange: (ids: string[]) => void
  /** Not offered (the owner of a story). */
  exclude?: string
  nameOf: (id: string) => string
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-medium">{label}</span>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {value.map((pid) => (
            <li
              key={pid}
              title={birthHint(people, pid)}
              className="rounded-ui flex items-center gap-1 border px-2 py-0.5 text-sm"
            >
              {nameOf(pid)}
              <button
                type="button"
                className="text-muted-foreground hover:text-foreground"
                aria-label={`${hu.stories.removePerson}: ${nameOf(pid)}`}
                onClick={() => onChange(value.filter((x) => x !== pid))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <SearchBox
        label={hu.stories.addPerson}
        people={people.filter((p) => p.id !== exclude && !value.includes(p.id))}
        onPick={(pid) => onChange([...value, pid])}
      />
    </div>
  )
}

/** Names shown before "és x további". */
const SHORT = 3

/**
 * "Érintett családtagok: A, B": names in ABC order link to their profiles (birth date on hover),
 * the open profile's person is highlighted. Past three names the rest folds into "és x további".
 */
export function PeopleLinks({
  ids,
  currentId,
  people,
  nameOf,
  onSelect,
  label = hu.stories.people,
}: {
  ids: string[]
  currentId?: string
  people: Person[]
  nameOf: (id: string) => string
  onSelect: (id: string) => void
  label?: string
}) {
  const [all, setAll] = useState(false)
  const sorted = byName(ids, nameOf)
  const hidden = all || sorted.length <= SHORT ? 0 : sorted.length - SHORT
  return (
    <p className="text-muted-foreground flex flex-wrap gap-x-2 text-sm">
      {label}:
      {sorted.slice(0, sorted.length - hidden).map((pid) =>
        pid === currentId ? (
          <span key={pid} title={birthHint(people, pid)} className="text-foreground font-medium">
            {nameOf(pid)}
          </span>
        ) : (
          <button
            key={pid}
            type="button"
            title={birthHint(people, pid)}
            className="relative z-10 underline"
            onClick={() => onSelect(pid)}
          >
            {nameOf(pid)}
          </button>
        ),
      )}
      {hidden > 0 && (
        <button type="button" className="relative z-10 hover:underline" onClick={() => setAll(true)}>
          {hu.stories.more(hidden)}
        </button>
      )}
    </p>
  )
}
