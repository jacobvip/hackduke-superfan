import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * enqueue-rap-battle: Orchestrates the rap battle pipeline.
 *
 * Each action directly invokes the downstream edge function (awaiting the
 * response) rather than fire-and-forget, because Supabase edge functions
 * kill pending async operations when the response is sent.
 *
 * Actions: create_job, approve_ammo, approve_lyrics, approve_audio,
 *          approve_scene, redo_scene
 */
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    const { action, job_id, profile_id_a, profile_id_b, scene_number } = body;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Helper: invoke another edge function and await its response
    async function invoke(funcName: string, payload: any): Promise<any> {
      console.log(`enqueue-rap-battle: invoking ${funcName}`);
      const res = await fetch(`${supabaseUrl}/functions/v1/${funcName}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${serviceKey}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.error(`${funcName} failed:`, data);
      }
      return data;
    }

    switch (action) {
      case "create_job": {
        if (!profile_id_a || !profile_id_b) throw new Error("profile_id_a and profile_id_b required");

        const [pA, pB] = await Promise.all([
          supabase.from("profiles").select("school_id, name, selected_image_path: preview_image_path").eq("id", profile_id_a).single(),
          supabase.from("profiles").select("school_id, name").eq("id", profile_id_b).single(),
        ]);

        const { data: job, error: jobErr } = await supabase
          .from("generation_jobs")
          .insert({
            profile_id: profile_id_a,
            profile_id_b: profile_id_b,
            school_id: pA.data?.school_id ?? null,
            school_id_b: pB.data?.school_id ?? null,
            pipeline: "rap_battle",
            format: "rap_battle",
            status: "queued",
            aspect_ratio: "16:9",
            selected_image_path: pA.data?.selected_image_path ?? null,
            topic: `Epic Rap Battle: ${pA.data?.name ?? "A"} vs ${pB.data?.name ?? "B"}`,
          })
          .select()
          .single();
        if (jobErr) throw jobErr;

        console.log(`enqueue-rap-battle: Created job ${job.id}`);

        // Return job ID immediately — frontend will trigger ammo collection
        // via a separate call to collect-rap-battle-ammo
        return new Response(JSON.stringify({ job_id: job.id, status: "created" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      case "approve_ammo": {
        if (!job_id) throw new Error("job_id required");

        const { data: job } = await supabase
          .from("generation_jobs")
          .select("rap_battle_ammo, profile_id, profile_id_b")
          .eq("id", job_id)
          .single();
        if (!job?.rap_battle_ammo) throw new Error("No ammo found on job");

        await supabase.from("generation_jobs").update({ status: "running", progress: 35 }).eq("id", job_id);

        // Directly invoke lyrics generation
        await invoke("create-rap-battle-script", {
          job_id,
          burn_sheet: job.rap_battle_ammo,
          profile_id_a: job.profile_id,
          profile_id_b: job.profile_id_b,
        });

        return new Response(JSON.stringify({ status: "generating_lyrics" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      case "approve_lyrics": {
        if (!job_id) throw new Error("job_id required");

        await supabase.from("generation_jobs").update({ status: "running", progress: 50 }).eq("id", job_id);

        // Directly invoke audio generation (takes ~30-60s for Eleven Music + TTS)
        await invoke("generate-rap-audio", { job_id });

        return new Response(JSON.stringify({ status: "generating_audio" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      case "approve_audio": {
        if (!job_id) throw new Error("job_id required");

        await supabase.from("generation_jobs").update({ status: "running", progress: 60 }).eq("id", job_id);

        // Split verses and generate per-scene TTS clips
        await invoke("split-and-generate", { job_id });

        // Fix any missing TTS clips
        await invoke("fix-missing-tts", { job_id });

        // Generate scene 1 video
        await invoke("generate-rap-scene", { job_id, scene_number: 1 });

        return new Response(JSON.stringify({ status: "generating_video", scene_number: 1 }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      case "approve_scene": {
        if (!job_id) throw new Error("job_id required");

        const { data: job } = await supabase
          .from("generation_jobs")
          .select("script_json, scene_video_urls")
          .eq("id", job_id)
          .single();

        const scenes = (job?.script_json ?? []) as any[];
        const completedScenes = Object.keys(job?.scene_video_urls ?? {}).length;

        if (completedScenes >= scenes.length) {
          // All scenes done — stitch
          await supabase.from("generation_jobs").update({ status: "uploading", progress: 90 }).eq("id", job_id);
          await invoke("stitch-rap-battle", { job_id });

          return new Response(JSON.stringify({ status: "stitching" }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Generate next scene
        const nextScene = completedScenes + 1;
        await supabase.from("generation_jobs").update({ status: "running" }).eq("id", job_id);
        await invoke("generate-rap-scene", { job_id, scene_number: nextScene });

        return new Response(JSON.stringify({ status: "generating_video", scene_number: nextScene }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      case "redo_scene": {
        if (!job_id || !scene_number) throw new Error("job_id and scene_number required");

        const { data: job } = await supabase
          .from("generation_jobs")
          .select("scene_video_urls")
          .eq("id", job_id)
          .single();

        const urls = (job?.scene_video_urls ?? {}) as Record<string, string>;
        delete urls[String(scene_number)];

        await supabase.from("generation_jobs").update({
          scene_video_urls: urls,
          status: "running",
        }).eq("id", job_id);

        await invoke("generate-rap-scene", {
          job_id,
          scene_number,
          feedback: body.feedback,
        });

        return new Response(JSON.stringify({ status: "redoing_scene", scene_number }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      default:
        throw new Error(`Unknown action: ${action}`);
    }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("enqueue-rap-battle error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
