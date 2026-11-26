-- 003_watch_history_cap.sql
-- Keeps account watch history small: one row per title, and only each user's newest 20.
--
-- Why: the free Supabase plan is almost full. The app wrote one row per title but never
-- deleted any (it only READ the newest 200), so heavy watchers kept growing the table, and
-- old data can still hold one row per episode. The browser keeps its own 50 on each device
-- (HISTORY_MAX_ENTRIES in lib/history/store.ts); this cap is what follows the account across
-- devices.
--
-- The column names follow supabase-schema.sql (watched_at). To change the cap, change the
-- two "20"s below and ACCOUNT_HISTORY_MAX in lib/user-data/history.ts.
--
-- Run this whole file once in the Supabase SQL editor. Afterwards, run on its own:
--     VACUUM FULL public.watch_history;
-- Deleting rows frees space inside the table, but the size Supabase counts against the plan
-- only drops after a VACUUM FULL.

-- Fast "this user's newest rows" lookups, for the trigger below.
CREATE INDEX IF NOT EXISTS watch_history_user_watched_idx
  ON public.watch_history (user_id, watched_at DESC NULLS LAST);

-- One-time cleanup: keep only the newest row of each title, then only the newest 20 titles
-- per user. Safe to run again.
WITH latest_per_title AS (
  SELECT DISTINCT ON (user_id, tmdb_id, media_type) id, user_id, watched_at
  FROM public.watch_history
  ORDER BY user_id, tmdb_id, media_type, watched_at DESC NULLS LAST, id DESC
),
ranked AS (
  SELECT id,
         row_number() OVER (PARTITION BY user_id ORDER BY watched_at DESC NULLS LAST, id DESC) AS rn
  FROM latest_per_title
)
DELETE FROM public.watch_history h
WHERE NOT EXISTS (SELECT 1 FROM ranked r WHERE r.id = h.id AND r.rn <= 20);

-- From now on, every insert keeps the table at that size. SECURITY DEFINER so row level
-- security does not get in the way; it only ever deletes rows of the user who just wrote.
CREATE OR REPLACE FUNCTION public.trim_watch_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- One row per title: drop this user's older rows for the same title.
  DELETE FROM public.watch_history
  WHERE user_id = NEW.user_id
    AND tmdb_id = NEW.tmdb_id
    AND media_type = NEW.media_type
    AND id <> NEW.id;

  -- Keep the newest 20.
  DELETE FROM public.watch_history
  WHERE id IN (
    SELECT id
    FROM public.watch_history
    WHERE user_id = NEW.user_id
    ORDER BY watched_at DESC NULLS LAST, id DESC
    OFFSET 20
  );

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trim_watch_history_after_insert ON public.watch_history;
CREATE TRIGGER trim_watch_history_after_insert
  AFTER INSERT ON public.watch_history
  FOR EACH ROW EXECUTE FUNCTION public.trim_watch_history();

-- To see what is actually filling the database (run separately, changes nothing):
--   SELECT n.nspname AS schema, c.relname AS "table",
--          pg_size_pretty(pg_total_relation_size(c.oid)) AS size
--   FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
--   WHERE c.relkind = 'r' AND n.nspname IN ('public', 'auth')
--   ORDER BY pg_total_relation_size(c.oid) DESC LIMIT 10;
