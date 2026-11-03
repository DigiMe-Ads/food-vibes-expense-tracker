-- Food Vibes Expense Tracker: everything lives in its own schema, expense_tracker.
-- It shares the Food Vibes Supabase project but NOT its logins: auth.users is not used, because
-- finance's on_auth_user_created trigger gives every auth user a finance profile. Accounts here are
-- expense_tracker.users with bcrypt passwords; the app holds an opaque session token and every read
-- or write goes through the SECURITY DEFINER functions below. Tables are not reachable via the API.

BEGIN;

CREATE SCHEMA expense_tracker;

CREATE TABLE expense_tracker.users (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username        text NOT NULL,
  display_name    text NOT NULL,
  password_hash   text NOT NULL,
  failed_logins   int  NOT NULL DEFAULT 0,
  locked_until    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT username_format CHECK (username ~ '^[a-z0-9._-]{3,32}$')
);
CREATE UNIQUE INDEX users_username_key ON expense_tracker.users (username);

CREATE TABLE expense_tracker.sessions (
  token_hash  bytea PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES expense_tracker.users(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL DEFAULT now() + interval '30 days'
);
CREATE INDEX sessions_user_idx ON expense_tracker.sessions (user_id);

CREATE TABLE expense_tracker.expenses (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES expense_tracker.users(id) ON DELETE CASCADE,
  amount       numeric(12,2) NOT NULL CHECK (amount > 0),
  method       text NOT NULL CHECK (method IN ('cash', 'card', 'other')),
  description  text NOT NULL CHECK (length(trim(description)) BETWEEN 1 AND 200),
  category     text CHECK (category IS NULL OR length(category) <= 60),
  spent_on     date NOT NULL DEFAULT current_date,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX expenses_user_date_idx ON expense_tracker.expenses (user_id, spent_on DESC);

-- Lock the tables down: RLS on with no policies, and no table grants to API roles.
ALTER TABLE expense_tracker.users    ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_tracker.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_tracker.expenses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA expense_tracker FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------- helpers (not exposed)

CREATE FUNCTION expense_tracker._new_session(p_user uuid) RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = expense_tracker, extensions AS $$
DECLARE v_token text := encode(gen_random_bytes(32), 'hex');
BEGIN
  DELETE FROM sessions WHERE user_id = p_user AND expires_at < now();
  INSERT INTO sessions (token_hash, user_id) VALUES (digest(v_token, 'sha256'), p_user);
  RETURN v_token;
END $$;

CREATE FUNCTION expense_tracker._user_for(p_token text) RETURNS uuid
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = expense_tracker, extensions AS $$
DECLARE v_user uuid;
BEGIN
  SELECT user_id INTO v_user FROM sessions
   WHERE token_hash = digest(coalesce(p_token, ''), 'sha256') AND expires_at > now();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Your session has expired. Please sign in again.' USING ERRCODE = '28000';
  END IF;
  RETURN v_user;
END $$;

-- ---------------------------------------------------------------- auth

CREATE FUNCTION expense_tracker.sign_up(p_username text, p_password text, p_display_name text)
  RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = expense_tracker, extensions AS $$
DECLARE v_user uuid; v_name text := lower(trim(p_username));
BEGIN
  IF v_name !~ '^[a-z0-9._-]{3,32}$' THEN
    RAISE EXCEPTION 'Username must be 3-32 characters: letters, numbers, dot, dash or underscore.';
  END IF;
  IF length(coalesce(p_password, '')) < 8 THEN
    RAISE EXCEPTION 'Password must be at least 8 characters.';
  END IF;
  IF EXISTS (SELECT 1 FROM users WHERE username = v_name) THEN
    RAISE EXCEPTION 'That username is already taken.';
  END IF;
  INSERT INTO users (username, display_name, password_hash)
  VALUES (v_name, coalesce(nullif(trim(p_display_name), ''), v_name), crypt(p_password, gen_salt('bf', 10)))
  RETURNING id INTO v_user;
  RETURN json_build_object('token', _new_session(v_user), 'user',
    (SELECT json_build_object('id', id, 'username', username, 'display_name', display_name) FROM users WHERE id = v_user));
END $$;

CREATE FUNCTION expense_tracker.sign_in(p_username text, p_password text)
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
  UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = u.id;
  RETURN json_build_object('token', _new_session(u.id), 'user',
    json_build_object('id', u.id, 'username', u.username, 'display_name', u.display_name));
END $$;

CREATE FUNCTION expense_tracker.sign_out(p_token text) RETURNS void
  LANGUAGE sql SECURITY DEFINER SET search_path = expense_tracker, extensions AS $$
  DELETE FROM sessions WHERE token_hash = digest(coalesce(p_token, ''), 'sha256');
$$;

CREATE FUNCTION expense_tracker.me(p_token text) RETURNS json
  LANGUAGE sql SECURITY DEFINER SET search_path = expense_tracker AS $$
  SELECT json_build_object('id', id, 'username', username, 'display_name', display_name)
    FROM users WHERE id = _user_for(p_token);
$$;

CREATE FUNCTION expense_tracker.change_password(p_token text, p_old text, p_new text) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = expense_tracker, extensions AS $$
DECLARE v_user uuid := _user_for(p_token); v_hash text;
BEGIN
  SELECT password_hash INTO v_hash FROM users WHERE id = v_user;
  IF v_hash <> crypt(coalesce(p_old, ''), v_hash) THEN RAISE EXCEPTION 'Current password is incorrect.'; END IF;
  IF length(coalesce(p_new, '')) < 8 THEN RAISE EXCEPTION 'New password must be at least 8 characters.'; END IF;
  UPDATE users SET password_hash = crypt(p_new, gen_salt('bf', 10)) WHERE id = v_user;
  -- sign out every other device
  DELETE FROM sessions WHERE user_id = v_user AND token_hash <> digest(p_token, 'sha256');
END $$;

-- ---------------------------------------------------------------- expenses

CREATE FUNCTION expense_tracker.list_expenses(p_token text, p_from date, p_to date)
  RETURNS SETOF expense_tracker.expenses LANGUAGE sql STABLE SECURITY DEFINER SET search_path = expense_tracker AS $$
  SELECT * FROM expenses
   WHERE user_id = _user_for(p_token) AND spent_on BETWEEN p_from AND p_to
   ORDER BY spent_on DESC, created_at DESC;
$$;

CREATE FUNCTION expense_tracker.save_expense(
  p_token text, p_id uuid, p_amount numeric, p_method text, p_description text, p_category text, p_spent_on date)
  RETURNS expense_tracker.expenses LANGUAGE plpgsql SECURITY DEFINER SET search_path = expense_tracker AS $$
DECLARE v_user uuid := _user_for(p_token); r expenses;
BEGIN
  IF p_id IS NULL THEN
    INSERT INTO expenses (user_id, amount, method, description, category, spent_on)
    VALUES (v_user, p_amount, p_method, trim(p_description), nullif(trim(p_category), ''), coalesce(p_spent_on, current_date))
    RETURNING * INTO r;
  ELSE
    UPDATE expenses SET amount = p_amount, method = p_method, description = trim(p_description),
           category = nullif(trim(p_category), ''), spent_on = coalesce(p_spent_on, spent_on), updated_at = now()
     WHERE id = p_id AND user_id = v_user
    RETURNING * INTO r;
    IF r.id IS NULL THEN RAISE EXCEPTION 'Expense not found.'; END IF;
  END IF;
  RETURN r;
END $$;

CREATE FUNCTION expense_tracker.delete_expense(p_token text, p_id uuid) RETURNS void
  LANGUAGE sql SECURITY DEFINER SET search_path = expense_tracker AS $$
  DELETE FROM expenses WHERE id = p_id AND user_id = _user_for(p_token);
$$;

CREATE FUNCTION expense_tracker.list_categories(p_token text) RETURNS SETOF text
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = expense_tracker AS $$
  SELECT category FROM expenses WHERE user_id = _user_for(p_token) AND category IS NOT NULL
   GROUP BY category ORDER BY count(*) DESC LIMIT 50;
$$;

-- ---------------------------------------------------------------- grants

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA expense_tracker FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA expense_tracker TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION
  expense_tracker.sign_up(text, text, text),
  expense_tracker.sign_in(text, text),
  expense_tracker.sign_out(text),
  expense_tracker.me(text),
  expense_tracker.change_password(text, text, text),
  expense_tracker.list_expenses(text, date, date),
  expense_tracker.save_expense(text, uuid, numeric, text, text, text, date),
  expense_tracker.delete_expense(text, uuid),
  expense_tracker.list_categories(text)
TO anon, authenticated;

COMMIT;

-- Expose the schema to the Data API, keeping the schemas already exposed (Supabase default).
-- Also add "expense_tracker" under Project Settings -> Data API -> Exposed schemas in the dashboard,
-- so a later dashboard save doesn't drop it.
ALTER ROLE authenticator SET pgrst.db_schemas = 'public, graphql_public, expense_tracker';
NOTIFY pgrst, 'reload config';
NOTIFY pgrst, 'reload schema';
