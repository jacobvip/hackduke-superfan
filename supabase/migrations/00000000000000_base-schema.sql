-- =============================================================================
-- Superfan Video Studio — Consolidated Base Schema
-- =============================================================================
-- This single migration creates the full database schema from scratch.
-- All incremental ALTER TABLEs have been folded into the CREATE TABLEs.
-- =============================================================================

-- =============================================================================
-- Extensions
-- =============================================================================
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

-- =============================================================================
-- 1. Schools
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  mascot text,
  primary_color text,
  secondary_color text,
  rivals jsonb DEFAULT '[]'::jsonb,
  info_json jsonb DEFAULT '{}'::jsonb,
  subreddits jsonb DEFAULT '[]',
  conference text,
  keywords jsonb DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 2. Profiles (characters)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE,
  school_id uuid REFERENCES public.schools(id) ON DELETE SET NULL,
  preview_image_path text,
  char_soul_md text DEFAULT '',
  scene_rules_md text DEFAULT '',
  workflow_md text DEFAULT '',
  variables_schema jsonb DEFAULT '[]'::jsonb,
  initial_images jsonb DEFAULT '[]'::jsonb,
  personality_traits jsonb DEFAULT '[]'::jsonb,
  catchphrases jsonb DEFAULT '[]'::jsonb,
  elevenlabs_voice_id text,
  elevenlabs_voice_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

-- =============================================================================
-- 3. Profile Assets
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.profile_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  setting text NOT NULL CHECK (setting IN ('office', 'stadium', 'living', 'arena')),
  storage_path text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 4. Stories
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.stories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid REFERENCES public.schools(id) ON DELETE SET NULL,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  title text NOT NULL,
  url text,
  source text,
  category text,
  score int NOT NULL DEFAULT 0,
  raw jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 5. Test Runs (must exist before generation_jobs FK)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.test_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  status text NOT NULL DEFAULT 'running'
    CHECK (status IN ('running', 'done', 'failed')),
  scenario_ids jsonb NOT NULL DEFAULT '[]',
  job_ids jsonb NOT NULL DEFAULT '[]',
  summary jsonb DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

-- =============================================================================
-- 6. Generation Jobs
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.generation_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  school_id uuid REFERENCES public.schools(id) ON DELETE SET NULL,
  story_id uuid REFERENCES public.stories(id) ON DELETE SET NULL,
  topic text,
  pipeline text NOT NULL DEFAULT 'veo3' CHECK (pipeline IN ('veo3', 'elevenlabs_ltx2')),
  variables jsonb DEFAULT '{}'::jsonb,
  script_json jsonb,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'queued', 'running', 'uploading', 'scene_review', 'voice_replacing', 'done', 'failed')),
  progress int NOT NULL DEFAULT 0,
  output_video_path text,
  output_video_url text,
  error_message text,
  worker_lease_until timestamptz,
  kie_task_ids jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Promoted from variables JSONB
  aspect_ratio text NOT NULL DEFAULT '16:9',
  scene_video_urls jsonb NOT NULL DEFAULT '{}',
  stitched_video_url text,
  traits jsonb NOT NULL DEFAULT '[]',
  catchphrases jsonb NOT NULL DEFAULT '[]',
  selected_image_path text,
  -- Scene prompts (exact prompts sent to KIE.AI)
  scene_prompts jsonb DEFAULT '{}',
  -- Scene evaluations
  scene_evaluations jsonb DEFAULT '{}',
  test_run_id uuid REFERENCES public.test_runs(id) ON DELETE SET NULL,
  -- Rap battle support
  profile_id_b uuid REFERENCES public.profiles(id),
  school_id_b uuid REFERENCES public.schools(id),
  rap_battle_ammo jsonb DEFAULT '{}'::jsonb,
  rap_audio_url text,
  rap_lyrics jsonb DEFAULT '{}'::jsonb,
  format text DEFAULT 'standard',
  -- Timestamps
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz
);

