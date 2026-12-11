import {
  index,
  integer,
  pgTable,
  primaryKey,
  real,
  serial,
  text,
  timestamp,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core'

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}

export const person = pgTable('person', {
  id: text('id').primaryKey(),
  name: text('name').notNull().default(''),
  sex: text('sex', { enum: ['m', 'f', 'u'] })
    .notNull()
    .default('u'),
  birthDate: text('birth_date').notNull().default(''),
  birthPlace: text('birth_place').notNull().default(''),
  deathDate: text('death_date').notNull().default(''),
  deathPlace: text('death_place').notNull().default(''),
  occupation: text('occupation').notNull().default(''),
  note: text('note').notNull().default(''),
  x: real('x').notNull().default(0),
  y: real('y').notNull().default(0),
  profilePhotoId: text('profile_photo_id').references((): AnyPgColumn => photo.id, { onDelete: 'set null' }),
  version: integer('version').notNull().default(1),
  ...timestamps,
})

export const field = pgTable(
  'field',
  {
    id: text('id').primaryKey(),
    personId: text('person_id')
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    value: text('value').notNull().default(''),
    position: integer('position').notNull().default(0),
  },
  (t) => [index('field_person_idx').on(t.personId)],
)

export const union = pgTable('union', {
  id: text('id').primaryKey(),
  dateText: text('date_text').notNull().default(''),
  version: integer('version').notNull().default(1),
})

export const unionPartner = pgTable(
  'union_partner',
  {
    unionId: text('union_id')
      .notNull()
      .references(() => union.id, { onDelete: 'cascade' }),
    personId: text('person_id')
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.unionId, t.personId] }), index('union_partner_person_idx').on(t.personId)],
)

// person_id is the primary key: a person is a child of at most one union.
export const unionChild = pgTable(
  'union_child',
  {
    personId: text('person_id')
      .primaryKey()
      .references(() => person.id, { onDelete: 'cascade' }),
    unionId: text('union_id')
      .notNull()
      .references(() => union.id, { onDelete: 'cascade' }),
  },
  (t) => [index('union_child_union_idx').on(t.unionId)],
)

export const photo = pgTable(
  'photo',
  {
    id: text('id').primaryKey(),
    personId: text('person_id')
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
    // Set when the photo was uploaded to a story; deleting the story deletes the photo.
    storyId: text('story_id').references((): AnyPgColumn => story.id, { onDelete: 'cascade' }),
    blobPath: text('blob_path').notNull(),
    thumbPath: text('thumb_path').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    year: integer('year'),
    description: text('description').notNull().default(''),
    position: integer('position').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('photo_person_idx').on(t.personId)],
)

// Free-text stories about a person, each with an optional year.
export const story = pgTable(
  'story',
  {
    id: text('id').primaryKey(),
    personId: text('person_id')
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
    title: text('title').notNull().default(''),
    // Date: a year, optionally with month, or with month and day.
    year: integer('year'),
    month: integer('month'),
    day: integer('day'),
    /** The description. */
    text: text('text').notNull(),
    ...timestamps,
  },
  (t) => [index('story_person_idx').on(t.personId)],
)

// Other family members a story is about; it shows up in their profile too.
export const storyPerson = pgTable(
  'story_person',
  {
    storyId: text('story_id')
      .notNull()
      .references(() => story.id, { onDelete: 'cascade' }),
    personId: text('person_id')
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.storyId, t.personId] }), index('story_person_person_idx').on(t.personId)],
)

// People shown in a photo; it appears in their gallery too.
export const photoPerson = pgTable(
  'photo_person',
  {
    photoId: text('photo_id')
      .notNull()
      .references(() => photo.id, { onDelete: 'cascade' }),
    personId: text('person_id')
      .notNull()
      .references(() => person.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.photoId, t.personId] }), index('photo_person_person_idx').on(t.personId)],
)

export const loginAttempt = pgTable(
  'login_attempt',
  {
    id: serial('id').primaryKey(),
    ip: text('ip').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('login_attempt_ip_idx').on(t.ip, t.at)],
)

// Personal accounts. Viewers may also use the shared login (AUTH_USER); editing needs an admin account.
// password_hash is null until the invite is accepted; only a hash of the invite token is stored.
export const appUser = pgTable('app_user', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  role: text('role', { enum: ['admin', 'viewer'] })
    .notNull()
    .default('viewer'),
  passwordHash: text('password_hash'),
  inviteHash: text('invite_hash').unique(),
  inviteExpiresAt: timestamp('invite_expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})
