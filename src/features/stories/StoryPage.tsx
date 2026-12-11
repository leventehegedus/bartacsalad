import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import type { Photo, Story } from '@shared/schemas'
import { Button } from '@/components/ui/button'
import { hu } from '@/content/hu'
import type { PeopleCtx } from '../photos/PhotosTab'
import { StoryCard } from './StoriesTab'

/**
 * A story on its own page, drawn over the app so the tree or timeline underneath keeps its place.
 * Closing (button, Escape, browser back) returns to where the user was.
 */
export function StoryPage({
  story,
  ctx,
  onClose,
}: {
  story: Story | undefined
  ctx: PeopleCtx & { photos: Photo[] }
  onClose: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // an open photo viewer or dialog handles its own Escape
      if (e.key === 'Escape' && !e.defaultPrevented) onClose()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <section
      aria-label={story?.title ?? hu.stories.notFound}
      className="bg-background fixed inset-0 z-30 overflow-y-auto"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-10">
        <Button variant="outline" size="sm" className="self-start" onClick={onClose}>
          <ArrowLeft aria-hidden />
          {hu.stories.back}
        </Button>
        <div>
          {story ? (
            <StoryCard key={story.id} story={story} ctx={ctx} onDeleted={onClose} />
          ) : (
            <p role="alert">{hu.stories.notFound}</p>
          )}
        </div>
      </div>
    </section>
  )
}
