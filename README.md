# Food Vibes Expense Tracker

Standalone expense & income tracker (website + installable PWA). Users create their own account,
log expenses and income as **Cash**, **Card** or **Other**, and get reports (balance, income vs
expenses by method, daily/monthly chart, by category, CSV export, print/PDF).

## Database

Uses the same Supabase project as Food Vibes Finance, but everything lives in its own
`expense_tracker` schema. Migrations are in [supabase/](supabase/), applied in order
(`00002_income.sql` adds the `kind` column: `expense` or `income`).

**One shared ledger:** every account sees all entries (the Food Vibes books), each tagged with who
added it. Only the person who added an entry can edit or delete it (`00003_shared_ledger.sql`).

- Logins are separate: accounts are `expense_tracker.users` (bcrypt passwords), not Supabase Auth.
  Finance's `on_auth_user_created` trigger gives every Supabase Auth user a finance profile, so
  using Supabase Auth here would have given tracker users access to finance data.
- Tables have no API grants; the app only calls the schema's functions with its session token.
- The schema is exposed to the Data API by `ALTER ROLE authenticator SET pgrst.db_schemas`. Also add
  `expense_tracker` in the dashboard (Project Settings → Data API → Exposed schemas) so a later
  dashboard save doesn't drop it.
- No password reset by email. A forgotten password can be reset in SQL:
  `update expense_tracker.users set password_hash = extensions.crypt('NEW-PASSWORD', extensions.gen_salt('bf', 10)) where username = 'someone';`

## Run

```bash
npm install
npm run dev
```

`.env` holds `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (same values as finance's `*_NEW` keys).
Deploys to Vercel like finance (`vercel.json` included); set the two env vars there.
