-- Run after the admin/categories frontend is deployed: removes the old free-text category functions
-- that 00004 kept so the previous frontend kept working during the deploy.

BEGIN;
DROP FUNCTION expense_tracker.save_expense(text, uuid, text, numeric, text, text, text, date);
DROP FUNCTION expense_tracker.list_categories(text, text);
COMMIT;

NOTIFY pgrst, 'reload schema';
