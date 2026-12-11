import { z } from 'zod'

const str = (max: number) => z.string().max(max)
export const sexSchema = z.enum(['m', 'f', 'u'])

// ---- Inputs ----
export const loginInput = z.object({ user: str(200), password: str(500) })

// ---- Accounts ----
export const roleSchema = z.enum(['admin', 'viewer'])
export type Role = z.infer<typeof roleSchema>
export const PASSWORD_MIN = 10
/** Query parameter carrying the invite token in the link: /?meghivo=<token>. */
export const INVITE_PARAM = 'meghivo'
export const inviteInput = z.object({ email: z.string().trim().max(200).pipe(z.email()), role: roleSchema })
export const roleInput = z.object({ role: roleSchema })
export const acceptInviteInput = z.object({ token: str(200).min(1), password: str(500).min(PASSWORD_MIN) })
export const sessionSchema = z.object({ user: z.string(), role: roleSchema })
export const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: roleSchema,
  /** Invited, password not set yet. */
  pending: z.boolean(),
})
export const usersSchema = z.array(userSchema)
/** `link` is only returned when no email could be sent (no mail service configured). */
export const inviteResult = z.object({ user: userSchema, sent: z.boolean(), link: z.string().optional() })

const personFields = {
  name: str(200),
  sex: sexSchema,
  birthDate: str(100),
  birthPlace: str(200),
  deathDate: str(100),
  deathPlace: str(200),
  occupation: str(200),
  note: str(10_000),
  x: z.number().finite(),
  y: z.number().finite(),
  profilePhotoId: z.string().nullable(),
}
export const personCreateInput = z.object(personFields).partial()
export const personPatchInput = z.object(personFields).partial().extend({ version: z.int() })

export const fieldsInput = z.object({
  version: z.int(),
  fields: z.array(z.object({ id: str(100).optional(), label: str(200).min(1), value: str(5_000) })).max(100),
})

export const unionCreateInput = z.object({
  partners: z.array(z.string()).min(1).max(2),
  children: z.array(z.string()).default([]),
  dateText: str(200).default(''),
})
export const unionPatchInput = z.object({ dateText: str(200), version: z.int() })
export const relativeType = z.enum(['father', 'mother', 'sibling', 'partner', 'child'])
/** Add a new person (`person`, optional) or link an existing one (`existingId`) as a relative of the anchor. */
export const relativeInput = z
  .object({
    type: relativeType,
    unionId: z.string().optional(),
    existingId: z.string().optional(),
    person: personCreateInput.optional(),
  })
  .refine((v) => !(v.existingId && v.person), 'give either existingId or person')
export const relativeResult = z.object({
  personId: z.string(),
  unionId: z.string(),
  createdPerson: z.boolean(),
  createdUnion: z.boolean(),
  /** Set when a single-parent union was folded into an existing couple; undo restores it. */
  mergedFrom: z
    .object({ partners: z.array(z.string()), children: z.array(z.string()), dateText: z.string() })
    .optional(),
})
export type RelativeType = z.infer<typeof relativeType>
export type RelativeResult = z.infer<typeof relativeResult>
export const personRefInput = z.object({ personId: z.string().min(1) })

export const photoRegisterInput = z.object({
  blobPath: str(500),
  thumbPath: str(500),
  width: z.int().positive().max(20_000),
  height: z.int().positive().max(20_000),
  year: z.int().min(1800).max(new Date().getFullYear()).nullable().default(null),
  description: str(2_000).default(''),
  /** The story the photo belongs to; it must be a story of the same person. */
  storyId: z.string().max(100).nullable().default(null),
})
/** Only the token-generation event is accepted; upload-completed callbacks are not used. */
export const uploadTokenInput = z.object({
  type: z.literal('blob.generate-client-token'),
  payload: z
    .object({
      pathname: str(500),
      clientPayload: z.string().max(500).nullable(),
      multipart: z.boolean(),
    })
    .loose(),
})
export const photoPatchInput = z.object({
  year: z.int().min(1800).max(new Date().getFullYear()).nullable().optional(),
  description: str(2_000).optional(),
  position: z.int().min(0).optional(),
  /** Other people in the photo (the owner is ignored here). */
  people: z.array(str(100)).max(50).optional(),
})

