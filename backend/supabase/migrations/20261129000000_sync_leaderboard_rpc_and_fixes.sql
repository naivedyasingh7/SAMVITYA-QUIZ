-- ====================================================================
-- Cross-Device Sync Fixes: Participant Code RPC, Leaderboard Trigger & Quiz Max Points
-- ====================================================================

CREATE SEQUENCE IF NOT EXISTS public.participant_code_seq START 1 INCREMENT 1;

CREATE OR REPLACE FUNCTION public.next_participant_code()
 RETURNS text
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT 'P' || LPAD(nextval('public.participant_code_seq')::TEXT, 3, '0');
$function$;

CREATE OR REPLACE FUNCTION public.sync_leaderboard_on_transaction()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  delta_online INTEGER := 0;
  delta_offline INTEGER := 0;
BEGIN
  IF NEW.transaction_type = 'quiz_award' THEN
    delta_online := NEW.points;
  ELSIF NEW.transaction_type IN ('offline_award', 'bonus', 'deduction', 'manual_correction') THEN
    delta_offline := NEW.points;
  END IF;

  INSERT INTO public.leaderboard (
    participant_id,
    total_points,
    online_points,
    offline_points,
    last_updated_at
  )
  VALUES (
    NEW.participant_id,
    NEW.points,
    delta_online,
    delta_offline,
    NOW()
  )
  ON CONFLICT (participant_id) DO UPDATE SET
    total_points = public.leaderboard.total_points + EXCLUDED.total_points,
    online_points = public.leaderboard.online_points + EXCLUDED.online_points,
    offline_points = public.leaderboard.offline_points + EXCLUDED.offline_points,
    last_updated_at = NOW();

  RETURN NEW;
END;
$function$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'trg_sync_leaderboard_on_tx'
  ) THEN
    CREATE TRIGGER trg_sync_leaderboard_on_tx
      AFTER INSERT ON public.points_transactions
      FOR EACH ROW
      EXECUTE FUNCTION public.sync_leaderboard_on_transaction();
  END IF;
END $$;

INSERT INTO public.leaderboard (participant_id, total_points, online_points, offline_points)
SELECT p.id, 0, 0, 0
FROM public.participants p
WHERE NOT EXISTS (
  SELECT 1 FROM public.leaderboard l WHERE l.participant_id = p.id
);

INSERT INTO public.activities (id, title, description, activity_type, max_points, is_active)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'General Tech Trivia', 'Fast-paced tech trivia quiz', 'online_quiz', 100, TRUE),
  ('22222222-2222-2222-2222-222222222222', 'Robotics Obstacle Course', 'Navigate physical robot course', 'offline_game', 50, TRUE),
  ('33333333-3333-3333-3333-333333333333', 'Treasure Hunt', 'Campus-wide physical riddle trail and QR clue discovery', 'offline_game', 50, TRUE),
  ('44444444-4444-4444-4444-444444444444', 'Stargazing Challenge', 'Astronomy constellation mapping & optics booth challenge', 'offline_game', 30, TRUE),
  ('55555555-5555-5555-5555-555555555555', 'Robotics Obstacle Arena', 'Time-trial autonomous bot track run', 'offline_game', 60, TRUE)
ON CONFLICT (id) DO UPDATE SET max_points = EXCLUDED.max_points;
