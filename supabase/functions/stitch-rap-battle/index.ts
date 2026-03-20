import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logApiUsage } from "../_shared/logUsage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * stitch-rap-battle: Stitches all scene videos and replaces audio with the rap track.
 *
 * For rap battles with many scenes (10+), stitches in batches to avoid timeout:
 * 1. Batch stitch (max 4 videos per batch) via Railway /stitch
 * 2. Stitch the batches together
 * 3. Replace audio with the pre-generated rap track via Railway /replace-audio
 * 4. Upload final video to Supabase storage
 *
 * If there are ≤4 scenes, does a single stitch. If >4, batches.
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

    const { data: job, error: jobErr } = await supabase
      .from("generation_jobs")
      .select("*")
      .eq("id", job_id)
      .single();
    if (jobErr) throw jobErr;

    const sceneVideoUrls = (job.scene_video_urls ?? {}) as Record<string, string>;
    const sortedScenes = Object.keys(sceneVideoUrls).map(Number).sort((a, b) => a - b);

    if (sortedScenes.length < 2) {
      throw new Error("Need at least 2 scenes to stitch");
    }

    const videoUrls = sortedScenes.map((n) => sceneVideoUrls[String(n)]);
    console.log(`stitch-rap-battle: Stitching ${videoUrls.length} scenes for job ${job_id}`);

    // Helper: stitch a set of video URLs via Railway
    async function stitchBatch(urls: string[], label: string): Promise<string> {
      console.log(`stitch-rap-battle: ${label} — stitching ${urls.length} videos`);
      const res = await fetch(`${apiUrl}/stitch`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          video_urls: urls,
          user_id: job.profile_id,
          project_id: `${job_id}_${label}`,
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(`${label} failed: ${(errBody as any).detail ?? res.status}`);
      }

      const { final_video_url } = await res.json();
      console.log(`stitch-rap-battle: ${label} done → ${final_video_url}`);
      return final_video_url;
    }

    let stitchedVideoUrl: string;

    if (videoUrls.length <= 4) {
      // Single stitch
      stitchedVideoUrl = await stitchBatch(videoUrls, "single");
    } else {
      // Batch stitch: split into chunks of 4, stitch each batch, then stitch the results
      const batchSize = 4;
      const batches: string[][] = [];
      for (let i = 0; i < videoUrls.length; i += batchSize) {
        batches.push(videoUrls.slice(i, i + batchSize));
      }

      console.log(`stitch-rap-battle: ${batches.length} batches of ≤${batchSize}`);

      const batchResults: string[] = [];
      for (let i = 0; i < batches.length; i++) {
        const result = await stitchBatch(batches[i], `batch_${i + 1}`);
        batchResults.push(result);
      }

      if (batchResults.length === 1) {
        stitchedVideoUrl = batchResults[0];
      } else {
        // Stitch the batches together
        stitchedVideoUrl = await stitchBatch(batchResults, "final_merge");
      }
    }

    await logApiUsage(supabase, {
      job_id,
      edge_function: "stitch-rap-battle",
      api_provider: "railway",
      duration_ms: 0,
      estimated_cost_cents: 0,
      metadata: { scene_count: videoUrls.length, step: "stitch" },
    });

    console.log(`stitch-rap-battle: Stitched video: ${stitchedVideoUrl}`);

    // Step 2: Replace audio with the rap track
    const rapAudioUrl = job.rap_audio_url;
    let finalVideoUrl = stitchedVideoUrl;

    if (rapAudioUrl) {
      console.log(`stitch-rap-battle: Replacing audio with rap track`);
      try {
        const replaceRes = await fetch(`${apiUrl}/replace-audio`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            video_url: stitchedVideoUrl,
            audio_url: rapAudioUrl,
          }),
        });

        if (replaceRes.ok) {
          const replaceResult = await replaceRes.json();
          finalVideoUrl = replaceResult.final_video_url ?? replaceResult.video_url ?? stitchedVideoUrl;
          console.log(`stitch-rap-battle: Audio replaced: ${finalVideoUrl}`);

          await logApiUsage(supabase, {
            job_id,
            edge_function: "stitch-rap-battle",
            api_provider: "railway",
            duration_ms: 0,
            estimated_cost_cents: 0,
            metadata: { step: "replace_audio" },
          });
        } else {
          const errBody = await replaceRes.json().catch(() => ({}));
          console.error("Audio replace failed:", JSON.stringify(errBody));
        }
      } catch (e: any) {
        console.error("Audio replace error:", e.message);
      }
    }

    // Step 3: Download and persist to Supabase storage
    const videoRes = await fetch(finalVideoUrl);
    if (!videoRes.ok) throw new Error(`Failed to download final video: ${videoRes.status}`);
    const videoBlob = await videoRes.blob();

    const storagePath = `${job.profile_id}/${job_id}/rap_battle_final.mp4`;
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

    console.log(`stitch-rap-battle: Final video persisted: ${persistedUrl}`);

    // Update job to done
    await supabase.from("generation_jobs").update({
      stitched_video_url: persistedUrl,
      output_video_url: persistedUrl,
      output_video_path: storagePath,
      status: "done",
      progress: 100,
      finished_at: new Date().toISOString(),
    }).eq("id", job_id);

    return new Response(JSON.stringify({ url: persistedUrl }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("stitch-rap-battle error:", msg);

    try {
      const supabase = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
      );
      await supabase.from("generation_jobs").update({
        error_message: msg,
        status: "failed",
      }).eq("id", (await req.clone().json()).job_id);
    } catch {
      // best effort
    }

    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
