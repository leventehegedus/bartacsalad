import { Handle, Position, type NodeProps } from '@xyflow/react'
import { memo } from 'react'
import { hu } from '@/content/hu'
import { NODE_H, NODE_W } from '@/lib/placement'
import { lifeText } from '@/lib/people'
import { cn } from '@/lib/utils'
import type { FlowNode } from '@/lib/flow'

const sexClass = {
  m: 'bg-sky-50 border-sky-400 dark:bg-sky-950 dark:border-sky-600',
  f: 'bg-rose-50 border-rose-300 dark:bg-rose-950 dark:border-rose-700',
  u: 'bg-neutral-100 border-neutral-400 dark:bg-neutral-800 dark:border-neutral-600',
} as const

type PersonProps = NodeProps & { data: Extract<FlowNode, { type: 'person' }>['data'] }

export const PersonNode = memo(function PersonNode({ data }: PersonProps) {
  const { person: p, dim, selected } = data
  const life = lifeText(p)
  return (
    <div
      style={{ width: NODE_W, height: NODE_H }}
      className={cn(
        'flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border-[1.5px] px-2 text-center text-xs',
        sexClass[p.sex],
        selected && 'border-primary border-4',
        dim && 'opacity-25',
      )}
      title={[p.name, life, p.occupation, p.note].filter(Boolean).join('\n')}
    >
      <Handle id="t" type="target" position={Position.Top} className="!invisible" />
      <Handle id="l" type="target" position={Position.Left} className="!invisible" />
      <Handle id="r" type="source" position={Position.Right} className="!invisible" />
      <div className="line-clamp-2 text-[13px] font-semibold">{p.name || hu.tree.untitled}</div>
      {life && <div>{life}</div>}
      {p.occupation && <div className="text-muted-foreground line-clamp-3 text-[11px]">{p.occupation}</div>}
    </div>
  )
})

type UnionProps = NodeProps & { data: Extract<FlowNode, { type: 'union' }>['data'] }

export const UnionNode = memo(function UnionNode({ data }: UnionProps) {
  return (
    <div className={cn('relative size-2 rounded-full bg-muted-foreground', data.dim && 'opacity-25')}>
      <Handle id="in" type="target" position={Position.Left} className="!invisible !size-0" />
      <Handle id="out" type="source" position={Position.Right} className="!invisible !size-0" />
      <Handle id="down" type="source" position={Position.Bottom} className="!invisible !size-0" />
      {data.date && (
        <span className="text-muted-foreground pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px]">
          {data.date.length > 24 ? `${data.date.slice(0, 23)}…` : data.date}
        </span>
      )}
    </div>
  )
})
