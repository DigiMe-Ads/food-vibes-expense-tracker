-- One shared Food Vibes ledger: every signed-in user sees every entry, with who added it.
-- Editing and deleting stay limited to the entry's author (save_expense/delete_expense already
-- filter on user_id = the caller, so they are unchanged).

BEGIN;

-- list_expenses now returns everyone's entries plus the author's name and whether it's the caller's.
DROP FUNCTION expense_tracker.list_expenses(text, date, date);

CREATE FUNCTION expense_tracker.list_expenses(p_token text, p_from date, p_to date)
  RETURNS TABLE (
    id uuid, kind text, amount numeric, method text, description text, category text,
    spent_on date, created_at timestamptz, added_by text, mine boolean)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = expense_tracker AS $$
DECLARE v_user uuid := _user_for(p_token);
BEGIN
  RETURN QUERY
  SELECT e.id, e.kind, e.amount, e.method, e.description, e.category,
         e.spent_on, e.created_at, u.display_name, e.user_id = v_user
    FROM expenses e JOIN users u ON u.id = e.user_id
   WHERE e.spent_on BETWEEN p_from AND p_to
   ORDER BY e.spent_on DESC, e.created_at DESC;
END $$;

-- Category suggestions come from the whole ledger.
CREATE OR REPLACE FUNCTION expense_tracker.list_categories(p_token text, p_kind text) RETURNS SETOF text
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = expense_tracker AS $$
BEGIN
  PERFORM _user_for(p_token);
  RETURN QUERY
  SELECT category FROM expenses
   WHERE kind = p_kind AND category IS NOT NULL
   GROUP BY category ORDER BY count(*) DESC LIMIT 50;
END $$;

REVOKE ALL ON FUNCTION expense_tracker.list_expenses(text, date, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION expense_tracker.list_expenses(text, date, date) TO anon, authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
