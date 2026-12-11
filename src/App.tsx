import { useState } from 'react'
import { INVITE_PARAM } from '@shared/schemas'
import { hu } from '@/content/hu'
import { InvitePage, LoginPage } from '@/features/auth/LoginPage'
import { useSession } from '@/features/auth/useSession'
import { TreePage } from '@/features/canvas/TreePage'

export default function App() {
  const session = useSession()
  const [invite, setInvite] = useState(() => new URLSearchParams(location.search).get(INVITE_PARAM))
  if (invite)
    return (
      <InvitePage
        token={invite}
        onDone={() => {
          history.replaceState(null, '', location.pathname) // the token is spent; keep it out of history
          setInvite(null)
        }}
      />
    )
  if (session.isPending) return <p className="p-4">{hu.loading}</p>
  if (session.isError)
    return (
      <p role="alert" className="p-4">
        {hu.tree.loadError}
      </p>
    )
  return session.data ? <TreePage /> : <LoginPage />
}
