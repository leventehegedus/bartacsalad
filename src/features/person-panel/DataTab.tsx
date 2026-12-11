import { Pencil, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { fieldsInput, personCreateInput, type Field, type Person, type Union } from '@shared/schemas'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { hu } from '@/content/hu'
import { noteLinks } from '@/lib/people'
import { useEdit } from '../edit/EditProvider'
import type { PersonPatchValues } from '../edit/ops'

type Kind = 'text' | 'textarea' | 'sex'
type Spec = { label: string; initial: string; kind?: Kind }

const SEXES = ['m', 'f', 'u'] as const

/** Person fields below the name, in display order; `filled` decides list row vs. "add" button. */
const STANDARD = [
  { key: 'birthDate', label: hu.panel.birth },
  { key: 'birthPlace', label: hu.panel.birthPlace },
  { key: 'deathDate', label: hu.panel.death },
  { key: 'deathPlace', label: hu.panel.deathPlace },
  { key: 'occupation', label: hu.panel.job },
  { key: 'sex', label: hu.panel.sex, kind: 'sex' },
  { key: 'note', label: hu.panel.note, kind: 'textarea' },
] as const satisfies readonly { key: keyof PersonPatchValues; label: string; kind?: Kind }[]
type StandardKey = (typeof STANDARD)[number]['key']
const filled = (p: Person, key: StandardKey) => (key === 'sex' ? p.sex !== 'u' : !!p[key].trim())

function Links({ note }: { note: string }) {
  return noteLinks(note).map((u) => (
    <a
      key={u}
      href={u}
      target="_blank"
      rel="noopener noreferrer"
      className="text-primary block text-xs break-all underline"
    >
      {u}
    </a>
  ))
}

/** Inline form for one or more values. Enter saves, Escape cancels. */
function Editor({
  specs,
  onSave,
  onClose,
  valid = () => true,
  children,
}: {
  specs: Spec[]
  onSave: (values: string[]) => Promise<unknown>
  onClose: () => void
  valid?: (values: string[]) => boolean
  children?: ReactNode
}) {
  const [values, setValues] = useState(specs.map((s) => s.initial))
  const [bad, setBad] = useState(false)
  const set = (i: number, v: string) => setValues((vs) => vs.map((x, j) => (j === i ? v : x)))
  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!valid(values)) return setBad(true)
        await onSave(values)
        onClose()
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation() // Escape on the canvas closes the whole panel
        onClose()
      }}
    >
      {specs.map((s, i) =>
        s.kind === 'textarea' ? (
          <Textarea
            key={s.label}
            aria-label={s.label}
            rows={3}
            autoFocus={i === 0}
            value={values[i]}
            onChange={(e) => set(i, e.target.value)}
          />
        ) : s.kind === 'sex' ? (
          <select
            key={s.label}
            aria-label={s.label}
            autoFocus={i === 0}
            className="border-input bg-background h-9 rounded-ui border px-2 text-sm"
            value={values[i]}
            onChange={(e) => set(i, e.target.value)}
          >
            {SEXES.map((x) => (
              <option key={x} value={x}>
                {hu.panel.sexLabels[x]}
              </option>
            ))}
          </select>
        ) : (
          <Input
            key={s.label}
            aria-label={s.label}
            placeholder={s.label}
            autoFocus={i === 0}
            value={values[i]}
            onChange={(e) => set(i, e.target.value)}
          />
        ),
      )}
      {bad && (
        <p role="alert" className="text-destructive text-sm">
          {hu.edit.failed}
        </p>
      )}
      <div className="flex flex-wrap gap-1">
        <Button type="submit" size="sm">
          {hu.panel.save}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          {hu.panel.cancel}
        </Button>
        {children}
      </div>
    </form>
  )
}

/** Label | value row; the pencil shows on hover (always on touch screens) and opens `editor` in place. */
function Row({
  label,
  children,
  editor,
  startOpen = false,
}: {
  label: string
  children: ReactNode
  editor: (close: () => void) => ReactNode
  startOpen?: boolean
}) {
  const { canEdit } = useEdit()
  const [open, setOpen] = useState(startOpen && canEdit)
  if (!canEdit)
    return (
      <div className="grid grid-cols-[8rem_1fr] gap-2 border-b pb-1">
        <dt className="text-muted-foreground">{label}</dt>
        <dd className="min-w-0 break-words">{children}</dd>
      </div>
    )
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-2 border-b pb-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="group relative min-w-0 pr-7 break-words">
        {open ? (
          editor(() => setOpen(false))
        ) : (
          <>
            {children}
            <button
              type="button"
              aria-label={`${hu.panel.edit}: ${label}`}
              title={hu.panel.edit}
              onClick={() => setOpen(true)}
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring pointer-fine:group-hover:opacity-100 pointer-fine:focus-visible:opacity-100 absolute top-0 right-0 p-1 outline-none focus-visible:ring-2 pointer-fine:opacity-0"
            >
              <Pencil className="size-3.5" aria-hidden />
            </button>
          </>
        )}
      </dd>
    </div>
  )
}

const formSchema = personCreateInput.omit({ x: true, y: true, profilePhotoId: true })
const validFor = (key: keyof typeof formSchema.shape) => (v: string[]) =>
  formSchema.shape[key].safeParse(v[0]).success
const validFields = (fields: { label: string; value: string }[]) =>
  fieldsInput.shape.fields.safeParse(fields).success

