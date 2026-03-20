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
    const { job_id, user_feedback, prompt_override } = await req.json();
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
    if (!["scene_review", "failed"].includes(job.status)) throw new Error(`Job not in scene_review or failed (status: ${job.status})`);

    const profile = (job as any).profiles;
    const scriptJson = job.script_json as any[];
    const totalScenes = scriptJson?.length ?? 1;
    const kieTaskIds: Record<string, string> = (job.kie_task_ids as any) ?? {};
    const traits = (job.traits as string[]) ?? profile?.personality_traits ?? [];
    const existingScenePrompts = (job.scene_prompts as Record<string, string>) ?? {};
    const aspectRatio = job.aspect_ratio || "16:9";
    const selectedImagePath = job.selected_image_path || profile?.preview_image_path;

    const sceneNumbers = Object.keys(kieTaskIds).map(Number).sort((a, b) => a - b);
    const currentScene = sceneNumbers[sceneNumbers.length - 1];
    const currentSceneData = scriptJson[currentScene - 1];
    const currentSceneType = currentSceneData.sceneType || (currentScene === 1 ? "fresh_start" : "extend");

    // If this is a fresh-start scene with a different profile, load that profile
    let sceneProfile = profile;
    let sceneTraits = traits;
    if (currentSceneType === "fresh_start" && currentSceneData.profileId && currentSceneData.profileId !== job.profile_id) {
      const { data: freshProfile, error: profileErr } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", currentSceneData.profileId)
        .single();
      if (profileErr) throw new Error(`Failed to load profile for fresh start: ${profileErr.message}`);
      sceneProfile = freshProfile;
      sceneTraits = freshProfile.personality_traits ?? [];
    }

    let prompt: string;
    if (prompt_override) {
      // User provided an edited prompt directly — skip buildMasterPrompt and rewritePrompt
      prompt = prompt_override;
      console.log(`Redoing scene ${currentScene} (${currentSceneType}) with prompt override, length:`, prompt.length);
    } else {
      const rawPrompt = buildMasterPrompt(sceneProfile, currentSceneData, currentScene - 1, totalScenes, sceneTraits, user_feedback, currentSceneType);
      const rewriteResult = await rewritePrompt(rawPrompt, user_feedback);
      prompt = rewriteResult.prompt;
      await logApiUsage(supabase, {
        job_id,
        edge_function: "redo-scene",
        api_provider: "lovable",
        model: "gemini-2.5-flash",
        prompt_tokens: rewriteResult.usage?.prompt_tokens,
        completion_tokens: rewriteResult.usage?.completion_tokens,
        duration_ms: rewriteResult.duration_ms,
        estimated_cost_cents: calculateTokenCost("lovable", "gemini-2.5-flash", rewriteResult.usage?.prompt_tokens ?? 0, rewriteResult.usage?.completion_tokens ?? 0),
      });
      console.log(`Redoing scene ${currentScene} (${currentSceneType}), raw prompt:`, rawPrompt);
      console.log(`Redoing scene ${currentScene}, final prompt:`, prompt);
    }

    let newTaskId: string;

    if (currentSceneType === "fresh_start") {
      // Fresh start (scene 1 or explicitly marked): call /generate
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const imagePath = currentSceneData.imagePath || selectedImagePath;

      const generateBody: Record<string, unknown> = {
        prompt,
        model: "veo3_fast",
        aspect_ratio: aspectRatio,
      };
      if (imagePath) {
        generateBody.imageUrls = [`${supabaseUrl}/storage/v1/object/public/characters/${imagePath}`];
      }

      const kieGenerateStart = Date.now();
      const res = await fetch(`${KIE_BASE}/generate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${kieKey}`,
        },
        body: JSON.stringify(generateBody),
      });
      const kieGenerateDuration = Date.now() - kieGenerateStart;
      const data = await res.json();
      if (!res.ok || !data.data?.taskId) throw new Error(`KIE generate failed: ${JSON.stringify(data)}`);
      newTaskId = data.data.taskId;
      await logApiUsage(supabase, {
        job_id,
        edge_function: "redo-scene",
        api_provider: "kie_ai",
        model: "veo3",
        duration_ms: kieGenerateDuration,
        estimated_cost_cents: 30,
        metadata: { task_id: newTaskId, scene: currentScene, type: "generate" },
      });
    } else {
      // Extend: call /extend from previous scene's taskId
      const prevTaskId = kieTaskIds[String(currentScene - 1)];
      if (!prevTaskId) throw new Error(`No task ID for previous scene ${currentScene - 1}`);

      const kieExtendStart = Date.now();
      const res = await fetch(`${KIE_BASE}/extend`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${kieKey}`,
        },
        body: JSON.stringify({
          taskId: prevTaskId,
          prompt,
        }),
      });
      const kieExtendDuration = Date.now() - kieExtendStart;
      const data = await res.json();
      if (!res.ok || !data.data?.taskId) throw new Error(`KIE extend failed: ${JSON.stringify(data)}`);
      newTaskId = data.data.taskId;
      await logApiUsage(supabase, {
        job_id,
        edge_function: "redo-scene",
        api_provider: "kie_ai",
        model: "veo3",
        duration_ms: kieExtendDuration,
        estimated_cost_cents: 30,
        metadata: { task_id: newTaskId, scene: currentScene, type: "extend" },
      });
    }

    const updatedTaskIds = { ...kieTaskIds, [String(currentScene)]: newTaskId };

    const sceneVideoUrls = (job.scene_video_urls as Record<string, string>) ?? {};
    delete sceneVideoUrls[String(currentScene)];

    await supabase
      .from("generation_jobs")
      .update({
        status: "running",
        kie_task_ids: updatedTaskIds,
        scene_video_urls: sceneVideoUrls,
        scene_prompts: { ...existingScenePrompts, [String(currentScene)]: prompt },
      })
      .eq("id", job_id);

    return new Response(JSON.stringify({
      status: "running",
      scene: currentScene,
      message: `Redoing scene ${currentScene}...`,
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
