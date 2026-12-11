import { BaseEdge, Handle, Position, type EdgeProps, type NodeProps } from '@xyflow/react'
import { memo } from 'react'
import { hu } from '@/content/hu'
import { childPath, partnerPath } from '@/lib/connectors'
import { NODE_H, NODE_W } from '@/lib/placement'
import { lifeText } from '@/lib/people'
import { photoUrl } from '@/lib/photos'
import { cn } from '@/lib/utils'
import type { FlowNode } from '@/lib/flow'
import { sexClass } from './sexClass'

type PersonProps = NodeProps & { data: Extract<FlowNode, { type: 'person' }>['data'] }

export const PersonNode = memo(function PersonNode({ data }: PersonProps) {
  const { person: p, dim, selected } = data
  const life = lifeText(p)
  const places = lifeText({ birthDate: p.birthPlace, deathDate: p.deathPlace })
  // photo + places + 2-line name: tighten so the card still fits NODE_H
  const compact = !!p.profilePhotoId && !!places
  return (
    <div
      style={{ width: NODE_W, height: NODE_H }}
      className={cn(
        'flex cursor-pointer flex-col items-center justify-center rounded-ui border px-2 text-center text-xs',
        compact ? 'gap-0.5' : 'gap-1',
        sexClass[p.sex],
        selected && 'outline-foreground outline-[3px] outline-offset-2',
        dim && 'opacity-25',
      )}
      title={[p.name, life, places, p.occupation, p.note].filter(Boolean).join('\n')}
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
          className={cn('shrink-0 border object-cover', compact ? 'size-8' : 'size-10')}
        />
      )}
      <div className="line-clamp-2 text-[15px] leading-tight font-medium tracking-[-0.02em]">
        {p.name || hu.tree.untitled}
      </div>
      {life && <div className="font-mono text-[10.5px]">{life}</div>}
      {places && <div className="line-clamp-1 text-[11px]">{places}</div>}
      {p.occupation && (
        <div
          className={cn(
            'text-[11px] opacity-75',
            p.profilePhotoId ? 'line-clamp-1' : places ? 'line-clamp-2' : 'line-clamp-3',
          )}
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

export const PartnerEdge = memo(function PartnerEdge({ sourceX, sourceY, targetX, targetY }: EdgeProps) {
  return <BaseEdge path={partnerPath({ x: sourceX, y: sourceY }, { x: targetX, y: targetY })} />
})

export const ChildEdge = memo(function ChildEdge({ sourceX, sourceY, targetX, targetY }: EdgeProps) {
  return <BaseEdge path={childPath({ x: sourceX, y: sourceY }, { x: targetX, y: targetY })} />
})