COMMENT ON COLUMN generation_jobs.scene_prompts IS
  'Stores the exact final prompt sent to KIE.AI per scene. Keyed by 1-indexed scene number string, e.g. {"1": "prompt text...", "2": "..."}. Written by generate-veo-video, advance-scene, and redo-scene edge functions after calling rewritePrompt.';

CREATE INDEX IF NOT EXISTS idx_generation_jobs_format ON generation_jobs(format);
CREATE INDEX IF NOT EXISTS idx_generation_jobs_profile_id_b ON generation_jobs(profile_id_b);

-- =============================================================================
-- 7. Test Scenarios
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.test_scenarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES profiles(id),
  school_id uuid REFERENCES schools(id),
  name text NOT NULL,
  story_headline text NOT NULL,
  story_body text NOT NULL,
  topic text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 8. Scrape Sources
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.scrape_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subreddit text NOT NULL UNIQUE,
  display_name text,
  category text NOT NULL DEFAULT 'general'
    CHECK (category IN ('general', 'team', 'conference', 'sport')),
  school_id uuid REFERENCES schools(id) ON DELETE SET NULL,
  scrape_interval_minutes int NOT NULL DEFAULT 60,
  sort text NOT NULL DEFAULT 'hot'
    CHECK (sort IN ('hot', 'new', 'top', 'rising')),
  last_scraped_at timestamptz,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 9. Sports Intel
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.sports_intel (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid REFERENCES scrape_sources(id) ON DELETE CASCADE,
  reddit_id text NOT NULL UNIQUE,
  content_type text NOT NULL CHECK (content_type IN ('post', 'comment')),
  -- Content
  title text,
  body text NOT NULL,
  author text,
  subreddit text NOT NULL,
  permalink text,
  flair text,
  -- Engagement
  score int NOT NULL DEFAULT 0,
  num_comments int DEFAULT 0,
  -- Thread structure
  thread_id text NOT NULL,
  parent_reddit_id text,
  parent_body text,
  depth int NOT NULL DEFAULT 0,
  -- AI-enriched fields
  mentions jsonb DEFAULT '[]',
  sentiment text,
  -- Vector embedding
  embed_text text,
  embedding extensions.vector(1536),
  -- Timestamps
  posted_at timestamptz,
  scraped_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days')
);

-- Sports intel indexes
CREATE INDEX IF NOT EXISTS idx_sports_intel_embedding ON sports_intel
  USING hnsw (embedding extensions.vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_sports_intel_subreddit ON sports_intel (subreddit);
CREATE INDEX IF NOT EXISTS idx_sports_intel_thread ON sports_intel (thread_id);
CREATE INDEX IF NOT EXISTS idx_sports_intel_expires ON sports_intel (expires_at);
CREATE INDEX IF NOT EXISTS idx_sports_intel_score ON sports_intel (score DESC);
CREATE INDEX IF NOT EXISTS idx_sports_intel_posted ON sports_intel (posted_at DESC);
CREATE INDEX IF NOT EXISTS idx_sports_intel_unprocessed ON sports_intel (scraped_at)
  WHERE embedding IS NULL;
CREATE INDEX IF NOT EXISTS idx_sports_intel_sub_type_score
  ON sports_intel (subreddit, content_type, score DESC);

-- =============================================================================
-- 10. Allowed Domains
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.allowed_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  domain text UNIQUE NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- =============================================================================
-- 11. Feedback
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message text NOT NULL CHECK (char_length(trim(message)) > 0 AND char_length(message) <= 5000),
  page_route text NOT NULL,
  page_label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_feedback_user_created ON public.feedback (user_id, created_at DESC);

-- =============================================================================
-- 12. User Roles
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  is_admin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 13. API Usage Log
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.api_usage_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  job_id uuid REFERENCES public.generation_jobs(id) ON DELETE SET NULL,
  edge_function text NOT NULL,
  api_provider text NOT NULL,
  model text,
  prompt_tokens integer,
  completion_tokens integer,
  duration_ms integer,
  estimated_cost_cents numeric NOT NULL DEFAULT 0,
  metadata jsonb
);