const yearInput = z.int().min(1800).max(new Date().getFullYear()).nullable()
/** A day needs a month, a month needs a year, and the date must exist (no 02.30). */
export function validStoryDate(year: number | null, month: number | null, day: number | null) {
  if (month !== null && year === null) return false
  if (day !== null && month === null) return false
  if (day === null || year === null || month === null) return true
  return new Date(Date.UTC(year, month - 1, day)).getUTCDate() === day
}
const storyFields = {
  title: str(300).trim().min(1),
  year: yearInput,
  month: z.int().min(1).max(12).nullable(),
  day: z.int().min(1).max(31).nullable(),
  text: str(20_000).trim(),
  /** Other people the story is about (the owner is ignored here). */
  people: z.array(str(100)).max(50),
}
export const storyInput = z
  .object({
    ...storyFields,
    year: storyFields.year.default(null),
    month: storyFields.month.default(null),
    day: storyFields.day.default(null),
    text: storyFields.text.default(''),
    people: storyFields.people.default([]),
  })
  .refine((v) => validStoryDate(v.year, v.month, v.day), 'invalid date')
/** The date (year, month, day) is changed as a whole: give all three or none. */
export const storyPatchInput = z
  .object(storyFields)
  .partial()
  .refine((v) => {
    const given = [v.year, v.month, v.day].filter((x) => x !== undefined).length
    return given === 0 || (given === 3 && validStoryDate(v.year!, v.month!, v.day!))
  }, 'give year, month and day together, as a valid date')

// ---- Outputs ----
export const personSchema = z.object({
  id: z.string(),
  name: z.string(),
  sex: sexSchema,
  birthDate: z.string(),
  birthPlace: z.string(),
  deathDate: z.string(),
  deathPlace: z.string(),
  occupation: z.string(),
  note: z.string(),
  x: z.number(),
  y: z.number(),
  profilePhotoId: z.string().nullable(),
  version: z.int(),
})
export const fieldSchema = z.object({
  id: z.string(),
  personId: z.string(),
  label: z.string(),
  value: z.string(),
  position: z.int(),
})
export const unionSchema = z.object({
  id: z.string(),
  dateText: z.string(),
  version: z.int(),
  partners: z.array(z.string()),
  children: z.array(z.string()),
})
export const photoSchema = z.object({
  id: z.string(),
  personId: z.string(),
  width: z.int(),
  height: z.int(),
  year: z.int().nullable(),
  description: z.string(),
  position: z.int(),
  storyId: z.string().nullable(),
  people: z.array(z.string()),
})
export const storySchema = z.object({
  id: z.string(),
  personId: z.string(),
  title: z.string(),
  year: z.int().nullable(),
  month: z.int().nullable(),
  day: z.int().nullable(),
  text: z.string(),
  people: z.array(z.string()),
})
export const treeSchema = z.object({
  people: z.array(personSchema),
  fields: z.array(fieldSchema),
  unions: z.array(unionSchema),
  photos: z.array(photoSchema),
  stories: z.array(storySchema),
})

export type Person = z.infer<typeof personSchema>
export type Field = z.infer<typeof fieldSchema>
export type Union = z.infer<typeof unionSchema>
export type Photo = z.infer<typeof photoSchema>
export type Story = z.infer<typeof storySchema>
export type Tree = z.infer<typeof treeSchema>
export type PersonPatch = z.infer<typeof personPatchInput>

export type ApiErrorCode =
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'invalid'
  | 'rate_limited'
  | 'no_parents'
  | 'self'
  | 'cycle'
  | 'third_parent'
  | 'second_parent_union'
  | 'duplicate'
  | 'kin'
  | 'user_exists'
  | 'invite_invalid'
