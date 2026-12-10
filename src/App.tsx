import { hu } from '@/content/hu'
import { LoginPage } from '@/features/auth/LoginPage'
import { useSession } from '@/features/auth/useSession'
import { TreePage } from '@/features/canvas/TreePage'

export default function App() {
  const session = useSession()
  if (session.isPending) return <p className="p-4">{hu.loading}</p>
  if (session.isError)
    return (
      <p role="alert" className="p-4">
        {hu.tree.loadError}
      </p>
    )
  return session.data ? <TreePage /> : <LoginPage />
}