CREATE INDEX IF NOT EXISTS idx_api_usage_log_created_at
  ON public.api_usage_log(created_at);
CREATE INDEX IF NOT EXISTS idx_api_usage_log_job_id
  ON public.api_usage_log(job_id);
CREATE INDEX IF NOT EXISTS idx_api_usage_log_provider_created
  ON public.api_usage_log(api_provider, created_at);

-- =============================================================================
-- 14. Update Views
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.update_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  update_date text NOT NULL,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, update_date)
);

CREATE INDEX IF NOT EXISTS idx_update_views_user ON public.update_views (user_id);

-- =============================================================================
-- 15. Evergreen Content Formulas
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.evergreen_formulas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  description text NOT NULL,
  prompt_template text NOT NULL,
  emotional_tones text[] NOT NULL DEFAULT '{}',
  data_requirements text[] NOT NULL DEFAULT '{}',
  scheduling_notes text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.evergreen_ideas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  school_id uuid REFERENCES schools(id),
  formula_id uuid REFERENCES evergreen_formulas(id),
  title text NOT NULL,
  summary text NOT NULL,
  emotional_tone text NOT NULL,
  raw jsonb DEFAULT '{}'::jsonb,
  score integer DEFAULT 5 CHECK (score >= 1 AND score <= 10),
  used boolean DEFAULT false,
  used_at timestamptz,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_evergreen_ideas_profile_unused
  ON public.evergreen_ideas (profile_id, used, created_at DESC);

-- =============================================================================
-- Storage Buckets
-- =============================================================================
INSERT INTO storage.buckets (id, name, public) VALUES ('characters', 'characters', true) ON CONFLICT DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('generations', 'generations', true) ON CONFLICT DO NOTHING;

-- =============================================================================
-- Storage RLS Policies
-- =============================================================================
CREATE POLICY "Public read characters" ON storage.objects FOR SELECT USING (bucket_id = 'characters');
CREATE POLICY "Public upload characters" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'characters');
CREATE POLICY "Public update characters" ON storage.objects FOR UPDATE TO public USING (bucket_id = 'characters') WITH CHECK (bucket_id = 'characters');
CREATE POLICY "Public read generations" ON storage.objects FOR SELECT USING (bucket_id = 'generations');
CREATE POLICY "Public upload generations" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'generations');

-- =============================================================================
-- RLS Policies — scrape_sources
-- =============================================================================
ALTER TABLE scrape_sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access on scrape_sources"
  ON scrape_sources FOR ALL
  USING (auth.role() = 'service_role');

CREATE POLICY "Authenticated users can read scrape_sources"
  ON scrape_sources FOR SELECT
  USING (auth.role() = 'authenticated');

-- =============================================================================
-- RLS Policies — sports_intel
-- =============================================================================
ALTER TABLE sports_intel ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access on sports_intel"
  ON sports_intel FOR ALL
  USING (auth.role() = 'service_role');

CREATE POLICY "Authenticated users can read sports_intel"
  ON sports_intel FOR SELECT
  USING (auth.role() = 'authenticated');

-- =============================================================================
-- RLS Policies — test_scenarios
-- =============================================================================
ALTER TABLE test_scenarios ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read test_scenarios"
  ON test_scenarios FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert test_scenarios"
  ON test_scenarios FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update test_scenarios"
  ON test_scenarios FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authenticated users can delete test_scenarios"
  ON test_scenarios FOR DELETE TO authenticated USING (true);
CREATE POLICY "Service role full access test_scenarios"
  ON test_scenarios FOR ALL TO service_role USING (true) WITH CHECK (true);

