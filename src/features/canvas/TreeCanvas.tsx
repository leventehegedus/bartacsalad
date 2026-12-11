import { Background, Controls, MiniMap, ReactFlow, useReactFlow } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Lasso } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { Person, Tree } from '@shared/schemas'
import { hu } from '@/content/hu'
import { buildFlow, dragFlow } from '@/lib/flow'
import { lassoPick } from '@/lib/lasso'
import { GRID, NODE_H, NODE_W, snapToFreeCells, type Point } from '@/lib/placement'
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
  // Multi-selection (Shift+click, Shift+drag a box, or the lasso); the open person is always part of it too.
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  // Live positions while dragging; dropped once the move is saved.
  const [drag, setDrag] = useState<ReadonlyMap<string, { x: number; y: number }> | null>(null)
  const [lasso, setLasso] = useState(false)
  const flow = useMemo(
    () => buildFlow(tree.people, tree.unions, selectedId, picked),
    [tree.people, tree.unions, selectedId, picked],
  )
  const { edges } = flow
  const nodes = useMemo(
    () => (drag ? dragFlow(flow.nodes, tree.people, tree.unions, drag) : flow.nodes),
    [flow.nodes, tree.people, tree.unions, drag],
  )
  const rf = useReactFlow()
  /** Grid-snapped positions for the cards being dragged, never covering a card that stays; null if no room. */
  const snap = (cards: { id: string; x: number; y: number }[]) => {
    const moving = new Set(cards.map((c) => c.id))
    const spots = snapToFreeCells(
      cards,
      allPeople.filter((p) => !moving.has(p.id)),
    )
    return spots && cards.map((c, i) => ({ id: c.id, x: spots[i]!.x, y: spots[i]!.y }))
  }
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
    const onKey = (e: KeyboardEvent) => {
      // an open dialog or menu handles its own Escape (and marks it handled): keep the panel open
      if (e.key !== 'Escape' || e.defaultPrevented) return
      onSelect(null)
      setPicked(new Set())
      setLasso(false)
    }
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
        elementsSelectable={canEdit}
        multiSelectionKeyCode="Shift"
        selectionKeyCode="Shift"
        onlyRenderVisibleElements
        proOptions={{ hideAttribution: true }}
        onNodesChange={(changes) => {
          const all = [...changes] // a Changeset is iterable, not an array
          const raw = all.flatMap((c) =>
            c.type === 'position' && c.position && c.dragging
              ? [{ id: c.id, x: c.position.x, y: c.position.y }]
              : [],
          )
          const snapped = snap(raw)
          if (snapped?.length)
            setDrag(
              (d) => new Map([...(d ?? []), ...snapped.map((m) => [m.id, { x: m.x, y: m.y }] as const)]),
            )
          const sel = all.filter((c) => c.type === 'select')
          if (sel.length)
            setPicked((p) => {
              const next = new Set(p)
              for (const c of sel)
                if (c.selected) next.add(c.id)
                else next.delete(c.id)
              return next
            })
        }}
        onNodeDragStop={(_, __, dragged) => {
          const moves = snap(
            dragged
              .filter((n) => n.type === 'person')
              .map((n) => ({ id: n.id, x: n.position.x, y: n.position.y })),
          )
          if (!moves) return setDrag(null) // no free room: the cards snap back
          void run(() => ops.movePeople(moves)).finally(() => setDrag(null))
        }}
        // Shift+click only changes the selection; a plain click opens the person.
        onNodeClick={(e, n) => n.type === 'person' && !e.shiftKey && onSelect(n.id)}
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
      {lasso && (
        <LassoLayer
          onDone={(points, additive) => {
            const outline = points.map((p) => rf.screenToFlowPosition(p))
            const ids = lassoPick(tree.people, outline, NODE_W, NODE_H)
            setPicked((p) => new Set([...(additive ? p : []), ...ids]))
            setLasso(false) // back to normal, so the picked cards can be dragged right away
          }}
        />
      )}
      <div className="absolute top-3 left-3 z-10 flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            onSelect(null)
            void rf.fitView({ duration: 300 })
          }}
        >
          {hu.tree.fit}
        </Button>
        {canEdit && (
          <>
            <Button
              variant="outline"
              size="sm"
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
              variant={lasso ? 'default' : 'outline'}
              size="sm"
              aria-pressed={lasso}
              title={hu.tree.lassoHint}
              onClick={() => setLasso((v) => !v)}
            >
              <Lasso aria-hidden />
              {hu.tree.lasso}
            </Button>
          </>
        )}
      </div>
    </div>
  )
}

/** Free-hand selection: drag to draw an outline; Shift while releasing adds to the selection. */
function LassoLayer({ onDone }: { onDone: (screenPoints: Point[], additive: boolean) => void }) {
  const [points, setPoints] = useState<Point[]>([])
  // Where the layer sits on screen, to draw the outline in its own coordinates.
  const [origin, setOrigin] = useState({ left: 0, top: 0 })
  return (
    <div
      className="absolute inset-0 z-[5] cursor-crosshair touch-none"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        setOrigin(e.currentTarget.getBoundingClientRect())
        setPoints([{ x: e.clientX, y: e.clientY }])
      }}
      onPointerMove={(e) => {
        if (points.length) setPoints((ps) => [...ps, { x: e.clientX, y: e.clientY }])
      }}
      onPointerUp={(e) => {
        onDone(points, e.shiftKey)
        setPoints([])
      }}
    >
      <svg className="pointer-events-none size-full" aria-hidden>
        <polygon
          points={points.map((p) => `${p.x - origin.left},${p.y - origin.top}`).join(' ')}
          className="fill-primary/10 stroke-primary"
          strokeWidth={1.5}
          strokeDasharray="5 4"
        />
      </svg>
    </div>
  )
}
