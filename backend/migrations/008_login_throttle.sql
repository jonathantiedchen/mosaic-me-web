-- Migration 008: Throttle admin login attempts
--
-- Each failed admin login is recorded so the backend can refuse further
-- attempts for a while (see LOGIN_* settings in backend/src/config.py). The
-- backend runs as short-lived serverless instances that share no memory, so
-- the count has to live in the database.
--
-- The client IP is stored only as a salted hash. Rows are useless after the
-- throttle window and are deleted daily.

CREATE TABLE IF NOT EXISTS login_attempts (
    id BIGSERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL,           -- lowercased, as typed (may not be an admin)
    ip_hash VARCHAR(64) NOT NULL,          -- SHA-256 of client IP + salt
    attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_login_attempts_email_time ON login_attempts (email, attempted_at);
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_time ON login_attempts (ip_hash, attempted_at);

-- Same lock-down as migration 005: no access through the Supabase Data API
ALTER TABLE login_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON login_attempts FROM anon, authenticated;
REVOKE ALL ON SEQUENCE login_attempts_id_seq FROM anon, authenticated;

CREATE OR REPLACE FUNCTION cleanup_old_login_attempts()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM login_attempts WHERE attempted_at < NOW() - INTERVAL '1 day';
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql
SET search_path = public;

REVOKE EXECUTE ON FUNCTION cleanup_old_login_attempts() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule('cleanup-old-login-attempts', '57 3 * * *', $$SELECT cleanup_old_login_attempts()$$);

-- To run this migration (before deploying the backend that uses it):
-- psql $DATABASE_URL -f backend/migrations/008_login_throttle.sql
