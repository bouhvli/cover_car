# Fabric scrap monitoring

Web app to record and analyse non-OK (NOK) fabric, in linear metres. French, English and Spanish, desktop and phone.

Vite + React + TypeScript, one API function on Vercel, Neon Postgres.

## Run it

Needs Node 22 or later.

```
npm install
npm run dev          # uses the database in .env (Neon)
npm run dev:local    # uses a private local database, safe for trying things out
```

| Command | What it does |
|---|---|
| `npm run db:setup` | Creates the tables, the first account and the AUDI 310 data. Safe to run again: it never overwrites. |
| `npm test` | API and calculation tests, on an in-memory database |
| `npm run typecheck` | Type checking |
| `npm run build` | Production build |

## Settings

Copy `.env.example` to `.env`. Never commit `.env`.

| Name | Use |
|---|---|
| `DATABASE_URL` | Neon connection string (the pooled one) |
| `SESSION_SECRET` | Signs the login cookie, 32 characters or more. Changing it signs everyone out. |
| `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` | First account. Only read by `db:setup` when there are no users. |

## Put it online (Vercel)

1. Import the project in Vercel. The Vite preset is detected.
2. Add `DATABASE_URL` and `SESSION_SECRET` under Settings > Environment Variables.
3. Deploy. In Vercel, choose a function region close to the database (Neon is in London, `lhr1`).

## Good to know

- **Percentages** are a fabric's share of total NOK, as in the original workbook. They are not a production scrap rate, because fabric consumption is not recorded.
- **Weeks** are ISO weeks, starting on Monday, as in the workbook.
- **Nothing is erased.** Deleted rows are hidden and can be restored from History.
- **Messages** ("À décider") come from fixed rules in `src/lib/insights.ts`. They show where to look, not the cause, because the reason for scrap is not recorded.
- **Previous period** compares the same number of days, so a year in progress is not measured against a full year.
- **Frozen reports** keep a copy of the numbers. Live reports follow the data.

## Where things are

| Path | Content |
|---|---|
| `src/pages` | One file per screen |
| `src/lib/stats.ts`, `dates.ts` | All calculations |
| `src/lib/insights.ts` | Messages, decisions and their thresholds |
| `src/index.css` | Theme: colours, corners, font |
| `src/components/ui` | shadcn/ui components. Add one with `npx shadcn@latest add <name>` |
| `src/components/common.tsx` | Pieces shared by the screens, built from those |
| `design/logo` | The logo as SVG files. `public/favicon.svg` is a copy of `app-icon.svg`; the app draws it in `Mark`, in `common.tsx` |
| `src/components/charts.tsx` | All charts, also drawn in the PDF and Excel files, so their colours are written there too |
| `src/lib/i18n.ts` | All texts, one line per string in the three languages |
| `src/lib/export.ts` | PDF and Excel files |
| `server/app.ts` | API routes |
| `server/audit.ts` | History and restore |
| `server/setup.ts` | Tables and starting data |
