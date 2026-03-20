import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const API_DESCRIPTIONS: Record<string, string> = {
  "kie_ai:veo3": "Scene generation & extend",
  "openai:gpt-4o": "Script writing, scene evaluation (vision), story ranking",
  "openai:gpt-4o-mini": "Scene audio evaluation",
  "openai:whisper-1": "Scene audio transcription",
  "elevenlabs:speech-to-speech": "Voice replacement",
  "perplexity:sonar": "Story discovery",
  "lovable:gemini-2.5-flash": "Prompt rewriting",
  "railway:": "FFmpeg extract/stitch (free)",
  "exa:": "Tweet & news search (free)",
  "espn:": "Schedule data (free)",
  "arctic_shift:": "Reddit archive (free)",
  "bluesky:": "Social search (free)",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  const { tab, period = "daily", page = 1 } = await req.json();

  if (!["overview", "by_api", "by_video"].includes(tab)) {
    return new Response(JSON.stringify({ error: "Invalid tab" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    if (tab === "overview") {
      const [kpis, trend, drivers] = await Promise.all([
        supabase.rpc("get_cost_kpis"),
        supabase.rpc("get_cost_trend", { p_period: period }),
        supabase.rpc("get_cost_drivers", { p_period: period }),
      ]);
      const enrichedDrivers = (drivers.data || []).map((d: any) => ({
        ...d,
        description: API_DESCRIPTIONS[`${d.api_provider}:${d.model}`]
          || API_DESCRIPTIONS[`${d.api_provider}:`] || "Unknown",
      }));
      return new Response(JSON.stringify({
        kpis: kpis.data,
        trend: trend.data,
        top_drivers: enrichedDrivers,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (tab === "by_api") {
      const { data } = await supabase.rpc("get_cost_by_api");
      const enriched = (data || []).map((d: any) => ({
        ...d,
        description: API_DESCRIPTIONS[`${d.api_provider}:${d.model}`]
          || API_DESCRIPTIONS[`${d.api_provider}:`] || "Unknown",
      }));
      return new Response(JSON.stringify({ apis: enriched }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (tab === "by_video") {
      const { data } = await supabase.rpc("get_cost_by_video", { p_page: page });
      const totalCount = data?.total_count || 0;
      return new Response(JSON.stringify({
        avg_cost_per_video_cents: data?.avg_cost_per_video_cents || 0,
        videos: data?.videos || [],
        total_pages: Math.ceil(totalCount / 20),
        current_page: page,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
