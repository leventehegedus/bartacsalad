import { cn } from 'cn'
import { Check, ChevronDown } from 'lucide-react'
import { Select as SelectPrimitive } from 'radix-ui'

export type SelectOption<V extends string> = { value: V; label: string }

/** Styled dropdown (not the browser's native one); looks like Input. Option values must be non-empty. */
function Select<V extends string>({
  value,
  onValueChange,
  options,
  id,
  className,
  disabled,
  autoFocus,
  'aria-label': ariaLabel,
}: {
  value: V
  onValueChange: (v: V) => void
  options: readonly SelectOption<V>[]
  id?: string
  className?: string
  disabled?: boolean
  autoFocus?: boolean
  'aria-label'?: string
}) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={(v) => onValueChange(v as V)} disabled={disabled}>
      <SelectPrimitive.Trigger
        id={id}
        aria-label={ariaLabel}
        autoFocus={autoFocus}
        data-slot="select-trigger"
        className={cn(
          'border-input rounded-ui flex h-8 min-w-0 items-center justify-between gap-2 border bg-transparent px-2.5 text-left text-base whitespace-nowrap transition-colors outline-none md:text-sm',
          'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:border-ring dark:bg-input/30',
          className,
        )}
      >
        <span className="truncate">
          <SelectPrimitive.Value />
        </span>
        <SelectPrimitive.Icon asChild>
          <ChevronDown aria-hidden className="text-muted-foreground size-4 shrink-0" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          className="bg-popover text-popover-foreground rounded-ui ring-foreground/10 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden border shadow-md ring-1 duration-100"
        >
          <SelectPrimitive.Viewport className="p-1">
            {options.map((o) => (
              <SelectPrimitive.Item
                key={o.value}
                value={o.value}
                className="rounded-ui data-highlighted:bg-accent data-highlighted:text-accent-foreground relative flex cursor-default items-center py-1.5 pr-8 pl-2 text-sm outline-none select-none data-disabled:opacity-50"
              >
                <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="absolute right-2 flex items-center">
                  <Check aria-hidden className="size-4" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  )
}

export { Select }
