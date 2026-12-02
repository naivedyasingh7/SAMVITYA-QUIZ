-- ====================================================================
-- Teams Schema Enhancement & Linked Team Competitor Accounts
-- Enables every registered team to sign in by unique Team Name + Password,
-- compete directly in live quizzes, and receive team points from Admins.
-- ====================================================================

ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS leader_name VARCHAR(128),
  ADD COLUMN IF NOT EXISTS leader_reg_no VARCHAR(64),
  ADD COLUMN IF NOT EXISTS leader_email VARCHAR(255),
  ADD COLUMN IF NOT EXISTS team_size INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS primary_participant_id UUID REFERENCES public.participants(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_teams_team_name_lower ON public.teams (LOWER(team_name));
CREATE INDEX IF NOT EXISTS idx_teams_primary_participant ON public.teams (primary_participant_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_teams_team_name_session ON public.teams (LOWER(team_name), event_session_id);

-- Deactivate placeholder demo teams and earlier test probe rows
UPDATE public.teams
SET is_active = FALSE
WHERE team_username IN ('TEAM-ALPHA', 'TEAM-NOVA');

UPDATE public.participants
SET status = 'withdrawn'
WHERE participant_code IN ('P105', 'P106')
  AND email IN ('akjfi@gmail.com', 'fjo4@gmail.com');
