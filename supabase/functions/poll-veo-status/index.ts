import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const KIE_BASE = "https://api.kie.ai/api/v1/veo";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { job_id } = await req.json();
    if (!job_id) throw new Error("job_id is required");

    const kieKey = Deno.env.get("KIE_API_KEY");
    if (!kieKey) throw new Error("KIE_API_KEY not configured");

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

    // Already done or in review
    if (job.status === "done" && job.output_video_url) {
      return new Response(JSON.stringify({ status: "done", progress: 100, output_video_url: job.output_video_url }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (job.status === "scene_review") {
      return new Response(JSON.stringify({ status: "scene_review", progress: job.progress }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (job.status === "failed") {
      return new Response(JSON.stringify({ status: "failed", progress: job.progress }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const scriptJson = job.script_json as any[];
    const totalScenes = scriptJson?.length ?? 1;
    const kieTaskIds: Record<string, string> = (job.kie_task_ids as any) ?? {};
    const sceneNumbers = Object.keys(kieTaskIds).map(Number).sort((a, b) => a - b);
    const currentScene = sceneNumbers[sceneNumbers.length - 1];
    if (!currentScene) throw new Error("No task IDs found on job");

    const currentTaskId = kieTaskIds[String(currentScene)];

    // Poll KIE for current scene status
    const pollRes = await fetch(`${KIE_BASE}/record-info?taskId=${currentTaskId}`, {
      headers: { "Authorization": `Bearer ${kieKey}` },
    });
    const pollData = await pollRes.json();
    if (!pollRes.ok) throw new Error(`KIE poll failed: ${JSON.stringify(pollData)}`);

    const record = pollData.data;
    console.log("KIE record-info response:", JSON.stringify(record).slice(0, 1000));
    const successFlag = record?.successFlag ?? 0;

    if (successFlag >= 2) {
      await supabase
        .from("generation_jobs")
        .update({
          status: "failed",
          error_message: record?.failReason || `Scene ${currentScene} failed (flag=${successFlag})`,
          finished_at: new Date().toISOString(),
        })
        .eq("id", job_id);

      return new Response(JSON.stringify({ status: "failed", scene: currentScene }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (successFlag === 0) {
      const completedScenes = currentScene - 1;
      const progress = Math.round((completedScenes / totalScenes) * 100);
      await supabase
        .from("generation_jobs")
        .update({ progress })
        .eq("id", job_id);

      return new Response(JSON.stringify({
        status: "running",
        scene: currentScene,
        totalScenes,
        progress,
        message: `Scene ${currentScene} of ${totalScenes} generating...`,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // successFlag === 1: scene done — pause for review instead of auto-extending
    // Fetch the video URL for the completed scene
    const resp = record?.response;
    let sceneUrl: string | null = null;
    if (typeof resp === "object" && resp !== null) {
      const urls = resp.resultUrls ?? [];
      sceneUrl = urls[urls.length - 1] ?? null;
    }

    // Persist the scene video to Supabase storage (temp URLs from KIE expire quickly)
    let persistedUrl = sceneUrl;
    if (sceneUrl) {
      try {
        console.log(`Downloading scene ${currentScene} video to persist in storage…`);
        const videoRes = await fetch(sceneUrl);
        if (!videoRes.ok) throw new Error(`Failed to fetch video: ${videoRes.status}`);
        const videoBlob = await videoRes.arrayBuffer();
        const storagePath = `${job.profile_id}/${job_id}_scene_${currentScene}.mp4`;

        const { error: uploadErr } = await supabase.storage
          .from("generations")
          .upload(storagePath, videoBlob, {
            contentType: "video/mp4",
            upsert: true,
          });
        if (uploadErr) throw uploadErr;

        const { data: urlData } = supabase.storage.from("generations").getPublicUrl(storagePath);
        persistedUrl = urlData.publicUrl;
        console.log(`Scene ${currentScene} persisted to: ${persistedUrl}`);
      } catch (persistErr) {
        console.error(`Failed to persist scene video, using temp URL:`, persistErr);
        // Fall back to temp URL if persistence fails
      }
    }

    const sceneVideoUrls = (job.scene_video_urls as Record<string, string>) ?? {};
    if (persistedUrl) sceneVideoUrls[String(currentScene)] = persistedUrl;

    const progress = Math.round((currentScene / totalScenes) * 100);

    const { error: updateErr } = await supabase
      .from("generation_jobs")
      .update({
        status: "scene_review",
        progress,
        scene_video_urls: sceneVideoUrls,
      })
      .eq("id", job_id);
    if (updateErr) {
      console.error("Failed to update job to scene_review:", JSON.stringify(updateErr));
    } else {
      console.log(`Job ${job_id} updated to scene_review, progress=${progress}, scene_url=${persistedUrl}`);

      // Fire-and-forget: trigger scene evaluation
      try {
        const evalUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/evaluate-scene`;
        fetch(evalUrl, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ job_id, scene_number: currentScene }),
        }).catch((e) => console.error("Failed to trigger evaluate-scene:", e));
        console.log(`Triggered evaluate-scene for job ${job_id} scene ${currentScene}`);
      } catch (e) {
        console.error("Error triggering evaluate-scene:", e);
      }
    }

    return new Response(JSON.stringify({
      status: "scene_review",
      scene: currentScene,
      totalScenes,
      progress,
      scene_url: sceneUrl,
      message: `Scene ${currentScene} ready for review`,
    }), {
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