-- =============================================================================
-- RLS Policies — test_runs
-- =============================================================================
ALTER TABLE test_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read test_runs"
  ON test_runs FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert test_runs"
  ON test_runs FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update test_runs"
  ON test_runs FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authenticated users can delete test_runs"
  ON test_runs FOR DELETE TO authenticated USING (true);
CREATE POLICY "Service role full access test_runs"
  ON test_runs FOR ALL TO service_role USING (true) WITH CHECK (true);

-- =============================================================================
-- RLS Policies — allowed_domains
-- =============================================================================
ALTER TABLE public.allowed_domains ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access on allowed_domains"
  ON public.allowed_domains
  FOR SELECT
  USING (true);

-- =============================================================================
-- RLS Policies — feedback
-- =============================================================================
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can insert own feedback"
  ON public.feedback FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can read own feedback"
  ON public.feedback FOR SELECT
  USING (auth.uid() = user_id);

-- =============================================================================
-- RLS Policies — user_roles
-- =============================================================================
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own role" ON public.user_roles
  FOR SELECT USING (auth.uid() = user_id);

-- =============================================================================
-- RLS Policies — api_usage_log
-- =============================================================================
ALTER TABLE public.api_usage_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read api_usage_log"
  ON public.api_usage_log FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "Allow inserts for service role"
  ON public.api_usage_log FOR INSERT
  WITH CHECK (true);

-- =============================================================================
-- RLS Policies — update_views
-- =============================================================================
ALTER TABLE public.update_views ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own update views"
  ON public.update_views FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own update views"
  ON public.update_views FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- =============================================================================
-- RLS Policies — evergreen_formulas
-- =============================================================================
ALTER TABLE public.evergreen_formulas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read formulas"
  ON public.evergreen_formulas FOR SELECT
  TO authenticated USING (true);

CREATE POLICY "Service role can manage formulas"
  ON public.evergreen_formulas FOR ALL
  TO service_role USING (true);

-- =============================================================================
-- RLS Policies — evergreen_ideas
-- =============================================================================
ALTER TABLE public.evergreen_ideas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read ideas"
  ON public.evergreen_ideas FOR SELECT
  TO authenticated USING (true);

CREATE POLICY "Authenticated users can insert ideas"
  ON public.evergreen_ideas FOR INSERT
  TO authenticated WITH CHECK (true);

CREATE POLICY "Authenticated users can update ideas"
  ON public.evergreen_ideas FOR UPDATE
  TO authenticated USING (true);

CREATE POLICY "Service role can manage ideas"
  ON public.evergreen_ideas FOR ALL
  TO service_role USING (true);

-- =============================================================================
-- Database Functions — Sports Intel
-- =============================================================================

-- Similarity search
CREATE OR REPLACE FUNCTION match_sports_intel(
  query_embedding extensions.vector(1536),
  match_threshold float DEFAULT 0.65,
  match_count int DEFAULT 10,
  filter_subreddits text[] DEFAULT NULL,
  min_score int DEFAULT 0
)
RETURNS TABLE (
  id uuid, content_type text, title text, body text,
  subreddit text, score int, num_comments int,
  thread_id text, parent_body text, depth int,
  sentiment text, mentions jsonb,
  posted_at timestamptz, similarity float
)
LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY
  SELECT
    si.id, si.content_type, si.title, si.body,
    si.subreddit, si.score, si.num_comments,
    si.thread_id, si.parent_body, si.depth,
    si.sentiment, si.mentions,
    si.posted_at,
    1 - (si.embedding <=> query_embedding) AS similarity
  FROM sports_intel si
  WHERE si.expires_at > now()
    AND si.embedding IS NOT NULL
    AND 1 - (si.embedding <=> query_embedding) >= match_threshold
    AND si.score >= min_score
    AND (filter_subreddits IS NULL OR si.subreddit = ANY(filter_subreddits))
  ORDER BY si.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- Cleanup expired intel
