-- Tool feedback: optional name and country typed by the sender, plus browser/OS read from the User-Agent
-- and the country Cloudflare detected (used when the sender leaves country blank).
ALTER TABLE feedback ADD COLUMN name TEXT;
ALTER TABLE feedback ADD COLUMN country TEXT;
ALTER TABLE feedback ADD COLUMN browser TEXT;
