# Data

Tables: `person`, `field` (custom fields), `story` (title, description, date as year with optional month and day, per person), `story_person` (other people a story is about; it shows in their profile too), `union`, `union_partner` (1–2 per union), `union_child` (primary key `person_id`: one parent union per person), `photo` (optional `story_id`: uploaded to a story, deleted with it), `photo_person` (people shown in a photo; it appears in their gallery too), `login_attempt`. Schema: `server/db/schema.ts`; migrations in `drizzle/`.

**Dates are free text** (`1944.06.05`, `197?.??.??`, `1975???`, `???`, `1994.07.16 - 2003.05.09`, `első házasság`). Stored exactly as typed. `src/lib/dates.ts` derives a sort year (unknown digits become 0) and never rejects input.

## Import format (`seed/family.json`)

```json
{
  "people": {
    "<id>": { "name": "", "birth": "", "death": "", "job": "", "note": "", "sex": "m", "x": 0, "y": 0 }
  },
  "unions": { "<id>": { "partners": ["<id>"], "date": "", "children": ["<id>"] } }
}
```

Mapping: `birth`→`birth_date`, `death`→`death_date`, `job`→`occupation`. `pnpm db:seed [--force]` imports in one transaction and refuses a non-empty database without `--force`.