CREATE OR REPLACE FUNCTION cleanup_expired_intel()
RETURNS int
LANGUAGE plpgsql AS $$
DECLARE
  deleted_count int;
BEGIN
  DELETE FROM sports_intel
  WHERE expires_at < now();
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

-- =============================================================================
-- Database Functions — Cost Analytics
-- =============================================================================

-- KPI summary
CREATE OR REPLACE FUNCTION get_cost_kpis()
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object(
    'today_cents', COALESCE((
      SELECT SUM(estimated_cost_cents) FROM api_usage_log
      WHERE created_at >= date_trunc('day', now())
    ), 0),
    'this_week_cents', COALESCE((
      SELECT SUM(estimated_cost_cents) FROM api_usage_log
      WHERE created_at >= date_trunc('week', now())
    ), 0),
    'this_month_cents', COALESCE((
      SELECT SUM(estimated_cost_cents) FROM api_usage_log
      WHERE created_at >= date_trunc('month', now())
    ), 0),
    'avg_cost_per_video_cents', COALESCE((
      SELECT AVG(video_cost) FROM (
        SELECT SUM(estimated_cost_cents) as video_cost
        FROM api_usage_log WHERE job_id IS NOT NULL
        GROUP BY job_id
      ) sub
    ), 0),
    'total_videos', (
      SELECT COUNT(*) FROM generation_jobs WHERE status = 'done'
    )
  );
$$;

-- Trend data
CREATE OR REPLACE FUNCTION get_cost_trend(p_period text)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  FROM (
    SELECT
      to_char(date_trunc(
        CASE p_period
          WHEN 'daily' THEN 'day'
          WHEN 'weekly' THEN 'week'
          WHEN 'monthly' THEN 'month'
        END, created_at
      ), CASE p_period
        WHEN 'daily' THEN 'Mon DD'
        WHEN 'weekly' THEN 'Mon DD'
        WHEN 'monthly' THEN 'Mon YYYY'
      END) as period_label,
      SUM(estimated_cost_cents)::float as total_cents
    FROM api_usage_log
    WHERE created_at >= now() - CASE p_period
      WHEN 'daily' THEN interval '14 days'
      WHEN 'weekly' THEN interval '12 weeks'
      WHEN 'monthly' THEN interval '12 months'
    END
    GROUP BY 1
    ORDER BY MIN(created_at)
  ) t;
$$;

-- Top cost drivers
CREATE OR REPLACE FUNCTION get_cost_drivers(p_period text)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  FROM (
    WITH totals AS (
      SELECT api_provider, COALESCE(model, '') as model,
             SUM(estimated_cost_cents)::float as total_cents
      FROM api_usage_log
      WHERE created_at >= now() - CASE p_period
        WHEN 'daily' THEN interval '14 days'
        WHEN 'weekly' THEN interval '12 weeks'
        WHEN 'monthly' THEN interval '12 months'
      END
      GROUP BY api_provider, model
    ),
    grand_total AS (SELECT GREATEST(SUM(total_cents), 1) as gt FROM totals)
    SELECT t.api_provider, t.model, t.total_cents,
           ROUND((t.total_cents / g.gt * 100)::numeric, 1)::float as percentage
    FROM totals t, grand_total g
    ORDER BY t.total_cents DESC
  ) t;
$$;

-- Provider breakdown
CREATE OR REPLACE FUNCTION get_cost_by_api()
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  FROM (
    SELECT api_provider, model,
           COUNT(*)::int as call_count,
           SUM(estimated_cost_cents)::float as total_cents,
           ROUND(AVG(estimated_cost_cents)::numeric, 3)::float as avg_cents_per_call
    FROM api_usage_log
    GROUP BY api_provider, model
    ORDER BY SUM(estimated_cost_cents) DESC
  ) t;
$$;

