# TO DONE cloud setup

This app works with local JSON by default. For personal cross-device use, set up one Supabase table and start the server with Supabase credentials.

## 1. Create the table

Run this SQL in Supabase SQL Editor:

```sql
create table if not exists public.todone_state (
  id text primary key,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
```

## 2. Start with cloud storage

PowerShell:

```powershell
$env:SUPABASE_URL="https://YOUR_PROJECT.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY="YOUR_SERVICE_ROLE_KEY"
$env:TO_DONE_REGISTRY="admin"
$env:TO_DONE_PASSCODE="todone"
$env:TO_DONE_SESSION_SECRET="generate-a-long-random-string"
& "C:\Users\yuzu5\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" server.js
```

Open:

```text
http://localhost:4173
```

For another device on the same network, use:

```text
http://YOUR_PC_IP:4173
```

## Notes

- Keep `SUPABASE_SERVICE_ROLE_KEY` private. Do not put it in browser code.
- The first passcode is only used when `data/config.json` does not exist. After that, change it from File -> Security access.
- If Supabase is unavailable, the server falls back to `data/state.json`.
- For internet access through Vercel, use `INTERNET_DEPLOY.md`.
