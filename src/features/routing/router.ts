import { useSyncExternalStore } from 'react'

const subscribe = (cb: () => void) => {
  addEventListener('popstate', cb)
  return () => removeEventListener('popstate', cb)
}

/** The current pathname; re-renders on back/forward and on `navigate`. */
export const usePath = () => useSyncExternalStore(subscribe, () => location.pathname)

/** In-app entries are marked so closing a page knows whether "back" stays in the app. */
export function navigate(path: string, { replace = false } = {}) {
  if (path === location.pathname) return
  history[replace ? 'replaceState' : 'pushState']({ inApp: true }, '', path)
  dispatchEvent(new PopStateEvent('popstate'))
}

/** Back to where the user came from; to `fallback` when the page was opened directly. */
export function goBack(fallback: string) {
  if ((history.state as { inApp?: boolean } | null)?.inApp) history.back()
  else navigate(fallback, { replace: true })
}
