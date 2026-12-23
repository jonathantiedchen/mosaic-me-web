-- Migration 010: Admins log in with GitHub
--
-- Links an admin to a GitHub account by its numeric id, which never changes
-- (usernames can be renamed and then taken by someone else).
--
-- Only adds and relaxes, so it is safe to run while the password login is
-- still live. Run it BEFORE deploying the backend that uses it, then link
-- each admin (backend/scripts/create_admin.py). Migration 011 removes the
-- password leftovers afterwards.

ALTER TABLE admins ADD COLUMN IF NOT EXISTS github_id BIGINT UNIQUE;
ALTER TABLE admins ALTER COLUMN password_hash DROP NOT NULL;
