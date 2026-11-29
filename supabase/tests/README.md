# Database checks

`npm run test:db` creates a throwaway local PostgreSQL database, adds a tiny stand-in
for Supabase's login system (`supabase_shim.sql`), applies every migration in
`supabase/migrations/`, then runs each `*.test.sql` file. The checks cover defaults,
triggers, value limits and Row Level Security (one user can never see or change
another user's data). Any failed check stops the run with an `ERROR` line.

Needs PostgreSQL 16+ installed locally.
