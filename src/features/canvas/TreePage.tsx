import { ListOrdered, LogOut, Network, Undo2 } from 'lucide-react'
import { ReactFlowProvider } from '@xyflow/react'
import { useQuery } from '@tanstack/react-query'
import { useCallback, useMemo, useState } from 'react'
import { treeSchema } from '@shared/schemas'
import { Button } from '@/components/ui/button'
import { hu } from '@/content/hu'
import { cn } from '@/lib/utils'
import { EditProvider, SaveStatus, useEdit } from '@/features/edit/EditProvider'
import { ExportMenu } from '@/features/export/ExportMenu'
import { useLogout, useRole } from '@/features/auth/useSession'
import { UsersDialog } from '@/features/users/UsersDialog'
import { PersonPanel } from '@/features/person-panel/PersonPanel'
import { SearchBox } from '@/features/search/SearchBox'
import { api } from '@/lib/api'
import { familyLine, restrictTree } from '@/lib/lineage'
import { TimelineView } from '@/features/timeline/TimelineView'
import { goBack, navigate, usePath } from '@/features/routing/router'
import { StoryPage } from '@/features/stories/StoryPage'
import { nameLookup } from '@/lib/people'
import { HOME, parseRoute, routePath, type Route } from '@/lib/route'
import { TreeCanvas } from './TreeCanvas'
import { ThemeToggle } from './ThemeToggle'

export function TreePage() {
  return (
    <EditProvider canEdit={useRole() === 'admin'}>
      <TreeView />
    </EditProvider>
  )
}

