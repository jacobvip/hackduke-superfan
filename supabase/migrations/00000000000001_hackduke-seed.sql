-- =============================================================================
-- HackDuke Seed Data — Duke & UNC
-- =============================================================================

-- Duke University
INSERT INTO public.schools (id, name, mascot, primary_color, secondary_color, rivals, conference, subreddits, keywords)
VALUES (
  'aaaa0000-d0c1-4000-8000-000000000001',
  'Duke University',
  'Blue Devils',
  '#003087',
  '#FFFFFF',
  '["UNC", "NC State", "Wake Forest"]'::jsonb,
  'ACC',
  '["r/duke", "r/cameroncrazies", "r/CollegeBasketball"]'::jsonb,
  '{
    "hashtags": ["#GoDuke", "#BlueDevils", "#CameronCrazies"],
    "search_terms": ["Duke", "Blue Devils"],
    "beat_reporters": ["@DavidHaleESPN", "@GarrettAlbertACC"],
    "espn_team_ids": {"mens-basketball": "150", "football": "150"}
  }'::jsonb
)
ON CONFLICT DO NOTHING;

-- University of North Carolina
INSERT INTO public.schools (id, name, mascot, primary_color, secondary_color, rivals, conference, subreddits, keywords)
VALUES (
  'aaaa0000-d0c2-4000-8000-000000000002',
  'University of North Carolina',
  'Tar Heels',
  '#7BAFD4',
  '#FFFFFF',
  '["Duke", "NC State", "Wake Forest"]'::jsonb,
  'ACC',
  '["r/tarheels", "r/UNC", "r/CollegeBasketball"]'::jsonb,
  '{
    "hashtags": ["#GoHeels", "#TarHeels", "#UNCBasketball"],
    "search_terms": ["UNC", "Tar Heels", "North Carolina"],
    "beat_reporters": ["@InsideCarolina", "@ChapelBoro"],
    "espn_team_ids": {"mens-basketball": "153", "football": "153"}
  }'::jsonb
)
ON CONFLICT DO NOTHING;

-- Add Duke and UNC scrape sources
INSERT INTO scrape_sources (subreddit, display_name, category, scrape_interval_minutes, sort) VALUES
  ('duke', 'Duke Blue Devils', 'team', 60, 'hot'),
  ('cameroncrazies', 'Cameron Crazies', 'team', 60, 'hot'),
  ('tarheels', 'UNC Tar Heels', 'team', 60, 'hot'),
  ('UNC', 'UNC', 'team', 60, 'hot')
ON CONFLICT (subreddit) DO NOTHING;
