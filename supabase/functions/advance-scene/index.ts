import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { buildMasterPrompt, rewritePrompt } from "../_shared/prompt.ts";
import { logApiUsage, calculateTokenCost } from "../_shared/logUsage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const KIE_BASE = "https://api.kie.ai/api/v1/veo";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { job_id, user_feedback } = await req.json();
    if (!job_id) throw new Error("job_id is required");

    const kieKey = Deno.env.get("KIE_API_KEY");
    if (!kieKey) throw new Error("KIE_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: job, error: jobErr } = await supabase
      .from("generation_jobs")
      .select("*, profiles!generation_jobs_profile_id_fkey(*)")
      .eq("id", job_id)
      .single();
    if (jobErr) throw jobErr;
    if (job.status !== "scene_review") throw new Error(`Job not in scene_review (status: ${job.status})`);

    const profile = (job as any).profiles;
    const scriptJson = job.script_json as any[];
    const totalScenes = scriptJson?.length ?? 1;
    const kieTaskIds: Record<string, string> = (job.kie_task_ids as any) ?? {};
    const traits = (job.traits as string[]) ?? profile?.personality_traits ?? [];
    const existingScenePrompts = (job.scene_prompts as Record<string, string>) ?? {};

    const sceneNumbers = Object.keys(kieTaskIds).map(Number).sort((a, b) => a - b);
    const currentScene = sceneNumbers[sceneNumbers.length - 1];
    const currentTaskId = kieTaskIds[String(currentScene)];

    // If this was the last scene, mark done
    if (currentScene >= totalScenes) {
      const sceneVideoUrls = (job.scene_video_urls as Record<string, string>) ?? {};
      const sortedScenes = Object.keys(sceneVideoUrls).map(Number).sort((a, b) => a - b);
      const lastUrl = sortedScenes.length > 0 ? sceneVideoUrls[String(sortedScenes[sortedScenes.length - 1])] : null;

      await supabase
        .from("generation_jobs")
        .update({
          status: "done",
          progress: 100,
          output_video_url: lastUrl,
          finished_at: new Date().toISOString(),
        })
        .eq("id", job_id);

      return new Response(JSON.stringify({ status: "done", progress: 100 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Advance to next scene
    const nextScene = currentScene + 1;
    const nextSceneData = scriptJson[nextScene - 1];
    const nextSceneType = nextSceneData.sceneType || "extend";

    let nextProfile = profile;
    let nextTraits = traits;

    // If fresh start with a different profile, load that profile
    if (nextSceneType === "fresh_start" && nextSceneData.profileId && nextSceneData.profileId !== job.profile_id) {
      const { data: freshProfile, error: profileErr } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", nextSceneData.profileId)
        .single();
      if (profileErr) throw new Error(`Failed to load profile for fresh start: ${profileErr.message}`);
      nextProfile = freshProfile;
      nextTraits = freshProfile.personality_traits ?? [];
    }

    const rawPrompt = buildMasterPrompt(nextProfile, nextSceneData, nextScene - 1, totalScenes, nextTraits, user_feedback, nextSceneType);
    const { prompt: nextPrompt, usage: rewriteUsage, duration_ms: rewriteDuration } = await rewritePrompt(rawPrompt, user_feedback);
    console.log(`Advancing to scene ${nextScene} (${nextSceneType}), raw prompt:`, rawPrompt);
    console.log(`Advancing to scene ${nextScene}, final prompt:`, nextPrompt);

    await logApiUsage(supabase, {
      job_id: job_id,
      edge_function: "advance-scene",
      api_provider: "lovable",
      model: "gemini-2.5-flash",
      prompt_tokens: rewriteUsage?.prompt_tokens,
      completion_tokens: rewriteUsage?.completion_tokens,
      duration_ms: rewriteDuration,
      estimated_cost_cents: calculateTokenCost("lovable", "gemini-2.5-flash", rewriteUsage?.prompt_tokens ?? 0, rewriteUsage?.completion_tokens ?? 0),
    });

    let newTaskId: string;

    if (nextSceneType === "fresh_start") {
      // Fresh start: call /generate with a base image
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const imagePath = nextSceneData.imagePath || nextProfile?.preview_image_path;

      const generateBody: Record<string, unknown> = {
        prompt: nextPrompt,
        model: "veo3_fast",
        aspect_ratio: job.aspect_ratio || "16:9",
      };
      if (imagePath) {
        generateBody.imageUrls = [`${supabaseUrl}/storage/v1/object/public/characters/${imagePath}`];
      }

      const genStart = Date.now();
      const genRes = await fetch(`${KIE_BASE}/generate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${kieKey}`,
        },
        body: JSON.stringify(generateBody),
      });
      const genDuration = Date.now() - genStart;
      const genData = await genRes.json();
      if (!genRes.ok || !genData.data?.taskId) {
        throw new Error(`KIE generate failed: ${JSON.stringify(genData)}`);
      }
      newTaskId = genData.data.taskId;

      await logApiUsage(supabase, {
        job_id: job_id,
        edge_function: "advance-scene",
        api_provider: "kie_ai",
        model: "veo3",
        duration_ms: genDuration,
        estimated_cost_cents: 30,
        metadata: { scene: nextScene, scene_type: nextSceneType, task_id: newTaskId },
      });
    } else {
      // Extend: call /extend from current scene's taskId
      const extendStart = Date.now();
      const extendRes = await fetch(`${KIE_BASE}/extend`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${kieKey}`,
        },
        body: JSON.stringify({
          taskId: currentTaskId,
          prompt: nextPrompt,
        }),
      });
      const extendDuration = Date.now() - extendStart;
      const extendData = await extendRes.json();
      if (!extendRes.ok || !extendData.data?.taskId) {
        throw new Error(`KIE extend failed: ${JSON.stringify(extendData)}`);
      }
      newTaskId = extendData.data.taskId;

      await logApiUsage(supabase, {
        job_id: job_id,
        edge_function: "advance-scene",
        api_provider: "kie_ai",
        model: "veo3",
        duration_ms: extendDuration,
        estimated_cost_cents: 30,
        metadata: { scene: nextScene, scene_type: nextSceneType, task_id: newTaskId, extended_from_task_id: currentTaskId },
      });
    }
    const updatedTaskIds = { ...kieTaskIds, [String(nextScene)]: newTaskId };
    const progress = Math.round((currentScene / totalScenes) * 100);

    await supabase
      .from("generation_jobs")
      .update({
        status: "running",
        kie_task_ids: updatedTaskIds,
        progress,
        scene_prompts: { ...existingScenePrompts, [String(nextScene)]: nextPrompt },
      })
      .eq("id", job_id);

    return new Response(JSON.stringify({
      status: "running",
      scene: nextScene,
      totalScenes,
      progress,
      message: `Scene ${currentScene} approved. Generating scene ${nextScene}...`,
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
