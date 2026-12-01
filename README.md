# Food Vibes Expense Tracker

Standalone expense & income tracker (website + installable PWA). Users create their own account,
log expenses and income as **Cash**, **Card** or **Other**, and get reports (balance, income vs
expenses by method, daily/monthly chart, by category, CSV export, print/PDF).

## Database

Uses the same Supabase project as Food Vibes Finance, but everything lives in its own
`expense_tracker` schema. Migrations are in [supabase/](supabase/), applied in order
(`00002_income.sql` adds the `kind` column: `expense` or `income`).

**One shared ledger:** every account sees all entries (the Food Vibes books), each tagged with who
added it. Staff can edit or delete only their own entries; admins can add, edit and delete any entry.

**Admin** (`00004_admin_and_categories.sql`):
- There is no public sign-up. Admins create accounts (Admin → Accounts) with a temporary password;
  the person must choose their own password on first sign-in. Admins can reset passwords, make or
  remove admins, and disable accounts (entries are kept).
- Admins manage expense and income categories (Admin → Categories). Everyone picks from those lists.
  Deleting a category leaves its entries uncategorised. Older entries can be sorted with
  **Categorise** on the Transactions page (staff: own entries; admin: all).
- The first admin account is `admin`; its temporary password is in `admin-login.local` (gitignored).
- `00005_drop_legacy_functions.sql` removes the old free-text category functions; run it once the
  new frontend is deployed.

- Logins are separate: accounts are `expense_tracker.users` (bcrypt passwords), not Supabase Auth.
  Finance's `on_auth_user_created` trigger gives every Supabase Auth user a finance profile, so
  using Supabase Auth here would have given tracker users access to finance data.
- Tables have no API grants; the app only calls the schema's functions with its session token.
- The schema is exposed to the Data API by `ALTER ROLE authenticator SET pgrst.db_schemas`. Also add
  `expense_tracker` in the dashboard (Project Settings → Data API → Exposed schemas) so a later
  dashboard save doesn't drop it.
- No password reset by email: an admin resets it from Admin → Accounts.

## Run

```bash
npm install
npm run dev
```

`.env` holds `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (same values as finance's `*_NEW` keys).
Deploys to Vercel like finance (`vercel.json` included); set the two env vars there.
