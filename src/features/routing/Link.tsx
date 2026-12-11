import type { ComponentProps } from 'react'
import { navigate } from './router'

/** A real link (new tab, copy address work) that navigates in-app on a plain click. */
export function Link({ to, onClick, ...props }: ComponentProps<'a'> & { to: string }) {
  return (
    <a
      href={to}
      {...props}
      onClick={(e) => {
        onClick?.(e)
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        navigate(to)
      }}
    />
  )
}
