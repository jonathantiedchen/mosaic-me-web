-- Migration 011: Remove what only the password login used
--
-- Run it AFTER the GitHub login is deployed and you have logged in with it
-- once: the old backend needs these, and dropped password hashes are gone.

ALTER TABLE admins DROP COLUMN IF EXISTS password_hash;

-- Failed-login throttle from migration 009
SELECT cron.unschedule('cleanup-old-login-attempts');
DROP FUNCTION IF EXISTS cleanup_old_login_attempts();
DROP TABLE IF EXISTS login_attempts;