-- Per-video cost with pagination
CREATE OR REPLACE FUNCTION get_cost_by_video(p_page int DEFAULT 1)
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object(
    'avg_cost_per_video_cents', COALESCE((
      SELECT AVG(video_cost)::float FROM (
        SELECT SUM(estimated_cost_cents) as video_cost
        FROM api_usage_log WHERE job_id IS NOT NULL
        GROUP BY job_id
      ) sub
    ), 0),
    'total_count', (
      SELECT COUNT(DISTINCT job_id) FROM api_usage_log WHERE job_id IS NOT NULL
    ),
    'videos', COALESCE((
      SELECT jsonb_agg(row_to_json(t))
      FROM (
        SELECT
          a.job_id,
          COALESCE(p.name, 'Unknown') as profile_name,
          COALESCE(s.title, j.script_json->0->>'topic', 'Untitled') as story_title,
          j.created_at,
          COALESCE(jsonb_array_length(j.script_json), 0)::int as scene_count,
          COUNT(*) FILTER (WHERE a.edge_function = 'redo-scene')::int as redo_count,
          SUM(a.estimated_cost_cents)::float as total_cents
        FROM api_usage_log a
        JOIN generation_jobs j ON j.id = a.job_id
        LEFT JOIN profiles p ON p.id = j.profile_id
        LEFT JOIN stories s ON s.id = j.story_id
        WHERE a.job_id IS NOT NULL
        GROUP BY a.job_id, p.name, s.title, j.script_json, j.created_at
        ORDER BY j.created_at DESC
        LIMIT 20 OFFSET ((p_page - 1) * 20)
      ) t
    ), '[]'::jsonb)
  );
$$;

-- =============================================================================
-- Seed Data — Scrape Sources
-- =============================================================================
INSERT INTO scrape_sources (subreddit, display_name, category, scrape_interval_minutes, sort) VALUES
  -- Tier 1: General
  ('CollegeBasketball', 'College Basketball', 'general', 30, 'hot'),
  ('CFB', 'College Football', 'general', 30, 'hot'),
  -- Tier 2: Conferences
  ('SEC', 'SEC', 'conference', 60, 'hot'),
  ('Big12', 'Big 12', 'conference', 60, 'hot'),
  ('BigTen', 'Big Ten', 'conference', 60, 'hot'),
  ('ACC', 'ACC', 'conference', 60, 'hot'),
  ('Pac12', 'Pac-12', 'conference', 60, 'hot'),
  -- Supplementary
  ('collegebaseball', 'College Baseball', 'sport', 120, 'hot'),
  ('CFBRecruiting', 'CFB Recruiting', 'general', 120, 'hot'),
  ('NFL_Draft', 'NFL Draft', 'general', 120, 'hot')
ON CONFLICT (subreddit) DO NOTHING;

-- =============================================================================
-- Seed Data — Evergreen Content Formulas
-- =============================================================================
INSERT INTO public.evergreen_formulas (slug, name, description, prompt_template, emotional_tones, data_requirements, scheduling_notes) VALUES

('rivalry-roast', 'Rivalry Roast', 'Character trash-talks a specific rival using historical losses, embarrassing stats, and fan memes',
'Generate a video idea where the character delivers a passionate trash-talk monologue about {{rival_name}}.

The idea must reference SPECIFIC historical moments between {{school_name}} and {{rival_name}} — real scores, real games, real embarrassing losses for the rival. Use fan community language and memes when available.

The character should be cocky, relentless, and having the time of their life roasting the rival. Think finger-wagging, smug grins, leaning into the camera.

TRENDING CONTEXT (use if relevant): {{trending_topics}}

Make the trash talk SPECIFIC — not generic "you guys stink" but referencing actual events, stats, or fan inside jokes about the rivalry.',
ARRAY['trash_talk', 'hype'],
ARRAY['school.rivals', 'content_pillars', 'catchphrases'],
'Best before rivalry games, but offseason trash talk is a beloved tradition that works year-round'),

