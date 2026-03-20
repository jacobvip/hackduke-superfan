import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { job_id } = await req.json();
    if (!job_id) throw new Error("job_id is required");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Reset job to queued, clear scene data (preserve aspect_ratio, traits, catchphrases, selected_image_path)
    const { error } = await supabase
      .from("generation_jobs")
      .update({
        status: "queued",
        progress: 0,
        kie_task_ids: {},
        scene_video_urls: {},
        stitched_video_url: null,
        error_message: null,
        started_at: null,
        finished_at: null,
        output_video_url: null,
        output_video_path: null,
      })
      .eq("id", job_id);
    if (error) throw error;

    // Fire generate-veo-video
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    fetch(`${supabaseUrl}/functions/v1/generate-veo-video`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({ job_id }),
    }).catch((e) => console.error("Failed to trigger generate-veo-video:", e));

    return new Response(JSON.stringify({ ok: true, message: "Job restarted" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
