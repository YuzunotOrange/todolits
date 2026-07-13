# TO DONE internet deploy

You can use TO DONE from different networks by hosting this folder as a small Node.js web app and using Supabase for storage.

## Recommended personal setup

- App host: Vercel connected to a private GitHub repo
- Database: Supabase
- Runtime: Static `index.html` plus Vercel Functions in `api/`
- Build command: none

## Required environment variables

```text
TO_DONE_REGISTRY=admin
TO_DONE_PASSCODE=choose-a-temporary-first-passcode
TO_DONE_SESSION_SECRET=generate-a-long-random-string
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
```

`TO_DONE_PASSCODE` is only the first passcode. After signing in, change it from `File -> Security access`.

## Supabase table

Run this in Supabase SQL Editor:

```sql
create table if not exists public.todone_state (
  id text primary key,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
```

The app uses two rows:

- `id = default` for Daily, Ledger, and File data
- `id = config` for the hashed passcode config

## GitHub -> Vercel deploy flow

1. Push this folder to a private GitHub repo.
2. In Vercel, create a new project from that GitHub repo.
3. Set the root directory to this app folder if the repo has other files.
4. Framework preset: `Other`.
5. Build command: leave empty.
6. Output directory: leave empty.
7. Add the environment variables above in Vercel Project Settings.
8. Deploy.
9. Open the generated HTTPS URL.
10. Sign in and immediately change the passcode.

## Notes

- Keep `SUPABASE_SERVICE_ROLE_KEY` private. It must stay on the server only.
- Do not publish this as a static-only site; `/api/login`, `/api/state`, and `/api/passcode` need Vercel Functions.
- `data/` is ignored by Vercel and should not be used for cloud production data.
- For personal use, this is enough. For public users, add real user accounts and per-user rows.