('mount-rushmore', 'Mount Rushmore / Hot Take Rankings', 'Character debates their top 5 players, moments, coaches, or games of all time',
'Generate a video idea where the character passionately defends their "Mount Rushmore" or Top 5 ranking for {{school_name}}.

Pick a specific category to rank: greatest players, best games, most iconic moments, best coaches, greatest upsets, etc.

The character should have STRONG opinions and be ready to fight anyone who disagrees. Include at least one controversial pick that will spark debate. Reference specific names, years, stats, and moments.

TRENDING CONTEXT (use if relevant): {{trending_topics}}

The idea should make fans immediately want to comment with their own list.',
ARRAY['pride', 'vindication', 'hype'],
ARRAY['school_history', 'content_pillars', 'player_names'],
'Fully evergreen — works any day, any season'),

('classic-moment-react', 'Classic Moment React', 'Character reacts as if live to a legendary game moment or historic upset from team history',
'Generate a video idea where the character reacts IN REAL TIME (as if watching it happen right now) to a legendary moment in {{school_name}} history.

Pick a SPECIFIC historic moment — a famous game, a championship win, a legendary play, a historic upset. The character should go through the full emotional arc: anticipation → tension → eruption of joy (or devastation, depending on the moment).

Reference the exact score, the player who made the play, the year, and the stakes.

TRENDING CONTEXT (use if relevant): {{trending_topics}}

The reaction should feel AUTHENTIC — like the character is genuinely experiencing it for the first time.',
ARRAY['celebration', 'pride', 'hype'],
ARRAY['school_history', 'milestone_events', 'legendary_players'],
'Fully evergreen, especially powerful on anniversaries of the event'),

('fan-rant', 'The Fan Rant', 'Character goes on a passionate rant about something that frustrates every fan of the team',
'Generate a video idea where the character goes on a relatable rant about a recurring frustration that every {{school_name}} fan knows too well.

This should be something SPECIFIC to {{school_name}} — not generic sports complaints. Think: a coaching tendency that drives fans crazy, a position group that always underperforms, a scheduling gripe, a conference politics issue, a recurring heartbreak pattern.

The character should start calm and build to full exasperation. The rant should be so relatable that fans watch it nodding their heads the whole time.

TRENDING CONTEXT (use if relevant): {{trending_topics}}

The best rants are the ones where EVERY fan of the team has felt the same frustration but nobody has put it into words this well.',
ARRAY['frustration', 'anxiety'],
ARRAY['content_pillars', 'catchphrases', 'recurring_narratives'],
'Fully evergreen — fan frustrations are timeless'),

('iykyk', 'If You Know, You Know (IYKYK)', 'Character references deep-cut insider knowledge only true fans understand',
'Generate a video idea built around insider references that only true {{school_name}} fans would understand.

Include a mix of: campus traditions, gameday rituals, fan chants, mascot lore, inside jokes from the fanbase, local landmarks, tailgate customs, or shared experiences that bond the community.

The character should deliver these with a knowing look — like they''re in on the secret. The video should make true fans feel seen and outsiders curious.

TRENDING CONTEXT (use if relevant): {{trending_topics}}

Reference at least 3-4 specific {{school_name}} insider items. Avoid anything that every college fan would know — it has to be SPECIFIC to this fanbase.',
ARRAY['pride', 'hype'],
ARRAY['school.info_json', 'catchphrases', 'content_pillars', 'source_subreddits'],
'Fully evergreen, great for building new fan connections'),

('bold-predictions', 'Bold Predictions', 'Character makes bold, specific predictions delivered with maximum confidence',
'Generate a video idea where the character makes BOLD, specific predictions about {{school_name}} athletics.

Predictions should be concrete and falsifiable — not vague ("they''ll be good"). Think: specific win totals, player breakout predictions, game-by-game calls, conference championship predictions, or recruiting class predictions.

The character should be 100% confident and almost daring the audience to disagree. The boldness is the entertainment.

TRENDING CONTEXT (use if relevant): {{trending_topics}}

Include 3-5 specific predictions with enough detail that fans can come back and check the receipts later.',
ARRAY['hype', 'anxiety', 'vindication'],
ARRAY['content_pillars', 'recruiting_data', 'conference_context'],
'Best in offseason/preseason, but bold mid-season predictions also work'),

