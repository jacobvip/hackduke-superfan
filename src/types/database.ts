export interface School {
  id: string;
  name: string;
  mascot: string | null;
  primary_color: string | null;
  secondary_color: string | null;
  rivals: string[];
  info_json: Record<string, unknown>;
  created_at: string;
}

export interface Profile {
  id: string;
  name: string;
  slug: string | null;
  school_id: string | null;
  preview_image_path: string | null;
  char_soul_md: string;
  scene_rules_md: string;
  workflow_md: string;
  variables_schema: VariableField[];
  initial_images: string[];
  personality_traits: string[];
  catchphrases: string[];
  elevenlabs_voice_id?: string | null;
  elevenlabs_voice_name?: string | null;
  created_at: string;
  deleted_at: string | null;
  school?: School | null;
}

export interface VariableField {
  key: string;
  type: "enum" | "slider" | "bool" | "int" | "text";
  label: string;
  default: unknown;
  options?: string[];
  min?: number;
  max?: number;
  helpText?: string;
  affects?: string;
}

export interface ProfileAsset {
  id: string;
  profile_id: string;
  setting: "office" | "stadium" | "living" | "arena";
  storage_path: string;
  created_at: string;
}

export interface Story {
  id: string;
  school_id: string | null;
  profile_id: string | null;
  title: string;
  url: string | null;
  source: string | null;
  category: string | null;
  score: number;
  raw: Record<string, unknown>;
  created_at: string;
}

export interface WordAction {
  word: string;
  wordIndex: number;
  action: string;
}

export interface ScriptScene {
  sceneNumber: number;
  name: string;
  dialogue: string;
  emotion: string;
  action: string;
  duration: number;
  veo3Prompt: string;
  sceneType?: "extend" | "fresh_start";
  profileId?: string;
  imagePath?: string;
  wordActions?: WordAction[];
}

export type JobStatus = "draft" | "queued" | "running" | "uploading" | "scene_review" | "voice_replacing" | "done" | "failed";
export type Pipeline = "veo3" | "elevenlabs_ltx2" | "rap_battle";
export type JobFormat = "standard" | "rap_battle";

export interface RapBattleBurnSheet {
  character_a: {
    profile_id: string;
    name: string;
    school_name: string;
    ammo_against_b: string[];
  };
  character_b: {
    profile_id: string;
    name: string;
    school_name: string;
    ammo_against_a: string[];
  };
  head_to_head: string[];
  rivalry_history: string[];
  sources: string[];
}

export interface RapBattleLyrics {
  intro: string;
  verses: Array<{
    character: "a" | "b";
    bars: string;
    flow_notes: string;
    duration_ms: number;
  }>;
  outro: string;
  music_prompt: string;
  total_duration_ms: number;
}

export interface RapBattleScene {
  sceneNumber: number;
  name: string;
  character: "a" | "b" | "narrator";
  lyrics: string;
  visualPrompt: string;
  duration: number;
  audioStartMs: number;
  audioEndMs: number;
}

export interface SceneEvaluationCriterion {
  result: "pass" | "fail";
  detail: string;
}

export interface SceneEvaluation {
  scene_number: number;
  overall: "pass" | "fail";
  criteria: {
    dialogue_accuracy: SceneEvaluationCriterion;
    voice_clarity: SceneEvaluationCriterion;
    no_background_noise: SceneEvaluationCriterion;
    scene_consistency: SceneEvaluationCriterion;
    end_behavior: SceneEvaluationCriterion;
    character_stability: SceneEvaluationCriterion;
  };
  transcript: string;
  evaluated_at: string;
}

export interface TestScenario {
  id: string;
  profile_id: string;
  school_id: string | null;
  name: string;
  story_headline: string;
  story_body: string;
  topic: string | null;
  created_at: string;
  profile?: Profile;
  school?: School | null;
}

export interface TestRun {
  id: string;
  name: string;
  status: "running" | "done" | "failed";
  scenario_ids: string[];
  job_ids: string[];
  summary: Record<string, unknown>;
  created_at: string;
  finished_at: string | null;
}

export interface GenerationJob {
  id: string;
  profile_id: string;
  profile_id_b: string | null;
  school_id: string | null;
  school_id_b: string | null;
  story_id: string | null;
  topic: string | null;
  pipeline: Pipeline;
  format: JobFormat;
  variables: Record<string, unknown>;
  aspect_ratio: string;
  scene_video_urls: Record<string, string>;
  stitched_video_url: string | null;
  traits: string[];
  catchphrases: string[];
  selected_image_path: string | null;
  script_json: ScriptScene[] | RapBattleScene[] | null;
  status: JobStatus;
  progress: number;
  output_video_path: string | null;
  output_video_url: string | null;
  error_message: string | null;
  kie_task_ids: Record<string, string>;
  scene_evaluations: Record<string, SceneEvaluation>;
  rap_battle_ammo: RapBattleBurnSheet | null;
  rap_audio_url: string | null;
  rap_lyrics: RapBattleLyrics | null;
  test_run_id: string | null;
  worker_lease_until: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  profile?: Profile;
  school?: School | null;
  story?: Story | null;
}

export interface EvergreenFormula {
  id: string;
  slug: string;
  name: string;
  description: string;
  prompt_template: string;
  emotional_tones: string[];
  data_requirements: string[];
  scheduling_notes: string | null;
  created_at: string;
}

export interface EvergreenIdea {
  id: string;
  profile_id: string;
  school_id: string | null;
  formula_id: string | null;
  title: string;
  summary: string;
  emotional_tone: string;
  raw: Record<string, unknown>;
  score: number;
  used: boolean;
  used_at: string | null;
  created_at: string;
}

export interface UserRole {
  user_id: string;
  is_admin: boolean;
  created_at: string;
}
