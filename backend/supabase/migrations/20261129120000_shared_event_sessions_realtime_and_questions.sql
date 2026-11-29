-- ====================================================================
-- Shared Event Sessions, Server-Side Quiz Questions & Supabase Realtime
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.event_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_code VARCHAR(64) NOT NULL UNIQUE,
    event_name VARCHAR(128) NOT NULL,
    activity_id UUID REFERENCES public.activities(id) ON DELETE SET NULL DEFAULT '11111111-1111-1111-1111-111111111111',
    status VARCHAR(32) NOT NULL DEFAULT 'live' CHECK (status IN ('waiting', 'live', 'ended')),
    quiz_mode VARCHAR(32) NOT NULL DEFAULT 'self_paced' CHECK (quiz_mode IN ('self_paced', 'admin_paced')),
    current_question_index INTEGER NOT NULL DEFAULT 0,
    allow_multiple_attempts BOOLEAN NOT NULL DEFAULT FALSE,
    is_default_public BOOLEAN NOT NULL DEFAULT FALSE,
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS private.event_session_passwords (
    session_id UUID PRIMARY KEY REFERENCES public.event_sessions(id) ON DELETE CASCADE,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.event_sessions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  CREATE POLICY "Public read event sessions" ON public.event_sessions
    FOR SELECT USING (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE POLICY "Admins manage event sessions" ON public.event_sessions
    FOR ALL USING (private.is_active_admin());
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Seed default public championship session ('SAMVITYA2026') and isolated second session ('EVENTB2026')
INSERT INTO public.event_sessions (
  id, event_code, event_name, activity_id, status, quiz_mode, current_question_index, allow_multiple_attempts, is_default_public, started_at
)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'SAMVITYA-2026',
    'samVITya 2026 Live Championship',
    '11111111-1111-1111-1111-111111111111',
    'live',
    'self_paced',
    0,
    FALSE,
    TRUE,
    NOW()
  ),
  (
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    'EVENT-B-2026',
    'Event B Isolated Arena',
    '11111111-1111-1111-1111-111111111111',
    'live',
    'self_paced',
    0,
    FALSE,
    FALSE,
    NOW()
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO private.event_session_passwords (session_id, password_hash)
VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '94c5397223c1560da310f758770f4fbb15144164dfd404928948135b05184fc2'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '9780f165bd89b5068cd5de598e275caca41feb69c1a16856ac2f8feb98799f5d')
ON CONFLICT (session_id) DO NOTHING;

-- Quiz Questions Table (Answers restricted to service_role/admin only via RLS)
CREATE TABLE IF NOT EXISTS public.quiz_questions (
    id VARCHAR(64) PRIMARY KEY,
    activity_id UUID NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE DEFAULT '11111111-1111-1111-1111-111111111111',
    prompt TEXT NOT NULL,
    options JSONB NOT NULL,
    correct_index INTEGER NOT NULL CHECK (correct_index >= 0),
    points INTEGER NOT NULL DEFAULT 10,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  CREATE POLICY "Admins manage quiz questions" ON public.quiz_questions
    FOR ALL USING (private.is_active_admin());
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Seed 50 technical questions for server-side grading
INSERT INTO public.quiz_questions (id, activity_id, prompt, options, correct_index, points, sort_order) VALUES
  ('q-101', '11111111-1111-1111-1111-111111111111', 'What does HTML stand for in web development?', '["HyperText Markup Language","High Tech Modern Language","Hyper Transfer Markup Logic","Home Tool Management Layout"]'::jsonb, 0, 10, 1),
  ('q-102', '11111111-1111-1111-1111-111111111111', 'Which CSS property is used to change the text color of an element?', '["font-color","text-style","color","fg-color"]'::jsonb, 2, 10, 2),
  ('q-103', '11111111-1111-1111-1111-111111111111', 'Which HTML tag is used to create a clickable hyperlink?', '["<link>","<a>","<href>","<url>"]'::jsonb, 1, 10, 3),
  ('q-104', '11111111-1111-1111-1111-111111111111', 'What does CSS stand for?', '["Creative Style Sheets","Cascading Style Sheets","Computer Style Syntax","Colorful System Styles"]'::jsonb, 1, 10, 4),
  ('q-105', '11111111-1111-1111-1111-111111111111', 'Which HTML tag is used to insert an image on a web page?', '["<picture>","<image>","<img>","<src>"]'::jsonb, 2, 10, 5),
  ('q-106', '11111111-1111-1111-1111-111111111111', 'In CSS, which symbol is used to select an element by its ID?', '[".","#","*","@"]'::jsonb, 1, 10, 6),
  ('q-107', '11111111-1111-1111-1111-111111111111', 'Which HTML tag defines the largest heading?', '["<h6>","<head>","<h1>","<header>"]'::jsonb, 2, 10, 7),
  ('q-108', '11111111-1111-1111-1111-111111111111', 'What does DOM stand for in browser JavaScript?', '["Document Object Model","Data Output Module","Dynamic Order Management","Display Object Markup"]'::jsonb, 0, 10, 8),
  ('q-109', '11111111-1111-1111-1111-111111111111', 'Which CSS property controls the space inside an element between its content and border?', '["margin","padding","spacing","gap"]'::jsonb, 1, 10, 9),
  ('q-110', '11111111-1111-1111-1111-111111111111', 'Which HTML attribute provides alternative text for an image if it fails to load?', '["title","alt","caption","fallback"]'::jsonb, 1, 10, 10),
  ('q-111', '11111111-1111-1111-1111-111111111111', 'Which of the following data types in Python is immutable (cannot be modified after creation)?', '["List","Tuple","Dictionary","Set"]'::jsonb, 1, 10, 11),
  ('q-112', '11111111-1111-1111-1111-111111111111', 'In JavaScript, which keyword is used to declare a variable whose value can be reassigned?', '["const","let","fixed","immutable"]'::jsonb, 1, 10, 12),
  ('q-113', '11111111-1111-1111-1111-111111111111', 'In Python, which keyword is used to define a function?', '["function","func","def","fn"]'::jsonb, 2, 10, 13),
  ('q-114', '11111111-1111-1111-1111-111111111111', 'What will `typeof []` return in JavaScript?', '["array","object","list","undefined"]'::jsonb, 1, 10, 14),
  ('q-115', '11111111-1111-1111-1111-111111111111', 'Which Python built-in function returns the number of items in a list or string?', '["count()","size()","len()","length()"]'::jsonb, 2, 10, 15),
  ('q-116', '11111111-1111-1111-1111-111111111111', 'In JavaScript, which operator checks both value AND type equality?', '["==","=","===","!="]'::jsonb, 2, 10, 16),
  ('q-117', '11111111-1111-1111-1111-111111111111', 'What does JSON stand for?', '["Java Standard Object Notation","JavaScript Object Notation","Joined Syntax Output Network","JavaScript Ordered Nodes"]'::jsonb, 1, 10, 17),
  ('q-118', '11111111-1111-1111-1111-111111111111', 'In Python, which symbol starts a single-line comment?', '["//","/*","#","--"]'::jsonb, 2, 10, 18),
  ('q-119', '11111111-1111-1111-1111-111111111111', 'Which JavaScript array method adds a new element to the end of an array?', '["push()","pop()","shift()","append()"]'::jsonb, 0, 10, 19),
  ('q-120', '11111111-1111-1111-1111-111111111111', 'What is the output of `bool(0)` in Python?', '["True","False","0","None"]'::jsonb, 1, 10, 20),
  ('q-121', '11111111-1111-1111-1111-111111111111', 'Which Git command records staged snapshots into the project commit history?', '["git push","git stage","git commit","git pull"]'::jsonb, 2, 10, 21),
  ('q-122', '11111111-1111-1111-1111-111111111111', 'Which Git command downloads the latest commits from a remote repository and merges them?', '["git pull","git push","git init","git status"]'::jsonb, 0, 10, 22),
  ('q-123', '11111111-1111-1111-1111-111111111111', 'Which Git command creates a copy of an existing remote repository onto your local machine?', '["git fork","git copy","git clone","git fetch"]'::jsonb, 2, 10, 23),
  ('q-124', '11111111-1111-1111-1111-111111111111', 'Which Git command shows modified, staged, and untracked files in your working directory?', '["git log","git status","git diff","git branch"]'::jsonb, 1, 10, 24),
  ('q-125', '11111111-1111-1111-1111-111111111111', 'In a Linux/macOS terminal, which command lists the files in the current directory?', '["cd","ls","pwd","mkdir"]'::jsonb, 1, 10, 25),
  ('q-126', '11111111-1111-1111-1111-111111111111', 'Which terminal command prints the current working directory path?', '["pwd","cd","whoami","echo"]'::jsonb, 0, 10, 26),
  ('q-127', '11111111-1111-1111-1111-111111111111', 'Which file in a Git repository lists files and folders that Git should ignore?', '[".gitkeep",".gitignore",".gitexclude",".env"]'::jsonb, 1, 10, 27),
  ('q-128', '11111111-1111-1111-1111-111111111111', 'Which command initializes a brand-new Git repository in the current folder?', '["git start","git new","git init","git create"]'::jsonb, 2, 10, 28),
  ('q-129', '11111111-1111-1111-1111-111111111111', 'In Node.js projects, which file lists the project dependencies and npm scripts?', '["config.xml","package.json","index.html","README.md"]'::jsonb, 1, 10, 29),
  ('q-130', '11111111-1111-1111-1111-111111111111', 'Which Git command stages a modified file for the next commit?', '["git add","git save","git stage-all","git track"]'::jsonb, 0, 10, 30),
  ('q-131', '11111111-1111-1111-1111-111111111111', 'What standard HTTP status code signifies that a web request succeeded?', '["200 OK","404 Not Found","500 Server Error","403 Forbidden"]'::jsonb, 0, 10, 31),
  ('q-132', '11111111-1111-1111-1111-111111111111', 'Which HTTP status code means the requested page or resource was not found?', '["200","301","404","503"]'::jsonb, 2, 10, 32),
  ('q-133', '11111111-1111-1111-1111-111111111111', 'Which protocol secures web traffic between a browser and a web server using encryption?', '["HTTP","FTP","HTTPS","Telnet"]'::jsonb, 2, 10, 33),
  ('q-134', '11111111-1111-1111-1111-111111111111', 'What does DNS stand for on the internet?', '["Domain Name System","Data Network Service","Digital Node Server","Dynamic Name Storage"]'::jsonb, 0, 10, 34),
  ('q-135', '11111111-1111-1111-1111-111111111111', 'What does URL stand for?', '["Universal Resource Link","Uniform Resource Locator","Unified Routing Layer","User Reference Link"]'::jsonb, 1, 10, 35),
  ('q-136', '11111111-1111-1111-1111-111111111111', 'Which SQL clause is used to filter records and return only rows that satisfy a condition?', '["ORDER BY","GROUP BY","WHERE","HAVING"]'::jsonb, 2, 10, 36),
  ('q-137', '11111111-1111-1111-1111-111111111111', 'Which SQL statement is used to retrieve data from a database table?', '["GET","FETCH","SELECT","READ"]'::jsonb, 2, 10, 37),
  ('q-138', '11111111-1111-1111-1111-111111111111', 'In relational databases, what uniquely identifies each row in a table?', '["Foreign Key","Primary Key","Index Key","Sort Key"]'::jsonb, 1, 10, 38),
  ('q-139', '11111111-1111-1111-1111-111111111111', 'Which SQL keyword sorts query results in ascending or descending order?', '["SORT BY","ORDER BY","ARRANGE BY","GROUP BY"]'::jsonb, 1, 10, 39),
  ('q-140', '11111111-1111-1111-1111-111111111111', 'Which port number is the default for standard HTTPS traffic?', '["21","80","443","8080"]'::jsonb, 2, 10, 40),
  ('q-141', '11111111-1111-1111-1111-111111111111', 'Which fundamental data structure follows the First-In, First-Out (FIFO) principle?', '["Stack","Queue","Binary Search Tree","Graph"]'::jsonb, 1, 10, 41),
  ('q-142', '11111111-1111-1111-1111-111111111111', 'Which data structure follows the Last-In, First-Out (LIFO) principle?', '["Queue","Stack","Linked List","Hash Table"]'::jsonb, 1, 10, 42),
  ('q-143', '11111111-1111-1111-1111-111111111111', 'What does RAM stand for in computer hardware?', '["Random Access Memory","Readily Actionable Module","Rapid Array Memory","Read And Modify"]'::jsonb, 0, 10, 43),
  ('q-144', '11111111-1111-1111-1111-111111111111', 'What is the time complexity of accessing an element in an array by its index?', '["O(1) - Constant Time","O(n) - Linear Time","O(log n) - Logarithmic Time","O(n^2) - Quadratic Time"]'::jsonb, 0, 10, 44),
  ('q-145', '11111111-1111-1111-1111-111111111111', 'How many bits are in 1 byte?', '["4 bits","8 bits","16 bits","32 bits"]'::jsonb, 1, 10, 45),
  ('q-146', '11111111-1111-1111-1111-111111111111', 'Which number system uses only the digits 0 and 1?', '["Decimal","Octal","Hexadecimal","Binary"]'::jsonb, 3, 10, 46),
  ('q-147', '11111111-1111-1111-1111-111111111111', 'What is the time complexity of Binary Search on a sorted array of n elements?', '["O(1)","O(log n)","O(n)","O(n log n)"]'::jsonb, 1, 10, 47),
  ('q-148', '11111111-1111-1111-1111-111111111111', 'What does CPU stand for?', '["Central Processing Unit","Core Program Utility","Computer Power Unit","Central Peripheral User"]'::jsonb, 0, 10, 48),
  ('q-149', '11111111-1111-1111-1111-111111111111', 'What does API stand for in software engineering?', '["Application Programming Interface","Automated Program Integration","Advanced Protocol Index","Application Process Indicator"]'::jsonb, 0, 10, 49),
  ('q-150', '11111111-1111-1111-1111-111111111111', 'In Boolean logic, what is the result of `true AND false`?', '["true","false","null","1"]'::jsonb, 1, 10, 50)
ON CONFLICT (id) DO NOTHING;

-- Attach shared event_session_id across existing core tables
ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS event_session_id UUID REFERENCES public.event_sessions(id) ON DELETE SET NULL DEFAULT 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

ALTER TABLE public.participants
  ADD COLUMN IF NOT EXISTS event_session_id UUID REFERENCES public.event_sessions(id) ON DELETE SET NULL DEFAULT 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

ALTER TABLE public.quiz_attempts
  ADD COLUMN IF NOT EXISTS event_session_id UUID REFERENCES public.event_sessions(id) ON DELETE SET NULL DEFAULT 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

ALTER TABLE public.quiz_results
  ADD COLUMN IF NOT EXISTS event_session_id UUID REFERENCES public.event_sessions(id) ON DELETE SET NULL DEFAULT 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  ADD COLUMN IF NOT EXISTS answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.points_transactions
  ADD COLUMN IF NOT EXISTS event_session_id UUID REFERENCES public.event_sessions(id) ON DELETE SET NULL DEFAULT 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

ALTER TABLE public.leaderboard
  ADD COLUMN IF NOT EXISTS event_session_id UUID REFERENCES public.event_sessions(id) ON DELETE SET NULL DEFAULT 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

ALTER TABLE public.winner_declarations
  ADD COLUMN IF NOT EXISTS event_session_id UUID REFERENCES public.event_sessions(id) ON DELETE SET NULL DEFAULT 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

UPDATE public.teams SET event_session_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' WHERE event_session_id IS NULL;
UPDATE public.participants SET event_session_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' WHERE event_session_id IS NULL;
UPDATE public.quiz_attempts SET event_session_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' WHERE event_session_id IS NULL;
UPDATE public.quiz_results SET event_session_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' WHERE event_session_id IS NULL;
UPDATE public.points_transactions SET event_session_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' WHERE event_session_id IS NULL;
UPDATE public.leaderboard SET event_session_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' WHERE event_session_id IS NULL;
UPDATE public.winner_declarations SET event_session_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' WHERE event_session_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_participants_event_session ON public.participants(event_session_id);
CREATE INDEX IF NOT EXISTS idx_leaderboard_event_session ON public.leaderboard(event_session_id, total_points DESC);
CREATE INDEX IF NOT EXISTS idx_points_tx_event_session ON public.points_transactions(event_session_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quiz_results_event_session ON public.quiz_results(event_session_id, participant_id);
CREATE INDEX IF NOT EXISTS idx_quiz_questions_activity ON public.quiz_questions(activity_id, is_active);

-- Update leaderboard trigger so event_session_id is always kept in sync
CREATE OR REPLACE FUNCTION public.sync_leaderboard_on_transaction()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  delta_online INTEGER := 0;
  delta_offline INTEGER := 0;
  resolved_session UUID;
BEGIN
  IF NEW.transaction_type = 'quiz_award' THEN
    delta_online := NEW.points;
  ELSIF NEW.transaction_type IN ('offline_award', 'bonus', 'deduction', 'manual_correction') THEN
    delta_offline := NEW.points;
  END IF;

  SELECT COALESCE(NEW.event_session_id, p.event_session_id, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid)
  INTO resolved_session
  FROM public.participants p
  WHERE p.id = NEW.participant_id;

  INSERT INTO public.leaderboard (
    participant_id,
    event_session_id,
    total_points,
    online_points,
    offline_points,
    last_updated_at
  )
  VALUES (
    NEW.participant_id,
    resolved_session,
    NEW.points,
    delta_online,
    delta_offline,
    NOW()
  )
  ON CONFLICT (participant_id) DO UPDATE SET
    event_session_id = COALESCE(EXCLUDED.event_session_id, public.leaderboard.event_session_id),
    total_points = public.leaderboard.total_points + EXCLUDED.total_points,
    online_points = public.leaderboard.online_points + EXCLUDED.online_points,
    offline_points = public.leaderboard.offline_points + EXCLUDED.offline_points,
    last_updated_at = NOW();

  RETURN NEW;
END;
$function$;

-- Enable Supabase Realtime with FULL replica identity for filtered cross-device subscriptions
ALTER TABLE public.leaderboard REPLICA IDENTITY FULL;
ALTER TABLE public.points_transactions REPLICA IDENTITY FULL;
ALTER TABLE public.quiz_results REPLICA IDENTITY FULL;
ALTER TABLE public.event_sessions REPLICA IDENTITY FULL;
ALTER TABLE public.activities REPLICA IDENTITY FULL;
ALTER TABLE public.winner_declarations REPLICA IDENTITY FULL;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'leaderboard',
    'points_transactions',
    'quiz_results',
    'event_sessions',
    'activities',
    'winner_declarations'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.resolve_event_session_by_password_hash(p_hash TEXT)
RETURNS TABLE (
  id UUID,
  event_code VARCHAR,
  event_name VARCHAR,
  activity_id UUID,
  status VARCHAR,
  quiz_mode VARCHAR,
  current_question_index INTEGER,
  allow_multiple_attempts BOOLEAN,
  is_default_public BOOLEAN,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT es.id, es.event_code, es.event_name, es.activity_id, es.status,
         es.quiz_mode, es.current_question_index, es.allow_multiple_attempts,
         es.is_default_public, es.started_at, es.ended_at
  FROM private.event_session_passwords esp
  JOIN public.event_sessions es ON es.id = esp.session_id
  WHERE esp.password_hash = p_hash
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.resolve_event_session_by_password_hash(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_event_session_by_password_hash(TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.set_event_session_password(p_session_id UUID, p_hash TEXT)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  INSERT INTO private.event_session_passwords (session_id, password_hash)
  VALUES (p_session_id, p_hash)
  ON CONFLICT (session_id) DO UPDATE SET password_hash = EXCLUDED.password_hash;
$$;

REVOKE ALL ON FUNCTION public.set_event_session_password(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_event_session_password(UUID, TEXT) TO service_role;