('fan-confessions', 'Fan Confessions / Unpopular Opinions', 'Character shares unpopular opinions or guilty pleasures about their own team',
'Generate a video idea where the character admits to unpopular opinions or guilty pleasures about {{school_name}}.

These should be takes that most fans of the team would disagree with — but the character says them anyway. Think: defending a controversial coach, admitting a rival player is actually good, confessing to a superstition, acknowledging a weakness most fans ignore, or having a hot take about team history.

The character should deliver these with a mix of vulnerability and defiance — like they know they''re going to get roasted but they''re saying it anyway.

TRENDING CONTEXT (use if relevant): {{trending_topics}}

Include 3-4 specific confessions that will spark immediate debate in the comments.',
ARRAY['anxiety', 'vindication', 'frustration'],
ARRAY['content_pillars', 'school_history', 'rival_data'],
'Fully evergreen — opinions never expire'),

('legend-spotlight', 'Legend Spotlight / Player Appreciation', 'Character pays tribute to a beloved player past or present',
'Generate a video idea where the character pays tribute to a specific legendary {{school_name}} player or figure.

Pick someone who is UNIVERSALLY loved by the fanbase — or someone underrated who deserves more recognition. Share their greatest moment, what they meant to the program, and why they''ll never be forgotten.

The character should show genuine emotion — this is a love letter from a superfan to someone who made them proud to be a {{school_name}} fan.

TRENDING CONTEXT (use if relevant): {{trending_topics}}

Reference specific stats, specific moments, specific games. Make the audience FEEL the importance of this person to the program.',
ARRAY['pride', 'celebration', 'hype'],
ARRAY['school_history', 'legendary_players', 'content_pillars'],
'Fully evergreen, extra powerful on player birthdays or jersey retirement anniversaries'),

('gameday-rituals', 'Gameday Rituals & Traditions', 'Character walks through team-specific gameday traditions and superstitions',
'Generate a video idea where the character walks through the complete {{school_name}} gameday experience — from morning to kickoff.

Include specific traditions, tailgate customs, campus landmarks, pre-game rituals, fight song moments, crowd chants, superstitions, and everything that makes gameday at {{school_name}} unique.

The character should be building excitement throughout — getting more and more hyped as they get closer to game time.

TRENDING CONTEXT (use if relevant): {{trending_topics}}

Reference SPECIFIC {{school_name}} traditions — not generic college football traditions. If you can swap in any other school''s name and it still works, it''s too generic.',
ARRAY['hype', 'pride'],
ARRAY['school.info_json', 'school_colors', 'mascot', 'content_pillars'],
'Fully evergreen, peaks before game days but works anytime'),

('rival-fan-impression', 'Rival Fan Impression', 'Character impersonates/mocks how a rival fan reacts to losses and delusions',
'Generate a video idea where the character does an IMPRESSION of a typical {{rival_name}} fan — exaggerated for comedy.

The impression should mock specific behaviors: their excuses after losses, their delusional preseason predictions, their trash talk patterns, their gameday habits, or their social media behavior.

The character should switch into "rival fan mode" with exaggerated mannerisms and then break character to laugh at them.

TRENDING CONTEXT (use if relevant): {{trending_topics}}

The impression should be based on REAL stereotypes about {{rival_name}} fans — things that {{school_name}} fans would immediately recognize and find hilarious.',
ARRAY['trash_talk', 'celebration'],
ARRAY['school.rivals', 'rival_stereotypes', 'catchphrases'],
'Best after rival losses, but generic rival fan behavior parodies work year-round');
