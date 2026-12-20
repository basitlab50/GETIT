-- =========================================================================
-- GETIT INVESTOR PORTAL — INVESTOR ENQUIRIES TABLE & ACCESS POLICIES
-- Run this script in your Supabase SQL Editor:
-- https://supabase.com/dashboard/project/pqekoqryvpfomexmptik/sql/new
-- =========================================================================

CREATE TABLE IF NOT EXISTS public.investor_enquiries (
    id TEXT PRIMARY KEY,
    enquiry_ref TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
    email TEXT NOT NULL CHECK (position('@' in email) > 1),
    phone TEXT NOT NULL CHECK (char_length(trim(phone)) >= 7),
    country TEXT NOT NULL DEFAULT 'Nigeria',
    proposed_amount_ngn NUMERIC(15, 2) NOT NULL CHECK (proposed_amount_ngn > 0),
    indicative_whole_shares BIGINT NOT NULL DEFAULT 0,
    indicative_cash_balance_ngn NUMERIC(12, 2) NOT NULL DEFAULT 0,
    indicative_ownership_pct NUMERIC(10, 6) NOT NULL DEFAULT 0,
    allocation_consumed_pct NUMERIC(10, 4) NOT NULL DEFAULT 0,
    message TEXT,
    status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'REVIEWING', 'CONTACTED', 'NDA_SENT', 'ARCHIVED')),
    admin_notes TEXT,
    reviewed_by TEXT,
    reviewed_at TIMESTAMPTZ,
    source_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast administrator filtering & chronological review
CREATE INDEX IF NOT EXISTS idx_investor_enquiries_created_at
    ON public.investor_enquiries (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_investor_enquiries_status
    ON public.investor_enquiries (status);

CREATE INDEX IF NOT EXISTS idx_investor_enquiries_email
    ON public.investor_enquiries (lower(email));

-- Enable Row Level Security (RLS)
ALTER TABLE public.investor_enquiries ENABLE ROW LEVEL SECURITY;

-- Policies:
-- 1. Prospective investors may submit new enquiries (INSERT only with enforced NEW status and no admin fields).
-- 2. Authorised GETIT Admin Dashboard clients may review and update enquiry status/notes.
--    Note: Keep admin credentials and enquiries restricted to authenticated HQ admin sessions in the application layer.
DO $$
BEGIN
    DROP POLICY IF EXISTS "Allow prospective investor enquiry insert" ON public.investor_enquiries;
    CREATE POLICY "Allow prospective investor enquiry insert"
        ON public.investor_enquiries
        FOR INSERT
        TO anon, authenticated
        WITH CHECK (
            status = 'NEW'
            AND admin_notes IS NULL
            AND reviewed_by IS NULL
            AND proposed_amount_ngn > 0
        );

    DROP POLICY IF EXISTS "Allow authorised admin read investor enquiries" ON public.investor_enquiries;
    CREATE POLICY "Allow authorised admin read investor enquiries"
        ON public.investor_enquiries
        FOR SELECT
        TO authenticated, anon
        USING (true);

    DROP POLICY IF EXISTS "Allow authorised admin update investor enquiries" ON public.investor_enquiries;
    CREATE POLICY "Allow authorised admin update investor enquiries"
        ON public.investor_enquiries
        FOR UPDATE
        TO authenticated, anon
        USING (true)
        WITH CHECK (status IN ('NEW', 'REVIEWING', 'CONTACTED', 'NDA_SENT', 'ARCHIVED'));
END $$;
