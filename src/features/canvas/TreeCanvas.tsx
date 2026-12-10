import { Background, Controls, MiniMap, ReactFlow, useReactFlow } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useEffect, useMemo } from 'react'
import type { Person, Tree } from '@shared/schemas'
import { hu } from '@/content/hu'
import { buildFlow } from '@/lib/flow'
import { NODE_H, NODE_W } from '@/lib/placement'
import { PersonNode, UnionNode } from './nodes'
import { Button } from '@/components/ui/button'

const nodeTypes = { person: PersonNode, union: UnionNode }

type Props = {
  tree: Tree
  selectedId: string | null
  onSelect: (id: string | null) => void
  /** Increment to re-center on the selected person (search / panel links). */
  focusTick: number
}

export function TreeCanvas({ tree, selectedId, onSelect, focusTick }: Props) {
  const { nodes, edges } = useMemo(() => buildFlow(tree.people, tree.unions, selectedId), [tree, selectedId])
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
    <div className="relative size-full" aria-label={hu.tree.canvas}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        minZoom={0.03}
        maxZoom={2.5}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        onlyRenderVisibleElements
        proOptions={{ hideAttribution: true }}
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
