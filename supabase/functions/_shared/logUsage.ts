import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

// Cost rates per 1M tokens (in cents)
// Update these with your actual API pricing if you want cost tracking.
const TOKEN_RATES: Record<string, { input: number; output: number }> = {
  "openai:gpt-4o":         { input: 0, output: 0 },
  "openai:gpt-4o-mini":    { input: 0, output: 0 },
  "perplexity:sonar":      { input: 0, output: 0 },
  "lovable:gemini-2.5-flash": { input: 0, output: 0 },
};

// Fixed costs in cents per API call
const FIXED_COSTS: Record<string, number> = {
  "kie_ai:veo3": 0,
  "elevenlabs:speech-to-speech": 0,
  "elevenlabs:music_v1": 0,
  "fal_ai:ltx-2-audio-to-video": 0,
};

export function calculateTokenCost(
  provider: string,
  model: string,
  promptTokens: number,
  completionTokens: number
): number {
  const key = `${provider}:${model}`;
  const rate = TOKEN_RATES[key];
  if (!rate) return 0;
  return (promptTokens * rate.input + completionTokens * rate.output) / 1_000_000;
}

export function calculateElevenLabsCost(audioDurationMs: number): number {
  const minutes = audioDurationMs / 60_000;
  return minutes * 12; // $0.12/min = 12 cents/min
}

export interface ApiUsageEntry {
  job_id?: string;
  edge_function: string;
  api_provider: string;
  model?: string;
  prompt_tokens?: number;
  completion_tokens?: number;
  duration_ms?: number;
  estimated_cost_cents: number;
  metadata?: Record<string, unknown>;
}

export async function logApiUsage(
  supabase: SupabaseClient,
  entry: ApiUsageEntry
): Promise<void> {
  try {
    const { error } = await supabase
      .from("api_usage_log")
      .insert({
        job_id: entry.job_id ?? null,
        edge_function: entry.edge_function,
        api_provider: entry.api_provider,
        model: entry.model ?? null,
        prompt_tokens: entry.prompt_tokens ?? null,
        completion_tokens: entry.completion_tokens ?? null,
        duration_ms: entry.duration_ms ?? null,
        estimated_cost_cents: entry.estimated_cost_cents,
        metadata: entry.metadata ?? null,
      });
    if (error) console.error("logApiUsage failed:", error.message);
  } catch (err) {
    console.error("logApiUsage exception:", err);
  }
}
