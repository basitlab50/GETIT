-- =============================================================================
-- GETIT ADMIN PORTAL: CROSS-DEVICE STAFF ACCOUNTS & PERMISSIONS TABLE
-- Enables staff & managers created by HQ to sign in at https://admin.getitng.com
-- from any laptop or smartphone with their assigned role permissions.
-- Run in Supabase SQL Editor: https://supabase.com/dashboard/project/pqekoqryvpfomexmptik/sql/new
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.staff_accounts (
  staff_id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  position TEXT,
  department TEXT,
  role_tier TEXT NOT NULL DEFAULT 'OPERATIONS',
  password TEXT NOT NULL,
  manager_staff_id TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  permissions JSONB DEFAULT '{}'::jsonb,
  territory_scope JSONB DEFAULT '{}'::jsonb,
  access_summary TEXT,
  payload JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_accounts_email
  ON public.staff_accounts (email);

CREATE INDEX IF NOT EXISTS idx_staff_accounts_status
  ON public.staff_accounts (status);

ALTER TABLE public.staff_accounts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public staff_accounts access" ON public.staff_accounts;
CREATE POLICY "Public staff_accounts access"
  ON public.staff_accounts
  FOR ALL
  USING (true)
  WITH CHECK (true);
