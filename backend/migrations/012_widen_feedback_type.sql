-- Migration 012: Room for 'thumbs_down' in user_feedback.feedback_type
--
-- Migration 004 made the column VARCHAR(10), but 'thumbs_down' has 11
-- characters, so every thumbs down failed with "value too long" and was lost.
--
-- Only widens the column (no table rewrite), so it is safe to run before or
-- after deploying the backend, and does not depend on migration 011.

ALTER TABLE user_feedback ALTER COLUMN feedback_type TYPE VARCHAR(20);

-- To run this migration:
-- psql $DATABASE_URL -f backend/migrations/012_widen_feedback_type.sql
