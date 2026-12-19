-- Tool feedback: optional reply-to email and the page it was sent from.
ALTER TABLE feedback ADD COLUMN email TEXT;
ALTER TABLE feedback ADD COLUMN page TEXT;