export function DataTab({
  person,
  fields,
  unions,
  nameOf,
}: {
  person: Person
  fields: Field[]
  unions: Union[]
  nameOf: (id: string) => string
}) {
  const { run, ops, canEdit } = useEdit()
  const [adding, setAdding] = useState<StandardKey | 'custom' | null>(null)
  const patch = (key: keyof PersonPatchValues, value: string) =>
    run(() => ops.patchPerson(person.id, { [key]: value } as PersonPatchValues))
  const pairs = fields.map(({ label, value }) => ({ label, value }))
  const saveFields = (next: typeof pairs) => run(() => ops.setFields(person.id, next))
  const move = (i: number, d: -1 | 1) => {
    const next = [...pairs]
    ;[next[i], next[i + d]] = [next[i + d]!, next[i]!]
    return saveFields(next)
  }
  const missing = STANDARD.filter((s) => !filled(person, s.key))
  const addingSpec = STANDARD.find((s) => s.key === adding)

  return (
    <div className="flex flex-col gap-5">
      <dl className="flex flex-col gap-2 text-sm">
        <Row
          label={hu.panel.name}
          // a just-created person opens with the name ready to type
          startOpen={person.name === hu.panel.newPersonName}
          editor={(close) => (
            <Editor
              specs={[{ label: hu.panel.name, initial: person.name }]}
              valid={validFor('name')}
              onSave={([v]) => patch('name', v!)}
              onClose={close}
            />
          )}
        >
          {person.name || hu.tree.untitled}
        </Row>
        {STANDARD.filter((s) => filled(person, s.key)).map((s) => (
          <Row
            key={s.key}
            label={s.label}
            editor={(close) => (
              <Editor
                specs={[{ label: s.label, initial: person[s.key], kind: 'kind' in s ? s.kind : undefined }]}
                valid={validFor(s.key)}
                onSave={([v]) => patch(s.key, v!)}
                onClose={close}
              />
            )}
          >
            {s.key === 'sex' ? (
              hu.panel.sexLabels[person.sex]
            ) : s.key === 'note' ? (
              <span className="whitespace-pre-wrap">
                {person.note}
                <Links note={person.note} />
              </span>
            ) : (
              person[s.key]
            )}
          </Row>
        ))}
        {unions.map((u) => {
          const other = u.partners.find((x) => x !== person.id)
          if (!other) return null
          const name = nameOf(other) || hu.tree.untitled
          const label = `${hu.panel.marriage}: ${name}`
          return (
            <Row
              key={u.id}
              label={hu.panel.marriage}
              editor={(close) => (
                <Editor
                  specs={[{ label, initial: u.dateText }]}
                  onSave={([v]) => run(() => ops.setUnionDate(u.id, v!))}
                  onClose={close}
                />
              )}
            >
              {u.dateText.trim() ? `${name} (${u.dateText})` : name}
            </Row>
          )
        })}
        {pairs.map((f, i) => (
          <Row
            key={`${i}:${f.label}`}
            label={f.label}
            editor={(close) => (
              <Editor
                specs={[
                  { label: hu.panel.fieldLabel, initial: f.label },
                  { label: hu.panel.fieldValue, initial: f.value },
                ]}
                valid={([label, value]) =>
                  validFields(pairs.map((x, j) => (j === i ? { label: label!, value: value! } : x)))
                }
                onSave={([label, value]) =>
                  saveFields(pairs.map((x, j) => (j === i ? { label: label!, value: value! } : x)))
                }
                onClose={close}
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={i === 0}
                  onClick={() => void move(i, -1)}
                >
                  {hu.panel.moveUp}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={i === pairs.length - 1}
                  onClick={() => void move(i, 1)}
                >
                  {hu.panel.moveDown}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void saveFields(pairs.filter((_, j) => j !== i))}
                >
                  {hu.panel.removeField}
                </Button>
              </Editor>
            )}
          >
            {f.value}
          </Row>
        ))}
      </dl>

      {canEdit && (
        <section className="flex flex-col gap-2">
          <h3 className="label-mono text-muted-foreground border-b pb-1">{hu.panel.addMore}</h3>
          {adding === 'custom' ? (
            <Editor
              specs={[
                { label: hu.panel.fieldLabel, initial: '' },
                { label: hu.panel.fieldValue, initial: '' },
              ]}
              valid={([label, value]) => validFields([...pairs, { label: label!, value: value! }])}
              onSave={([label, value]) => saveFields([...pairs, { label: label!, value: value! }])}
              onClose={() => setAdding(null)}
            />
          ) : addingSpec ? (
            <Editor
              specs={[
                {
                  label: addingSpec.label,
                  initial: addingSpec.key === 'sex' ? 'u' : '',
                  kind: 'kind' in addingSpec ? addingSpec.kind : undefined,
                },
              ]}
              valid={validFor(addingSpec.key)}
              onSave={([v]) => patch(addingSpec.key, v!)}
              onClose={() => setAdding(null)}
            />
          ) : (
            <div className="flex flex-wrap gap-1">
              {missing.map((s) => (
                <Button key={s.key} variant="outline" size="sm" onClick={() => setAdding(s.key)}>
                  <Plus aria-hidden />
                  {s.label}
                </Button>
              ))}
              <Button variant="outline" size="sm" onClick={() => setAdding('custom')}>
                <Plus aria-hidden />
                {hu.panel.addField}
              </Button>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
