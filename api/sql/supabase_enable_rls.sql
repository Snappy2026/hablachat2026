-- HablaChat: lock down Supabase Data API (anon/authenticated).
-- App access is via SQLAlchemy with the postgres/pooler role, which bypasses RLS.
-- Goal: clear Security Advisor "RLS disabled" + "sensitive columns exposed".

BEGIN;

-- 1) Enable RLS on all app tables in public
ALTER TABLE IF EXISTS public.bot_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.reply_patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.review_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.affiliates ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.media_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.payments ENABLE ROW LEVEL SECURITY;

-- 2) No policies for anon/authenticated = deny-by-default for the Data API.
--    Keep service_role/postgres unrestricted (bypasses RLS).

-- 3) Revoke table privileges from API roles (also clears "sensitive columns exposed")
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'bot_settings',
    'reply_patterns',
    'messages',
    'bookings',
    'review_items',
    'affiliates',
    'clients',
    'sessions',
    'media_files',
    'payments'
  ]
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated, PUBLIC', t);
      -- Explicit deny for future default grants
      EXECUTE format('GRANT ALL ON TABLE public.%I TO postgres, service_role', t);
    END IF;
  END LOOP;
END $$;

COMMIT;
