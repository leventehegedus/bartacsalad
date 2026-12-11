import { Background, Controls, MiniMap, ReactFlow, useReactFlow } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useEffect, useMemo, useState } from 'react'
import type { Person, Tree } from '@shared/schemas'
import { hu } from '@/content/hu'
import { buildFlow } from '@/lib/flow'
import { GRID, NODE_H, NODE_W, snapToFreeCell } from '@/lib/placement'
import { PersonNode, UnionNode } from './nodes'
import { useEdit } from '../edit/EditProvider'
import { relativePosition } from '@/lib/placement'
import { Button } from '@/components/ui/button'

const nodeTypes = { person: PersonNode, union: UnionNode }

type Props = {
  tree: Tree
  /** Everyone, also people filtered out of `tree`, so new cards never land on a hidden one. */
  allPeople: Person[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  /** Increment to re-center on the selected person (search / panel links). */
  focusTick: number
  onNewPerson: (id: string) => void
}

export function TreeCanvas({ tree, allPeople, selectedId, onSelect, focusTick, onNewPerson }: Props) {
  const { run, ops } = useEdit()
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null)
  const people = useMemo(
    () =>
      drag ? tree.people.map((p) => (p.id === drag.id ? { ...p, x: drag.x, y: drag.y } : p)) : tree.people,
    [tree.people, drag],
  )
  const { nodes, edges } = useMemo(
    () => buildFlow(people, tree.unions, selectedId),
    [people, tree.unions, selectedId],
  )
  const rf = useReactFlow()
  /** Grid-snapped, overlap-free position for a card being dragged; null when nowhere is free. */
  const snap = (id: string, x: number, y: number) =>
    snapToFreeCell(
      { x, y },
      allPeople.filter((p) => p.id !== id),
    )
  const byId = useMemo(() => new Map<string, Person>(tree.people.map((p) => [p.id, p])), [tree.people])

  useEffect(() => {
    const p = selectedId ? byId.get(selectedId) : undefined
    if (p && focusTick > 0)
      void rf.setCenter(p.x + NODE_W / 2, p.y + NODE_H / 2, {
        zoom: Math.max(rf.getZoom(), 0.7),
        duration: 300,
      })
    // Only re-center when focusTick changes, not on every selection click.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTick])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onSelect(null)
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onSelect])

  return (
    <div
      className="relative size-full"
      role="region"
      aria-label={hu.tree.canvas}
      onKeyDown={(e) => {
        // Cards are focusable (Tab); Enter or Space opens the person, like a click.
        const id = (e.target as HTMLElement).closest('.react-flow__node-person')?.getAttribute('data-id')
        if (id && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          onSelect(id)
        }
      }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        minZoom={0.03}
        maxZoom={2.5}
        nodesConnectable={false}
        elementsSelectable={false}
        onlyRenderVisibleElements
        proOptions={{ hideAttribution: true }}
        onNodesChange={(changes) => {
          for (const c of changes)
            if (c.type === 'position' && c.position && c.dragging) {
              const s = snap(c.id, c.position.x, c.position.y)
              if (s) setDrag({ id: c.id, x: s.x, y: s.y })
            }
        }}
        onNodeDragStop={(_, n) => {
          const s = snap(n.id, n.position.x, n.position.y)
          setDrag(null)
          if (s) void run(() => ops.patchPerson(n.id, { x: s.x, y: s.y }))
        }}
        onNodeClick={(_, n) => n.type === 'person' && onSelect(n.id)}
        onPaneClick={() => onSelect(null)}
      >
        <Background gap={GRID} />
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          nodeColor={(n) => (n.type === 'union' ? 'transparent' : 'var(--muted-foreground)')}
        />
      </ReactFlow>
      <Button
        variant="outline"
        size="sm"
        className="absolute top-3 left-28 z-10"
        onClick={async () => {
          const c = rf.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 })
          const pos = relativePosition('partner', { x: c.x - 176, y: c.y }, allPeople)
          const id = await run(async () => {
            const r = await ops.createPerson({ name: hu.panel.newPersonName, ...pos })
            return { result: r.id, undo: r.undo }
          })
          if (id) onNewPerson(id)
        }}
      >
        {hu.edit.newPerson}
      </Button>
      <Button
        variant="outline"
        size="sm"
        className="absolute left-3 top-3 z-10"
        onClick={() => {
          onSelect(null)
          void rf.fitView({ duration: 300 })
        }}
      >
        {hu.tree.fit}
      </Button>
    </div>
  )
}
