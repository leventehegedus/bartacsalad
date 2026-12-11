export type View = 'tree' | 'timeline'
/** What the address bar says: the view, the open person, or a story on its own page. */
export type Route = { view: View; personId: string | null; storyId: string | null }

export const HOME: Route = { view: 'tree', personId: null, storyId: null }

const decode = (s: string) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return null
  }
}

/** `/`, `/idovonal`, `/szemely/:id`, `/idovonal/szemely/:id`, `/tortenet/:id`; anything else is home. */
export function parseRoute(pathname: string): Route {
  const parts = pathname.split('/').filter(Boolean).map(decode)
  if (parts.some((p) => !p)) return HOME
  if (parts[0] === 'tortenet') return parts.length === 2 ? { ...HOME, storyId: parts[1]! } : HOME
  const view: View = parts[0] === 'idovonal' ? 'timeline' : 'tree'
  const rest = view === 'timeline' ? parts.slice(1) : parts
  if (rest.length === 0) return { ...HOME, view }
  if (rest.length === 2 && rest[0] === 'szemely') return { view, personId: rest[1]!, storyId: null }
  return HOME
}

export function routePath(r: Route): string {
  if (r.storyId) return `/tortenet/${encodeURIComponent(r.storyId)}`
  const view = r.view === 'timeline' ? '/idovonal' : ''
  return view + (r.personId ? `/szemely/${encodeURIComponent(r.personId)}` : '') || '/'
}

export const storyPath = (id: string) => routePath({ ...HOME, storyId: id })
