import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import type { z } from 'zod'
import { fieldsInput, personCreateInput, type Field, type Person, type Union } from '@shared/schemas'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { hu } from '@/content/hu'
import { noteLinks } from '@/lib/people'
import { useEdit } from '../edit/EditProvider'
import type { PersonPatchValues } from '../edit/ops'

const formSchema = personCreateInput.omit({ x: true, y: true, profilePhotoId: true })
type PersonForm = z.infer<typeof formSchema>
const pick = (p: Person): Required<PersonForm> => ({
  name: p.name,
  sex: p.sex,
  birthDate: p.birthDate,
  birthPlace: p.birthPlace,
  deathDate: p.deathDate,
  deathPlace: p.deathPlace,
  occupation: p.occupation,
  note: p.note,
})

function TextField({
  id,
  label,
  ...rest
}: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} {...rest} />
    </div>
  )
}

function PersonForm({ person }: { person: Person }) {
  const { run, ops } = useEdit()
  const form = useForm<PersonForm>({ resolver: zodResolver(formSchema), defaultValues: pick(person) })
  const { register, handleSubmit, reset, formState } = form
  useEffect(() => reset(pick(person), { keepDirtyValues: true }), [person, reset])
  const submit = handleSubmit(async (values) => {
    const dirty = formState.dirtyFields
    const patch = Object.fromEntries(
      Object.keys(dirty).map((k) => [k, values[k as keyof PersonForm]]),
    ) as PersonPatchValues
    if (!Object.keys(patch).length) return
    const undo = await run(() => ops.patchPerson(person.id, patch))
    void undo
    reset(values)
  })
  const links = noteLinks(person.note)
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <TextField id="f-name" label={hu.panel.name} {...register('name')} />
      <TextField id="f-birth" label={hu.panel.birth} {...register('birthDate')} />
      <TextField id="f-birthp" label={hu.panel.birthPlace} {...register('birthPlace')} />
      <TextField id="f-death" label={hu.panel.death} {...register('deathDate')} />
      <TextField id="f-deathp" label={hu.panel.deathPlace} {...register('deathPlace')} />
      <TextField id="f-job" label={hu.panel.job} {...register('occupation')} />
      <div className="flex flex-col gap-1">
        <Label htmlFor="f-sex">{hu.panel.sex}</Label>
        <select
          id="f-sex"
          className="border-input bg-background h-10 rounded-none border px-2 text-sm"
          {...register('sex')}
        >
          {(['m', 'f', 'u'] as const).map((s) => (
            <option key={s} value={s}>
              {hu.panel.sexLabels[s]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="f-note">{hu.panel.note}</Label>
        <Textarea id="f-note" rows={3} {...register('note')} />
        {links.map((u) => (
          <a
            key={u}
            href={u}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary text-xs break-all underline"
          >
            {u}
          </a>
        ))}
      </div>
      {Object.keys(formState.errors).length > 0 && (
        <p role="alert" className="text-destructive text-sm">
          {hu.edit.failed}
        </p>
      )}
      <Button type="submit" disabled={!formState.isDirty}>
        {hu.panel.save}
      </Button>
    </form>
  )
}

type FieldsForm = z.infer<typeof fieldsInput>

function FieldsEditor({ person, fields }: { person: Person; fields: Field[] }) {
  const { run, ops } = useEdit()
  const initial = fields.map(({ label, value }) => ({ label, value }))
  const form = useForm<Pick<FieldsForm, 'fields'>>({
    resolver: zodResolver(fieldsInput.pick({ fields: true })),
    defaultValues: { fields: initial },
  })
  const { control, register, handleSubmit, reset, formState } = form
  const arr = useFieldArray({ control, name: 'fields' })
  const sig = JSON.stringify(initial)
  useEffect(
    () => reset({ fields: JSON.parse(sig) as typeof initial }, { keepDirtyValues: true }),
    [sig, reset],
  )
  const submit = handleSubmit(async (v) => {
    await run(() => ops.setFields(person.id, v.fields))
    reset(v)
  })
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <h3 className="label-mono text-muted-foreground border-b pb-1">{hu.panel.customFields}</h3>
      {arr.fields.map((f, i) => (
        <div key={f.id} className="flex flex-col gap-1 border border-dashed p-2">
          <Input
            aria-label={hu.panel.fieldLabel}
            placeholder={hu.panel.fieldLabel}
            {...register(`fields.${i}.label`)}
          />
          <Input
            aria-label={hu.panel.fieldValue}
            placeholder={hu.panel.fieldValue}
            {...register(`fields.${i}.value`)}
          />
          <div className="flex gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={i === 0}
              onClick={() => arr.move(i, i - 1)}
            >
              {hu.panel.moveUp}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={i === arr.fields.length - 1}
              onClick={() => arr.move(i, i + 1)}
            >
              {hu.panel.moveDown}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => arr.remove(i)}>
              {hu.panel.removeField}
            </Button>
          </div>
        </div>
      ))}
      {formState.errors.fields && (
        <p role="alert" className="text-destructive text-sm">
          {hu.edit.failed}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => arr.append({ label: '', value: '' })}
        >
          {hu.panel.addField}
        </Button>
        <Button type="submit" size="sm" disabled={!formState.isDirty}>
          {hu.panel.save}
        </Button>
      </div>
    </form>
  )
}

function UnionDate({ union, otherName }: { union: Union; otherName: string }) {
  const { run, ops } = useEdit()
  const [v, setV] = useState(union.dateText)
  const id = `u-${union.id}`
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{`${hu.panel.marriage}: ${otherName}`}</Label>
      <div className="flex gap-2">
        <Input id={id} value={v} onChange={(e) => setV(e.target.value)} />
        <Button
          type="button"
          size="sm"
          disabled={v === union.dateText}
          onClick={() => void run(() => ops.setUnionDate(union.id, v))}
        >
          {hu.panel.save}
        </Button>
      </div>
    </div>
  )
}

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
  return (
    <div className="flex flex-col gap-5">
      <PersonForm person={person} />
      {unions.map((u) => {
        const other = u.partners.find((x) => x !== person.id)
        return other ? <UnionDate key={`${u.id}:${u.dateText}`} union={u} otherName={nameOf(other)} /> : null
      })}
      <FieldsEditor key={person.id} person={person} fields={fields} />
    </div>
  )
}
