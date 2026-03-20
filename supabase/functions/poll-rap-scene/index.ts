import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logApiUsage } from "../_shared/logUsage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function pollKieAi(taskId: string, kieKey: string): Promise<{ status: string; videoUrl?: string }> {
  const response = await fetch(`https://api.kie.ai/api/v1/veo/record-info?taskId=${taskId}`, {
    headers: { "Authorization": `Bearer ${kieKey}` },
  });

  if (!response.ok) {
    throw new Error(`KIE.AI poll error: ${response.status}`);
  }

  const data = await response.json();
  const record = data.data ?? data;
  const successFlag = record.successFlag ?? record.status;

  if (successFlag === 1 || record.status === "completed") {
    const videoUrl = record.works?.[0]?.resource ?? record.videoUrl;
    return { status: "complete", videoUrl };
  }

  if (successFlag >= 2 || record.status === "failed") {
    return { status: "failed" };
  }

  return { status: "running" };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    const { job_id, scene_number, auto_advance } = body;
    if (!job_id) throw new Error("job_id is required");

    const kieKey = Deno.env.get("KIE_API_KEY");
    if (!kieKey) throw new Error("KIE_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: job, error: jobErr } = await supabase
      .from("generation_jobs")
      .select("kie_task_ids, scene_video_urls, profile_id, script_json, status, format")
      .eq("id", job_id)
      .single();
    if (jobErr) throw jobErr;

    const taskIds = (job.kie_task_ids ?? {}) as Record<string, string>;
    const sceneNum = String(scene_number ?? Object.keys(taskIds).sort((a, b) => Number(a) - Number(b)).pop() ?? "1");
    const taskRef = taskIds[sceneNum];

    if (!taskRef) {
      return new Response(JSON.stringify({ status: "no_task", scene_number: sceneNum }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const [, taskId] = taskRef.includes(":") ? taskRef.split(":", 2) : ["kie", taskRef];

    const pollResult = await pollKieAi(taskId, kieKey);
    console.log(`poll-rap-scene: scene=${sceneNum}, status=${pollResult.status}`);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    if (pollResult.status === "complete" && pollResult.videoUrl) {
      // Download and persist to Supabase storage
      const videoRes = await fetch(pollResult.videoUrl);
      if (!videoRes.ok) throw new Error(`Failed to download video: ${videoRes.status}`);
      const videoBlob = await videoRes.blob();

      const storagePath = `${job.profile_id}/${job_id}/rap_scene_${sceneNum}.mp4`;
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

      // Update scene_video_urls
      const sceneVideoUrls = (job.scene_video_urls ?? {}) as Record<string, string>;
      sceneVideoUrls[sceneNum] = persistedUrl;

      const totalScenes = (job.script_json as any[])?.length ?? 6;
      const allScenesComplete = Object.keys(sceneVideoUrls).length >= totalScenes;

      if (allScenesComplete) {
        // All scenes done! Set to scene_review so user can approve the last scene,
        // or if auto_advance is set, go straight to stitching
        await supabase.from("generation_jobs").update({
          scene_video_urls: sceneVideoUrls,
          status: "scene_review",
          progress: 90,
        }).eq("id", job_id);

        if (auto_advance) {
          // Auto-stitch
          fetch(`${supabaseUrl}/functions/v1/stitch-rap-battle`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${serviceKey}`,
            },
            body: JSON.stringify({ job_id }),
          }).catch((err) => console.error("Failed to trigger stitch-rap-battle:", err));
        }
      } else {
        await supabase.from("generation_jobs").update({
          scene_video_urls: sceneVideoUrls,
          status: "scene_review",
          progress: 70 + (Number(sceneNum) / totalScenes) * 20,
        }).eq("id", job_id);

        // Auto-advance: generate next scene automatically if auto_advance is set
        if (auto_advance) {
          const nextScene = Number(sceneNum) + 1;
          fetch(`${supabaseUrl}/functions/v1/generate-rap-scene`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${serviceKey}`,
            },
            body: JSON.stringify({ job_id, scene_number: nextScene }),
          }).catch((err) => console.error("Failed to trigger generate-rap-scene:", err));
        }
      }

      console.log(`poll-rap-scene: Scene ${sceneNum} complete, persisted to ${persistedUrl}`);

      return new Response(JSON.stringify({
        status: "complete",
        scene_number: Number(sceneNum),
        video_url: persistedUrl,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (pollResult.status === "failed") {
      await supabase.from("generation_jobs").update({
        error_message: `Scene ${sceneNum} generation failed`,
      }).eq("id", job_id);

      return new Response(JSON.stringify({
        status: "failed",
        scene_number: Number(sceneNum),
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Still running — schedule another poll in 15 seconds
    setTimeout(() => {
      fetch(`${supabaseUrl}/functions/v1/poll-rap-scene`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${serviceKey}`,
        },
        body: JSON.stringify({ job_id, scene_number: Number(sceneNum), auto_advance }),
      }).catch((err) => console.error("Failed to schedule re-poll:", err));
    }, 15000);

    return new Response(JSON.stringify({
      status: "running",
      scene_number: Number(sceneNum),
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("poll-rap-scene error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
