-- ============================================================================
-- Migration 0009: Targeted User Announcements, Duration Scheduling & Action Links
-- Idempotent for safe repeated runs on production PostgreSQL.
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'announcement_audience'
      AND e.enumlabel = 'SELECTED_USERS'
  ) THEN
    ALTER TYPE announcement_audience ADD VALUE 'SELECTED_USERS';
  END IF;
END $$;

ALTER TABLE system_announcements
  ADD COLUMN IF NOT EXISTS target_user_ids uuid[],
  ADD COLUMN IF NOT EXISTS action_url varchar(255);

CREATE INDEX IF NOT EXISTS idx_announcements_target_users
  ON system_announcements USING gin (target_user_ids)
  WHERE target_user_ids IS NOT NULL;
