import type { Person } from '@shared/schemas'
import { hu } from '@/content/hu'
import { SearchBox } from './SearchBox'

/** Chips for the chosen people plus a search box to add more. */
export function PeoplePicker({
  people,
  value,
  onChange,
  exclude,
  nameOf,
}: {
  people: Person[]
  value: string[]
  onChange: (ids: string[]) => void
  /** Not offered (the owner of the story or photo). */
  exclude: string
  nameOf: (id: string) => string
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-medium">{hu.stories.people}</span>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {value.map((pid) => (
            <li key={pid} className="rounded-ui flex items-center gap-1 border px-2 py-0.5 text-sm">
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

/** "Érintett családtagok: A, B": names link to their profiles, the open profile's person is highlighted. */
export function PeopleLinks({
  ids,
  currentId,
  nameOf,
  onSelect,
}: {
  ids: string[]
  currentId?: string
  nameOf: (id: string) => string
  onSelect: (id: string) => void
}) {
  return (
    <p className="text-muted-foreground flex flex-wrap gap-x-2 text-sm">
      {hu.stories.people}:
      {ids.map((pid) =>
        pid === currentId ? (
          <span key={pid} className="text-foreground font-medium">
            {nameOf(pid)}
          </span>
        ) : (
          <button key={pid} type="button" className="relative z-10 underline" onClick={() => onSelect(pid)}>
            {nameOf(pid)}
          </button>
        ),
      )}
    </p>
  )
}
