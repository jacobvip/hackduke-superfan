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

  let job_id: string | null = null;

  try {
    ({ job_id } = await req.json());
    if (!job_id) throw new Error("job_id is required");

    const kieKey = Deno.env.get("KIE_API_KEY");
    if (!kieKey) throw new Error("KIE_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Fetch job with profile
    const { data: job, error: jobErr } = await supabase
      .from("generation_jobs")
      .select("*, profiles!generation_jobs_profile_id_fkey(*)")
      .eq("id", job_id)
      .single();
    if (jobErr) throw jobErr;

    const profile = (job as any).profiles;
    const scriptJson = job.script_json as any[];
    if (!scriptJson || scriptJson.length === 0) throw new Error("No script_json on job");

    const aspectRatio = job.aspect_ratio || "16:9";
    const traits = (job.traits as string[]) ?? profile?.personality_traits ?? [];

    // Use selected image from job column, fall back to profile preview_image_path
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const imagePath = job.selected_image_path || profile?.preview_image_path;
    let imageUrl: string | undefined;
    if (imagePath) {
      imageUrl = `${supabaseUrl}/storage/v1/object/public/characters/${imagePath}`;
    }

    // Build master prompt for scene 1
    const scene1 = scriptJson[0];
    const rawPrompt = buildMasterPrompt(profile, scene1, 0, scriptJson.length, traits);
    const { prompt, usage: rewriteUsage, duration_ms: rewriteDuration } = await rewritePrompt(rawPrompt);
    await logApiUsage(supabase, {
      job_id: job_id,
      edge_function: "generate-veo-video",
      api_provider: "lovable",
      model: "gemini-2.5-flash",
      prompt_tokens: rewriteUsage?.prompt_tokens,
      completion_tokens: rewriteUsage?.completion_tokens,
      duration_ms: rewriteDuration,
      estimated_cost_cents: rewriteUsage
        ? calculateTokenCost("lovable", "gemini-2.5-flash", rewriteUsage.prompt_tokens, rewriteUsage.completion_tokens)
        : 0,
    });

    console.log("Scene 1 raw prompt:", rawPrompt);
    console.log("Scene 1 final prompt:", prompt);
    console.log("Image URL:", imageUrl ?? "none");
    console.log("Aspect ratio:", aspectRatio);

    // Call KIE.AI generate endpoint
    const generateBody: Record<string, unknown> = {
      prompt,
      model: "veo3_fast",
      aspect_ratio: aspectRatio,
    };
    if (imageUrl) {
      generateBody.imageUrls = [imageUrl];
    }

    console.log("KIE request body:", JSON.stringify(generateBody).slice(0, 500));

    const kieStartMs = Date.now();
    const kieRes = await fetch(`${KIE_BASE}/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${kieKey}`,
      },
      body: JSON.stringify(generateBody),
    });
    const kieDurationMs = Date.now() - kieStartMs;

    const kieData = await kieRes.json();
    console.log("KIE response status:", kieRes.status, "body:", JSON.stringify(kieData).slice(0, 500));

    if (!kieRes.ok || !kieData.data?.taskId) {
      throw new Error(`KIE generate failed: ${JSON.stringify(kieData)}`);
    }

    await logApiUsage(supabase, {
      job_id: job_id,
      edge_function: "generate-veo-video",
      api_provider: "kie_ai",
      model: "veo3",
      duration_ms: kieDurationMs,
      estimated_cost_cents: 30,
    });

    const taskId = kieData.data.taskId;

    // Update job with task ID and status
    const { error: updateErr } = await supabase
      .from("generation_jobs")
      .update({
        status: "running",
        started_at: new Date().toISOString(),
        kie_task_ids: { "1": taskId },
        progress: 0,
        scene_prompts: { "1": prompt },
      })
      .eq("id", job_id);
    if (updateErr) throw updateErr;

    return new Response(JSON.stringify({ taskId, scene: 1 }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("generate-veo-video failed for job", job_id, ":", msg);

    // Mark job as failed so it doesn't stay stuck on "queued"
    if (job_id) {
      try {
        const sb = createClient(
          Deno.env.get("SUPABASE_URL")!,
          Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
        );
        await sb
          .from("generation_jobs")
          .update({ status: "failed", error_message: msg })
          .eq("id", job_id);
      } catch (updateErr) {
        console.error("Failed to mark job as failed:", updateErr);
      }
    }

    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
