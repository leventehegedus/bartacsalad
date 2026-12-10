import { Handle, Position, type NodeProps } from '@xyflow/react'
import { memo } from 'react'
import { hu } from '@/content/hu'
import { NODE_H, NODE_W } from '@/lib/placement'
import { lifeText } from '@/lib/people'
import { photoUrl } from '@/lib/photos'
import { cn } from '@/lib/utils'
import type { FlowNode } from '@/lib/flow'

const sexClass = {
  m: 'bg-[#dfe8f1] border-[#7c9cc0] text-[#1b2a4a] dark:bg-[#1f3556] dark:border-[#5d7fa6] dark:text-[#f5f0e8]',
  f: 'bg-[#f6e1da] border-[#d4897d] text-[#1b2a4a] dark:bg-[#47282a] dark:border-[#b06e66] dark:text-[#f5f0e8]',
  u: 'bg-[#ece5d4] border-[#b3a98f] text-[#1b2a4a] dark:bg-[#2b3550] dark:border-[#6b7595] dark:text-[#f5f0e8]',
} as const

type PersonProps = NodeProps & { data: Extract<FlowNode, { type: 'person' }>['data'] }

export const PersonNode = memo(function PersonNode({ data }: PersonProps) {
  const { person: p, dim, selected } = data
  const life = lifeText(p)
  return (
    <div
      style={{ width: NODE_W, height: NODE_H }}
      className={cn(
        'flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border-[1.5px] px-2 text-center text-xs shadow-sm',
        sexClass[p.sex],
        selected && 'border-primary border-[3px] shadow-lg',
        dim && 'opacity-25',
      )}
      title={[p.name, life, p.occupation, p.note].filter(Boolean).join('\n')}
    >
      <Handle id="t" type="target" position={Position.Top} className="!invisible" />
      <Handle id="l" type="target" position={Position.Left} className="!invisible" />
      <Handle id="r" type="source" position={Position.Right} className="!invisible" />
      {p.profilePhotoId && (
        <img
          src={photoUrl(p.profilePhotoId, 'thumb')}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="size-10 shrink-0 rounded-full border object-cover"
        />
      )}
      <div className="line-clamp-2 font-serif text-[15px] leading-tight">{p.name || hu.tree.untitled}</div>
      {life && <div>{life}</div>}
      {p.occupation && (
        <div
          className={
            p.profilePhotoId ? 'line-clamp-1 text-[11px] opacity-75' : 'line-clamp-3 text-[11px] opacity-75'
          }
        >
          {p.occupation}
        </div>
      )}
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
