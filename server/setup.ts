import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import type { Db } from './db.js'

const SCHEMA = `
create table if not exists users (
  id serial primary key,
  email text not null unique,
  name text not null,
  password_hash text not null,
  lang text not null default 'fr' check (lang in ('fr','en','es')),
  active boolean not null default true,
  token_version int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists projects (
  id serial primary key,
  name text not null,
  created_by int references users(id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index if not exists projects_name on projects (lower(name)) where deleted_at is null;

create table if not exists fabrics (
  id serial primary key,
  project_id int not null references projects(id),
  reference text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index if not exists fabrics_ref on fabrics (project_id, lower(reference)) where deleted_at is null;

create table if not exists entries (
  id serial primary key,
  project_id int not null references projects(id),
  date date not null,
  of_number text not null,
  fabric_id int not null references fabrics(id),
  qty numeric(12,3) not null check (qty >= 0),
  created_by int references users(id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists entries_project_date on entries (project_id, date) where deleted_at is null;

create table if not exists templates (
  id serial primary key,
  name text not null,
  blocks jsonb not null,
  shared boolean not null default true,
  owner_id int not null references users(id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists reports (
  id serial primary key,
  project_id int not null references projects(id),
  title text not null,
  date_from date not null,
  date_to date not null check (date_to >= date_from),
  blocks jsonb not null,
  shared boolean not null default true,
  frozen boolean not null default true,
  snapshot jsonb,
  snapshot_at timestamptz,
  owner_id int not null references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  user_id int references users(id),
  user_name text not null,
  project_id int references projects(id),
  entity text not null,
  entity_id int,
  action text not null,
  label text not null default '',
  before jsonb,
  after jsonb,
  restored_from bigint
);
create index if not exists audit_project on audit_log (project_id, id desc);

create table if not exists login_failures (
  key text not null,
  at timestamptz not null default now()
);
create index if not exists login_failures_key on login_failures (key, at);
`

// Taken as they are from AUDI310_Fabric_Scrap_Monitoring.xlsx
const FABRICS =
  'T00352 T00353 T00345 T00346 T00443 T00442 T00338 T00340 T00427 T00441 T00440 T00339 T00357 T00358 T00436 T00337 T00336 T00344 T00348 T00354 T00459 T00430 T00475 T00356'.split(' ')

const ENTRIES: [date: string, of: string, fabric: string, qty: number][] = [
  ['2027-01-04', '12', 'T00443', 3],
  ['2027-01-12', '13', 'T00340', 2],
  ['2027-01-14', '13', 'T00339', 2],
  ['2027-01-17', '13', 'T00340', 2],
  ['2027-01-17', '13', 'T00442', 2],
  ['2027-01-22', '13', 'T00440', 2],
  ['2027-01-15', '14', 'T00340', 15],
  ['2027-01-17', '13', 'T00345', 14],
  ['2027-01-22', '15', 'T00353', 9],
  ['2027-01-30', '12', 'T00443', 3],
  ['2027-02-12', '13', 'T00340', 2],
  ['2027-02-14', '13', 'T00339', 2],
  ['2027-02-17', '13', 'T00340', 2],
  ['2027-03-17', '13', 'T00442', 2],
  ['2027-03-22', '13', 'T00440', 2],
  ['2027-03-15', '14', 'T00340', 15],
  ['2027-03-17', '13', 'T00345', 14],
  ['2027-03-22', '15', 'T00353', 9],
]

export interface SetupResult {
  admin?: { email: string; password: string; generated: boolean }
  seeded: boolean
}

/** Creates the tables, then the first account and the Excel data if the database is empty. Safe to re-run. */
export async function setup(db: Db, env: Record<string, string | undefined>): Promise<SetupResult> {
  await db.exec(SCHEMA)
  return db.tx(async (q) => {
    const result: SetupResult = { seeded: false }

    const [{ n: users }] = await q.query(`select count(*)::int as n from users`)
    if (users === 0) {
      const email = (env.ADMIN_EMAIL || 'admin@example.com').trim().toLowerCase()
      const generated = !env.ADMIN_PASSWORD
      const password = env.ADMIN_PASSWORD || randomBytes(9).toString('base64url')
      if (password.length < 8) throw new Error('ADMIN_PASSWORD must have at least 8 characters')
      await q.query(`insert into users (email, name, password_hash) values ($1, $2, $3)`, [
        email,
        env.ADMIN_NAME || 'Admin',
        await bcrypt.hash(password, 11),
      ])
      result.admin = { email, password, generated }
    }

    const [{ n: projects }] = await q.query(`select count(*)::int as n from projects`)
    if (projects === 0) {
      const [{ id }] = await q.query(`insert into projects (name) values ('AUDI 310') returning id`)
      const ids = new Map<string, number>()
      for (const ref of FABRICS) {
        const [f] = await q.query(`insert into fabrics (project_id, reference) values ($1, $2) returning id`, [id, ref])
        ids.set(ref, f.id)
      }
      for (const [date, of, fabric, qty] of ENTRIES) {
        await q.query(
          `insert into entries (project_id, date, of_number, fabric_id, qty) values ($1, $2::text::date, $3, $4, $5)`,
          [id, date, of, ids.get(fabric), qty],
        )
      }
      await q.query(
        `insert into audit_log (user_name, project_id, entity, entity_id, action, label)
         values ('Excel import', $1, 'project', $1, 'import', 'AUDI 310')`,
        [id],
      )
      result.seeded = true
    }
    return result
  })
}
