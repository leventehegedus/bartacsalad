import { useMemo } from 'react'
import type { Person, Union } from '@shared/schemas'
import { hu } from '@/content/hu'
import { sexClass } from '@/features/canvas/sexClass'
import { timelineGroups } from '@/lib/timeline'
import { cn } from '@/lib/utils'

type Props = { people: Person[]; unions: Union[]; selectedId: string | null; onSelect: (id: string) => void }

export function TimelineView({ people, unions, selectedId, onSelect }: Props) {
  const groups = useMemo(() => timelineGroups(people, unions), [people, unions])
  return (
    <div className={cn('h-full overflow-y-auto', selectedId && 'pb-[52svh] md:pr-96 md:pb-0')}>
      <section aria-label={hu.timeline.title} className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        {groups.some((g) => g.people.some((e) => e.estimated)) && (
          <p className="text-muted-foreground mb-6 border border-dashed px-3 py-2 font-mono text-xs">
            ≈ {hu.timeline.estimated}: {hu.timeline.estimatedTitle}
          </p>
        )}
        {groups.map((g) => (
          <div key={g.decade ?? 'unknown'} className="mb-8">
            <h2 className="display border-b pb-2 text-4xl sm:text-5xl">
              {g.decade === null ? hu.timeline.unknown : `${g.decade}–${g.decade + 9}`}
            </h2>
            <ol className="mt-2">
              {g.people.map(({ person: p, estimated }) => (
                <li
                  key={p.id}
                  className="grid grid-cols-[6.5rem_1fr] items-stretch gap-3 sm:grid-cols-[8rem_1fr]"
                >
                  <span className="self-center text-right font-mono text-xs leading-snug">
                    {estimated ? (
                      <span
                        className="text-muted-foreground block truncate italic"
                        title={hu.timeline.estimatedTitle}
                      >
                        ≈ {hu.timeline.estimated}
                      </span>
                    ) : (
                      <span className="text-muted-foreground block truncate">
                        <span className="sr-only">{hu.timeline.born} </span>
                        {p.deathDate ? '* ' : ''}
                        {p.birthDate || hu.timeline.noBirth}
                      </span>
                    )}
                    {p.deathDate && (
                      <span className="block truncate">
                        <span className="sr-only">{hu.timeline.died} </span>† {p.deathDate}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelect(p.id)}
                    aria-current={p.id === selectedId || undefined}
                    className={cn(
                      'hover:bg-accent focus-visible:ring-ring relative flex items-center gap-3 border-l py-2 pl-4 text-left outline-none focus-visible:ring-2',
                      estimated && 'border-dashed',
                      p.id === selectedId && 'bg-accent',
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn('size-3 shrink-0 border', sexClass[p.sex], estimated && 'opacity-50')}
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-medium tracking-[-0.02em]">
                        {p.name || hu.tree.untitled}
                      </span>
                      <span className="text-muted-foreground block truncate font-mono text-[11px]">
                        {p.occupation}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </section>
    </div>
  )
}
