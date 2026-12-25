-- =============================================================================
-- Migration Rollback: 002_privacy_consent_columns.down.sql
-- Description: Remove privacy notice consent tracking columns from intake tables
-- Story: LBW-64
-- =============================================================================

ALTER TABLE volunteer_applications
    DROP COLUMN IF EXISTS privacy_notice_version,
    DROP COLUMN IF EXISTS privacy_consent_at,
    DROP COLUMN IF EXISTS privacy_consent;

ALTER TABLE general_inquiries
    DROP COLUMN IF EXISTS privacy_notice_version,
    DROP COLUMN IF EXISTS privacy_consent_at,
    DROP COLUMN IF EXISTS privacy_consent;

DO $$ BEGIN
    PERFORM pg_notify('pgrst', 'reload schema');
EXCEPTION WHEN OTHERS THEN NULL; END $$;
