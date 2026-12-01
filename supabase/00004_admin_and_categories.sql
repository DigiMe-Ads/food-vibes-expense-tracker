-- Super admin, admin-managed categories, and no more public sign-up.
--
-- * users.role: 'admin' or 'staff'. Existing accounts become staff and keep working as before.
-- * Admins can add, edit and delete ANY entry; staff still only their own.
-- * Categories are a managed list (expense and income) instead of free text. Entries point at one
--   with category_id. The old free-text `category` column is kept untouched (it was unused).
-- * sign_up is removed; only an admin can create accounts (create_user).
-- No existing entry is modified by this migration.

BEGIN;

-- ---------------------------------------------------------------- users

ALTER TABLE expense_tracker.users
  ADD COLUMN role text NOT NULL DEFAULT 'staff' CHECK (role IN ('admin', 'staff')),
  ADD COLUMN disabled boolean NOT NULL DEFAULT false,
  ADD COLUMN must_change_password boolean NOT NULL DEFAULT false;

CREATE FUNCTION expense_tracker._is_admin(p_user uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = expense_tracker AS $$
  SELECT EXISTS (SELECT 1 FROM users WHERE id = p_user AND role = 'admin' AND NOT disabled);
$$;

-- The caller's id, but only if they are an admin.
CREATE FUNCTION expense_tracker._admin_for(p_token text) RETURNS uuid
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = expense_tracker AS $$
DECLARE v_user uuid := _user_for(p_token);
BEGIN
  IF NOT _is_admin(v_user) THEN RAISE EXCEPTION 'Only an admin can do that.'; END IF;
  RETURN v_user;
END $$;

-- Disabled accounts lose their sessions, so _user_for rejects them too.
CREATE OR REPLACE FUNCTION expense_tracker._user_for(p_token text) RETURNS uuid
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = expense_tracker, extensions AS $$
DECLARE v_user uuid;
BEGIN
  SELECT s.user_id INTO v_user FROM sessions s JOIN users u ON u.id = s.user_id
   WHERE s.token_hash = digest(coalesce(p_token, ''), 'sha256') AND s.expires_at > now() AND NOT u.disabled;
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Your session has expired. Please sign in again.' USING ERRCODE = '28000';
  END IF;
  RETURN v_user;
END $$;

CREATE FUNCTION expense_tracker._user_json(p_user uuid) RETURNS json
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = expense_tracker AS $$
  SELECT json_build_object('id', id, 'username', username, 'display_name', display_name,
                           'role', role, 'must_change_password', must_change_password)
    FROM users WHERE id = p_user;
$$;

CREATE OR REPLACE FUNCTION expense_tracker.me(p_token text) RETURNS json
  LANGUAGE sql SECURITY DEFINER SET search_path = expense_tracker AS $$
  SELECT _user_json(_user_for(p_token));
$$;

CREATE OR REPLACE FUNCTION expense_tracker.sign_in(p_username text, p_password text)
  RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = expense_tracker, extensions AS $$
DECLARE u users;
BEGIN
  SELECT * INTO u FROM users WHERE username = lower(trim(p_username));
  IF u.id IS NOT NULL AND u.locked_until > now() THEN
    RAISE EXCEPTION 'Too many failed attempts. Try again in a few minutes.';
  END IF;
  IF u.id IS NULL OR u.password_hash <> crypt(coalesce(p_password, ''), u.password_hash) THEN
    IF u.id IS NOT NULL THEN
      UPDATE users SET failed_logins = failed_logins + 1,
        locked_until = CASE WHEN failed_logins + 1 >= 8 THEN now() + interval '15 minutes' END
       WHERE id = u.id;
    END IF;
    -- RETURN instead of RAISE so the failed-attempt counter is not rolled back
    RETURN json_build_object('error', 'Incorrect username or password.');
  END IF;
  IF u.disabled THEN
    RETURN json_build_object('error', 'This account has been disabled. Ask the admin.');
  END IF;
  UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = u.id;
  RETURN json_build_object('token', _new_session(u.id), 'user', _user_json(u.id));
END $$;

CREATE OR REPLACE FUNCTION expense_tracker.change_password(p_token text, p_old text, p_new text) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = expense_tracker, extensions AS $$
DECLARE v_user uuid := _user_for(p_token); v_hash text;
BEGIN
  SELECT password_hash INTO v_hash FROM users WHERE id = v_user;
  IF v_hash <> crypt(coalesce(p_old, ''), v_hash) THEN RAISE EXCEPTION 'Current password is incorrect.'; END IF;
  IF length(coalesce(p_new, '')) < 8 THEN RAISE EXCEPTION 'New password must be at least 8 characters.'; END IF;
  IF p_new = p_old THEN RAISE EXCEPTION 'Choose a new password that is different from the current one.'; END IF;
  UPDATE users SET password_hash = crypt(p_new, gen_salt('bf', 10)), must_change_password = false WHERE id = v_user;
  -- sign out every other device
  DELETE FROM sessions WHERE user_id = v_user AND token_hash <> digest(p_token, 'sha256');
END $$;

-- Public sign-up is gone: accounts are created by an admin.
DROP FUNCTION expense_tracker.sign_up(text, text, text);

-- ---------------------------------------------------------------- admin: accounts

CREATE FUNCTION expense_tracker.admin_list_users(p_token text) RETURNS json
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = expense_tracker AS $$
BEGIN
  PERFORM _admin_for(p_token);
  RETURN coalesce((
    SELECT json_agg(json_build_object(
      'id', u.id, 'username', u.username, 'display_name', u.display_name, 'role', u.role,
      'disabled', u.disabled, 'must_change_password', u.must_change_password, 'created_at', u.created_at,
      'entries', (SELECT count(*) FROM expenses e WHERE e.user_id = u.id))
      ORDER BY u.role, u.display_name)
    FROM users u), '[]'::json);
END $$;

CREATE FUNCTION expense_tracker.admin_create_user(
  p_token text, p_username text, p_display_name text, p_password text, p_role text)
  RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = expense_tracker, extensions AS $$
DECLARE v_name text := lower(trim(p_username)); v_id uuid;
BEGIN
  PERFORM _admin_for(p_token);
  IF v_name !~ '^[a-z0-9._-]{3,32}$' THEN
    RAISE EXCEPTION 'Username must be 3-32 characters: letters, numbers, dot, dash or underscore.';
  END IF;
  IF length(coalesce(p_password, '')) < 8 THEN RAISE EXCEPTION 'Password must be at least 8 characters.'; END IF;
  IF EXISTS (SELECT 1 FROM users WHERE username = v_name) THEN RAISE EXCEPTION 'That username is already taken.'; END IF;
  INSERT INTO users (username, display_name, password_hash, role, must_change_password)
  VALUES (v_name, coalesce(nullif(trim(p_display_name), ''), v_name), crypt(p_password, gen_salt('bf', 10)),
          coalesce(p_role, 'staff'), true)
  RETURNING id INTO v_id;
  RETURN _user_json(v_id);
END $$;

-- Reset someone's password (they must change it at next sign-in) and sign them out everywhere.
CREATE FUNCTION expense_tracker.admin_reset_password(p_token text, p_user uuid, p_password text) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = expense_tracker, extensions AS $$
BEGIN
  PERFORM _admin_for(p_token);
  IF length(coalesce(p_password, '')) < 8 THEN RAISE EXCEPTION 'Password must be at least 8 characters.'; END IF;
  UPDATE users SET password_hash = crypt(p_password, gen_salt('bf', 10)), must_change_password = true,
         failed_logins = 0, locked_until = NULL
   WHERE id = p_user;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found.'; END IF;
  DELETE FROM sessions WHERE user_id = p_user;
END $$;

-- Change role / enable / disable. Accounts are never deleted here, so their entries stay put.
CREATE FUNCTION expense_tracker.admin_update_user(
  p_token text, p_user uuid, p_display_name text, p_role text, p_disabled boolean) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = expense_tracker AS $$
DECLARE v_admin uuid := _admin_for(p_token);
BEGIN
  IF p_user = v_admin AND (p_role <> 'admin' OR p_disabled) THEN
    RAISE EXCEPTION 'You can''t remove your own admin access or disable yourself.';
  END IF;
  UPDATE users SET display_name = coalesce(nullif(trim(p_display_name), ''), display_name),
         role = coalesce(p_role, role), disabled = coalesce(p_disabled, disabled)
   WHERE id = p_user;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found.'; END IF;
  IF p_disabled THEN DELETE FROM sessions WHERE user_id = p_user; END IF;
END $$;

-- ---------------------------------------------------------------- categories

CREATE TABLE expense_tracker.categories (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind        text NOT NULL CHECK (kind IN ('expense', 'income')),
  name        text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 60),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX categories_kind_name_key ON expense_tracker.categories (kind, lower(name));
ALTER TABLE expense_tracker.categories ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON expense_tracker.categories FROM PUBLIC, anon, authenticated;

-- Deleting a category just leaves its entries uncategorised.
ALTER TABLE expense_tracker.expenses
  ADD COLUMN category_id uuid REFERENCES expense_tracker.categories(id) ON DELETE SET NULL;
CREATE INDEX expenses_category_idx ON expense_tracker.expenses (category_id);

-- Everyone signed in can read the list (with all-time totals); only admins change it.
CREATE FUNCTION expense_tracker.list_categories(p_token text) RETURNS json
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = expense_tracker AS $$
BEGIN
  PERFORM _user_for(p_token);
  RETURN coalesce((
    SELECT json_agg(json_build_object('id', c.id, 'kind', c.kind, 'name', c.name,
             'entries', (SELECT count(*) FROM expenses e WHERE e.category_id = c.id),
             'total', (SELECT coalesce(sum(amount), 0) FROM expenses e WHERE e.category_id = c.id))
           ORDER BY c.kind, lower(c.name))
    FROM categories c), '[]'::json);
END $$;

CREATE FUNCTION expense_tracker.admin_save_category(p_token text, p_id uuid, p_kind text, p_name text) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = expense_tracker AS $$
BEGIN
  PERFORM _admin_for(p_token);
  IF EXISTS (SELECT 1 FROM categories WHERE kind = p_kind AND lower(name) = lower(trim(p_name)) AND id IS DISTINCT FROM p_id) THEN
    RAISE EXCEPTION 'A category with that name already exists.';
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO categories (kind, name) VALUES (p_kind, trim(p_name));
  ELSE
    -- the kind of an existing category can't change: its entries are already that kind
    UPDATE categories SET name = trim(p_name) WHERE id = p_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Category not found.'; END IF;
  END IF;
END $$;

CREATE FUNCTION expense_tracker.admin_delete_category(p_token text, p_id uuid) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = expense_tracker AS $$
BEGIN
  PERFORM _admin_for(p_token);
  DELETE FROM categories WHERE id = p_id;
END $$;

-- The old free-text list_categories(text, text) and save_expense(..., p_category text, ...) stay
-- until the new frontend is deployed, so the live site keeps working meanwhile.
-- 00005_drop_legacy_functions.sql removes them.

-- ---------------------------------------------------------------- entries

CREATE FUNCTION expense_tracker._check_category(p_category uuid, p_kind text) RETURNS void
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = expense_tracker AS $$
BEGIN
  IF p_category IS NOT NULL AND NOT EXISTS (SELECT 1 FROM categories WHERE id = p_category AND kind = p_kind) THEN
    RAISE EXCEPTION 'Pick a % category for this entry.', p_kind;
  END IF;
END $$;

DROP FUNCTION expense_tracker.list_expenses(text, date, date);

CREATE FUNCTION expense_tracker.list_expenses(p_token text, p_from date, p_to date)
  RETURNS TABLE (
    id uuid, kind text, amount numeric, method text, description text, category_id uuid, category text,
    spent_on date, created_at timestamptz, added_by text, mine boolean, can_edit boolean)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = expense_tracker AS $$
DECLARE v_user uuid := _user_for(p_token); v_admin boolean := _is_admin(v_user);
BEGIN
  RETURN QUERY
  SELECT e.id, e.kind, e.amount, e.method, e.description, e.category_id, coalesce(c.name, e.category),
         e.spent_on, e.created_at, u.display_name, e.user_id = v_user, e.user_id = v_user OR v_admin
    FROM expenses e
    JOIN users u ON u.id = e.user_id
    LEFT JOIN categories c ON c.id = e.category_id
   WHERE e.spent_on BETWEEN p_from AND p_to
   ORDER BY e.spent_on DESC, e.created_at DESC;
END $$;

-- Staff add/edit their own entries; admins can edit anyone's. The author never changes on edit.
CREATE FUNCTION expense_tracker.save_expense(
  p_token text, p_id uuid, p_kind text, p_amount numeric, p_method text, p_description text,
  p_category_id uuid, p_spent_on date)
  RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = expense_tracker AS $$
DECLARE v_user uuid := _user_for(p_token); v_admin boolean := _is_admin(v_user);
BEGIN
  PERFORM _check_category(p_category_id, coalesce(p_kind, 'expense'));
  IF p_id IS NULL THEN
    INSERT INTO expenses (user_id, kind, amount, method, description, category_id, spent_on)
    VALUES (v_user, coalesce(p_kind, 'expense'), p_amount, p_method, trim(p_description), p_category_id,
            coalesce(p_spent_on, current_date));
  ELSE
    UPDATE expenses SET kind = coalesce(p_kind, kind), amount = p_amount, method = p_method,
           description = trim(p_description), category_id = p_category_id,
           spent_on = coalesce(p_spent_on, spent_on), updated_at = now()
     WHERE id = p_id AND (user_id = v_user OR v_admin);
    IF NOT FOUND THEN RAISE EXCEPTION 'Entry not found, or it isn''t yours to edit.'; END IF;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION expense_tracker.delete_expense(p_token text, p_id uuid) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = expense_tracker AS $$
DECLARE v_user uuid := _user_for(p_token);
BEGIN
  DELETE FROM expenses WHERE id = p_id AND (user_id = v_user OR _is_admin(v_user));
  IF NOT FOUND THEN RAISE EXCEPTION 'Entry not found, or it isn''t yours to delete.'; END IF;
END $$;

-- Put several entries into one category (or none) at once: lets old entries be sorted quickly.
-- Staff can only do this to their own entries. Entries of the other kind are skipped.
CREATE FUNCTION expense_tracker.set_category(p_token text, p_ids uuid[], p_category_id uuid) RETURNS int
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = expense_tracker AS $$
DECLARE v_user uuid := _user_for(p_token); v_admin boolean := _is_admin(v_user); v_kind text; v_count int;
BEGIN
  SELECT kind INTO v_kind FROM categories WHERE id = p_category_id;
  IF p_category_id IS NOT NULL AND v_kind IS NULL THEN RAISE EXCEPTION 'Category not found.'; END IF;
  UPDATE expenses SET category_id = p_category_id, updated_at = now()
   WHERE id = ANY (p_ids) AND (user_id = v_user OR v_admin) AND (v_kind IS NULL OR kind = v_kind);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END $$;

-- ---------------------------------------------------------------- grants

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA expense_tracker FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  expense_tracker.sign_in(text, text),
  expense_tracker.sign_out(text),
  expense_tracker.me(text),
  expense_tracker.change_password(text, text, text),
  expense_tracker.list_expenses(text, date, date),
  expense_tracker.save_expense(text, uuid, text, numeric, text, text, uuid, date),
  expense_tracker.delete_expense(text, uuid),
  expense_tracker.set_category(text, uuid[], uuid),
  expense_tracker.list_categories(text),
  expense_tracker.admin_save_category(text, uuid, text, text),
  expense_tracker.admin_delete_category(text, uuid),
  expense_tracker.admin_list_users(text),
  expense_tracker.admin_create_user(text, text, text, text, text),
  expense_tracker.admin_reset_password(text, uuid, text),
  expense_tracker.admin_update_user(text, uuid, text, text, boolean),
  -- legacy, dropped by 00005 once the new frontend is live
  expense_tracker.save_expense(text, uuid, text, numeric, text, text, text, date),
  expense_tracker.list_categories(text, text)
TO anon, authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
