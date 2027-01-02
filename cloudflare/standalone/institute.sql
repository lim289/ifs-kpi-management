-- Locked and pending accounts also reserve the institute slot.
CREATE UNIQUE INDEX IF NOT EXISTS accounts_single_institute
ON accounts(role)
WHERE role='institute' AND (principal IS NULL OR principal <> ('archived:' || id));
