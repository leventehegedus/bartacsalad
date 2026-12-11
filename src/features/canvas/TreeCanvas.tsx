import { Background, Controls, MiniMap, ReactFlow, useReactFlow } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useEffect, useMemo, useState } from 'react'
import type { Person, Tree } from '@shared/schemas'
import { hu } from '@/content/hu'
import { buildFlow, dragFlow } from '@/lib/flow'
import { NODE_H, NODE_W } from '@/lib/placement'
import { ChildEdge, PartnerEdge, PersonNode, UnionNode } from './nodes'
import { useEdit } from '../edit/EditProvider'
import { relativePosition } from '@/lib/placement'
import { Button } from '@/components/ui/button'

const nodeTypes = { person: PersonNode, union: UnionNode }
const edgeTypes = { partner: PartnerEdge, child: ChildEdge }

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
  const { run, ops, canEdit } = useEdit()
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null)
  const flow = useMemo(
    () => buildFlow(tree.people, tree.unions, selectedId),
    [tree.people, tree.unions, selectedId],
  )
  const { edges } = flow
  const nodes = useMemo(
    () => (drag ? dragFlow(flow.nodes, tree.people, tree.unions, drag) : flow.nodes),
    [flow.nodes, tree.people, tree.unions, drag],
  )
  const rf = useReactFlow()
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
        edgeTypes={edgeTypes}
        fitView
        minZoom={0.03}
        maxZoom={2.5}
        nodesConnectable={false}
        nodesDraggable={canEdit}
        elementsSelectable={false}
        onlyRenderVisibleElements
        proOptions={{ hideAttribution: true }}
        onNodesChange={(changes) => {
          for (const c of changes)
            if (c.type === 'position' && c.position && c.dragging)
              setDrag({ id: c.id, x: c.position.x, y: c.position.y })
        }}
        onNodeDragStop={(_, n) => {
          const x = Math.round(n.position.x)
          const y = Math.round(n.position.y)
          setDrag(null)
          void run(() => ops.patchPerson(n.id, { x, y }))
        }}
        onNodeClick={(_, n) => n.type === 'person' && onSelect(n.id)}
        onPaneClick={() => onSelect(null)}
      >
        <Background />
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          nodeColor={(n) => (n.type === 'union' ? 'transparent' : 'var(--muted-foreground)')}
        />
      </ReactFlow>
      {canEdit && (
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
      )}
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