function TreeView() {
  const { undo, canUndo, run, ops, canEdit } = useEdit()
  const tree = useQuery({ queryKey: ['tree'], queryFn: () => api('GET', '/tree', treeSchema) })
  const logout = useLogout()
  const path = usePath()
  const route = useMemo(() => parseRoute(path), [path])
  // The page under a story: the last view/person route, home when a story was opened directly.
  const [base, setBase] = useState<Route>(() => (route.storyId ? HOME : route))
  if (!route.storyId && routePath(route) !== routePath(base)) setBase(route)
  const { view, personId: selectedId } = base
  const go = useCallback((r: Partial<Route>) => navigate(routePath({ ...base, ...r, storyId: null })), [base])
  // Escape or a click on the canvas must not leave an open story page.
  const select = useCallback(
    (id: string | null) => {
      if (!route.storyId) go({ personId: id })
    },
    [route.storyId, go],
  )
  const setView = (v: Route['view']) => go({ view: v })
  const [focusTick, setFocusTick] = useState(0)
  // "Only this person's family": self, ancestors, descendants, siblings and their partners, in both views.
  const [lineOf, setLineOf] = useState<string | null>(null)
  const lineOwner = tree.data?.people.find((p) => p.id === lineOf)
  const line = useMemo(
    () => (tree.data && lineOwner ? familyLine(tree.data.unions, lineOwner.id) : null),
    [tree.data, lineOwner],
  )
  const shown = useMemo(
    () => (tree.data && line ? restrictTree(tree.data, line) : tree.data),
    [tree.data, line],
  )
  const pick = useCallback(
    (id: string) => {
      if (line && !line.has(id)) setLineOf(null) // someone outside the line: show everyone again
      go({ personId: id })
      setFocusTick((t) => t + 1)
    },
    [line, go],
  )
  const story = route.storyId ? tree.data?.stories.find((st) => st.id === route.storyId) : undefined
  const nameOf = useMemo(() => nameLookup(tree.data?.people ?? [], hu.tree.untitled), [tree.data])
  const closeStory = useCallback(
    () => goBack(routePath({ ...base, personId: base.personId ?? story?.personId ?? null })),
    [base, story],
  )

  return (
    <div className="flex h-svh flex-col">
      {/* every header control is h-8, the height of the search input */}
      <header className="dark bg-background [&_button[data-size]]:h-8 text-foreground flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 sm:h-16 sm:flex-nowrap sm:px-6 sm:py-0">
        <h1 className="mr-2 text-lg tracking-[-0.03em] uppercase">
          {hu.appNameLead} <span className="accent-word">{hu.appNameAccent}</span>
        </h1>
        <div className="order-last flex w-full items-center gap-2 sm:order-none sm:w-auto">
          <div role="group" aria-label={hu.view.label} className="flex shrink-0">
            {(
              [
                ['tree', Network, hu.view.tree],
                ['timeline', ListOrdered, hu.view.timeline],
              ] as const
            ).map(([v, Icon, label]) => (
              <Button
                key={v}
                variant={view === v ? 'default' : 'outline'}
                size="sm"
                // one segmented control: only the outer corners are rounded
                // a filled border keeps the active segment as tall as its outlined neighbour
                className={cn(
                  v === 'tree' ? 'rounded-r-none' : 'rounded-l-none border-l-0',
                  view === v && 'border-primary',
                )}
                aria-pressed={view === v}
                aria-label={label}
                title={label}
                onClick={() => setView(v)}
              >
                <Icon aria-hidden />
                <span className="hidden sm:inline">{label}</span>
              </Button>
            ))}
          </div>
          {tree.data && (
            <div className="min-w-0 flex-1">
              <SearchBox people={tree.data.people} onPick={pick} />
            </div>
          )}
        </div>
        <span className="ml-auto flex items-center gap-2">
          {canEdit && (
            <>
              <SaveStatus />
              <Button
                variant="outline"
                size="sm"
                disabled={!canUndo}
                onClick={undo}
                aria-label={hu.edit.undo}
                title={hu.edit.undo}
              >
                <Undo2 aria-hidden />
                <span className="hidden sm:inline">{hu.edit.undo}</span>
              </Button>
            </>
          )}
          {tree.data && <ExportMenu tree={tree.data} />}
          {canEdit && <UsersDialog />}
        </span>
        <ThemeToggle />
        <Button
          variant="outline"
          size="sm"
          onClick={() => logout.mutate()}
          aria-label={hu.logout}
          title={hu.logout}
        >
          <LogOut aria-hidden />
          <span className="hidden sm:inline">{hu.logout}</span>
        </Button>
      </header>
      {line && lineOwner && (
        <div className="bg-muted flex items-center gap-3 border-b px-3 py-2 sm:px-6">
          <span className="label-mono text-muted-foreground hidden sm:inline">{hu.lineage.label}</span>
          <span className="min-w-0 truncate font-medium">
            {lineOwner.name || hu.tree.untitled}
            <span className="text-muted-foreground font-mono text-xs">
              {' '}
              · {line.size} {hu.lineage.people}
            </span>
          </span>
          <Button variant="outline" size="sm" className="ml-auto shrink-0" onClick={() => setLineOf(null)}>
            {hu.lineage.clear}
          </Button>
        </div>
      )}
      <main className="relative min-h-0 flex-1 overflow-hidden">
        {tree.isPending && <p className="p-4">{hu.loading}</p>}
        {tree.isError && (
          <div role="alert" className="flex flex-col items-start gap-2 p-4">
            <p>{hu.tree.loadError}</p>
            <Button onClick={() => void tree.refetch()}>{hu.retry}</Button>
          </div>
        )}
        {tree.data && tree.data.people.length === 0 && (
          <div className="flex flex-col items-start gap-2 p-4">
            <p>{hu.tree.empty}</p>
            {canEdit && (
              <Button
                onClick={async () => {
                  const id = await run(async () => {
                    const r = await ops.createPerson({ name: hu.panel.newPersonName, x: 0, y: 0 })
                    return { result: r.id, undo: r.undo }
                  })
                  if (id) pick(id)
                }}
              >
                {hu.edit.newPerson}
              </Button>
            )}
          </div>
        )}
        {tree.data && shown && tree.data.people.length > 0 && (
          <ReactFlowProvider>
            {view === 'tree' ? (
              <TreeCanvas
                key={lineOf ?? 'all'} // remount to fit the view to what is shown
                tree={shown}
                allPeople={tree.data.people}
                selectedId={selectedId}
                onSelect={select}
                focusTick={focusTick}
                onNewPerson={pick}
              />
            ) : (
              <TimelineView
                people={tree.data.people}
                unions={tree.data.unions}
                stories={tree.data.stories}
                photos={tree.data.photos}
                only={line}
                selectedId={selectedId}
                onSelect={select}
              />
            )}
            {selectedId && (
              <PersonPanel
                tree={tree.data}
                personId={selectedId}
                onSelect={(id) => (id ? pick(id) : select(null))}
                onClose={() => select(null)}
                lineActive={lineOf === selectedId}
                onShowLine={() => setLineOf(selectedId)}
              />
            )}
          </ReactFlowProvider>
        )}
      </main>
      {route.storyId && tree.data && (
        <StoryPage
          story={story}
          ctx={{
            people: tree.data.people,
            photos: tree.data.photos,
            stories: tree.data.stories,
            nameOf,
            onSelect: pick,
          }}
          onClose={closeStory}
        />
      )}
    </div>
  )
}
