-- Income entries: the expenses table now holds both kinds of entry, told apart by `kind`.
-- Existing rows become 'expense'. save_expense gains a p_kind argument (old signature dropped).

BEGIN;

ALTER TABLE expense_tracker.expenses
  ADD COLUMN kind text NOT NULL DEFAULT 'expense' CHECK (kind IN ('expense', 'income'));

DROP FUNCTION expense_tracker.save_expense(text, uuid, numeric, text, text, text, date);

CREATE FUNCTION expense_tracker.save_expense(
  p_token text, p_id uuid, p_kind text, p_amount numeric, p_method text, p_description text, p_category text, p_spent_on date)
  RETURNS expense_tracker.expenses LANGUAGE plpgsql SECURITY DEFINER SET search_path = expense_tracker AS $$
DECLARE v_user uuid := _user_for(p_token); r expenses;
BEGIN
  IF p_id IS NULL THEN
    INSERT INTO expenses (user_id, kind, amount, method, description, category, spent_on)
    VALUES (v_user, coalesce(p_kind, 'expense'), p_amount, p_method, trim(p_description), nullif(trim(p_category), ''),
            coalesce(p_spent_on, current_date))
    RETURNING * INTO r;
  ELSE
    UPDATE expenses SET kind = coalesce(p_kind, kind), amount = p_amount, method = p_method, description = trim(p_description),
           category = nullif(trim(p_category), ''), spent_on = coalesce(p_spent_on, spent_on), updated_at = now()
     WHERE id = p_id AND user_id = v_user
    RETURNING * INTO r;
    IF r.id IS NULL THEN RAISE EXCEPTION 'Entry not found.'; END IF;
  END IF;
  RETURN r;
END $$;

-- Category suggestions per kind, so income and expense categories don't mix.
DROP FUNCTION expense_tracker.list_categories(text);

CREATE FUNCTION expense_tracker.list_categories(p_token text, p_kind text) RETURNS SETOF text
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = expense_tracker AS $$
  SELECT category FROM expenses
   WHERE user_id = _user_for(p_token) AND kind = p_kind AND category IS NOT NULL
   GROUP BY category ORDER BY count(*) DESC LIMIT 50;
$$;

REVOKE ALL ON FUNCTION
  expense_tracker.save_expense(text, uuid, text, numeric, text, text, text, date),
  expense_tracker.list_categories(text, text)
FROM PUBLIC;
GRANT EXECUTE ON FUNCTION
  expense_tracker.save_expense(text, uuid, text, numeric, text, text, text, date),
  expense_tracker.list_categories(text, text)
TO anon, authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
