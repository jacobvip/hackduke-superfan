import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logApiUsage } from "../_shared/logUsage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * Proxy edge function that forwards stitch requests to the Railway backend.
 * Reads VITE_API_URL and VITE_API_KEY from Supabase secrets.
 */
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { job_id } = await req.json();
    if (!job_id) throw new Error("job_id is required");

    const apiUrl = Deno.env.get("VITE_API_URL");
    const apiKey = Deno.env.get("VITE_API_KEY");
    if (!apiUrl || !apiKey) throw new Error("VITE_API_URL or VITE_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Fetch job
    const { data: job, error: jobErr } = await supabase
      .from("generation_jobs")
      .select("*")
      .eq("id", job_id)
      .single();
    if (jobErr) throw jobErr;

    const sceneVideoUrls = (job.scene_video_urls as Record<string, string>) ?? {};
    const sortedScenes = Object.keys(sceneVideoUrls).map(Number).sort((a, b) => a - b);

    if (sortedScenes.length < 2) {
      throw new Error("Need at least 2 scenes to stitch");
    }

    console.log(`API URL: ${apiUrl}`);
    console.log(`API Key present: ${!!apiKey}, length: ${apiKey?.length}, first 4: ${apiKey?.substring(0, 4)}...`);

    // Build ordered URL array
    const videoUrls = sortedScenes.map((n) => sceneVideoUrls[String(n)]);

    console.log(`Calling Railway stitch API for job ${job_id} with ${videoUrls.length} scenes`);

    // Call Railway backend
    const stitchStart = Date.now();
    const stitchRes = await fetch(`${apiUrl}/stitch`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        video_urls: videoUrls,
        user_id: job.profile_id,
        project_id: job_id,
      }),
    });

    if (!stitchRes.ok) {
      const errBody = await stitchRes.json().catch(() => ({}));
      const detail = (errBody as any).detail ?? `Railway returned ${stitchRes.status}`;
      throw new Error(detail);
    }

    const { final_video_url } = await stitchRes.json();
    await logApiUsage(supabase, {
      job_id,
      edge_function: "stitch-scenes",
      api_provider: "railway",
      duration_ms: Date.now() - stitchStart,
      estimated_cost_cents: 0,
      metadata: { scene_count: videoUrls.length },
    });
    console.log(`Stitch complete: ${final_video_url}`);

    // Download the stitched video and persist to Supabase Storage
    const videoRes = await fetch(final_video_url);
    if (!videoRes.ok) throw new Error(`Failed to download stitched video: ${videoRes.status}`);
    const videoBlob = await videoRes.blob();
    const storagePath = `${job.profile_id}/${job_id}/stitched_final.mp4`;

    const { error: uploadErr } = await supabase.storage
      .from("generations")
      .upload(storagePath, videoBlob, {
        contentType: "video/mp4",
        upsert: true,
      });
    if (uploadErr) throw new Error(`Storage upload failed: ${uploadErr.message}`);

    const { data: publicUrlData } = supabase.storage
      .from("generations")
      .getPublicUrl(storagePath);
    const persistedUrl = publicUrlData.publicUrl;
    console.log(`Persisted to storage: ${persistedUrl}`);

    // Update job with persisted URL
    await supabase
      .from("generation_jobs")
      .update({
        output_video_url: persistedUrl,
        output_video_path: storagePath,
        stitched_video_url: persistedUrl,
      })
      .eq("id", job_id);

    // Check if profile has an ElevenLabs voice set
    const { data: profile } = await supabase
      .from("profiles")
      .select("elevenlabs_voice_id")
      .eq("id", job.profile_id)
      .single();

    if (profile?.elevenlabs_voice_id) {
      // Update status to voice_replacing
      await supabase
        .from("generation_jobs")
        .update({ status: "voice_replacing" })
        .eq("id", job_id);

      // Fire-and-forget: trigger voice replacement
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      fetch(`${supabaseUrl}/functions/v1/replace-voice`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${serviceKey}`,
        },
        body: JSON.stringify({ job_id }),
      }).catch((err) => console.error("Failed to trigger replace-voice:", err));

      console.log(`Voice replacement triggered for job ${job_id}`);
    }

    return new Response(JSON.stringify({ url: final_video_url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Stitch proxy error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
