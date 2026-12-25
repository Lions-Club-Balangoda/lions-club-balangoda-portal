-- =============================================================================
-- Migration: 002_privacy_consent_columns.sql
-- Description: Add privacy notice consent tracking columns to public intake tables
-- Story: LBW-64 (Add privacy notice and consent text to public forms)
-- Security Standard: SEC-01 (Privacy & Data Protection)
-- Author: M.P Asmad Sahee (Zahi) - Group 14
-- =============================================================================

ALTER TABLE volunteer_applications
    ADD COLUMN IF NOT EXISTS privacy_consent BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS privacy_consent_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS privacy_notice_version VARCHAR(50) NULL;

ALTER TABLE general_inquiries
    ADD COLUMN IF NOT EXISTS privacy_consent BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS privacy_consent_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS privacy_notice_version VARCHAR(50) NULL;

-- Reload PostgREST schema cache (Supabase)
DO $$ BEGIN
    PERFORM pg_notify('pgrst', 'reload schema');
EXCEPTION WHEN OTHERS THEN NULL; END $$;
