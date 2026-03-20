import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { job_id, pipeline, script_json, aspect_ratio, traits, catchphrases, selected_image_path } = await req.json();
    if (!job_id) throw new Error("job_id is required");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const updates: Record<string, unknown> = { status: "queued" };
    if (pipeline) updates.pipeline = pipeline;
    if (script_json) updates.script_json = script_json;
    if (aspect_ratio) updates.aspect_ratio = aspect_ratio;
    if (traits) updates.traits = traits;
    if (catchphrases) updates.catchphrases = catchphrases;
    if (selected_image_path) updates.selected_image_path = selected_image_path;

    const { data: job, error } = await supabase
      .from("generation_jobs")
      .update(updates)
      .eq("id", job_id)
      .select()
      .single();
    if (error) throw error;

    // If pipeline is veo3, kick off generation
    const jobPipeline = job.pipeline ?? pipeline;
    if (jobPipeline === "veo3") {
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      // Await the call so failures are surfaced (generate-veo-video marks job as failed on error)
      const genRes = await fetch(`${supabaseUrl}/functions/v1/generate-veo-video`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${serviceKey}`,
        },
        body: JSON.stringify({ job_id }),
      });
      if (!genRes.ok) {
        const errBody = await genRes.json().catch(() => ({}));
        console.error("generate-veo-video returned error:", genRes.status, errBody);
        // Re-fetch job to return current status (generate-veo-video marks it failed)
        const { data: updatedJob } = await supabase
          .from("generation_jobs")
          .select()
          .eq("id", job_id)
          .single();
        return new Response(JSON.stringify(updatedJob ?? job), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Re-fetch to return current status (may now be "running")
    const { data: finalJob } = await supabase
      .from("generation_jobs")
      .select()
      .eq("id", job_id)
      .single();

    return new Response(JSON.stringify(finalJob ?? job), {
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
