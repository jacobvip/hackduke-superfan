import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logApiUsage } from "../_shared/logUsage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * split-and-generate: Splits verses into halves, generates TTS for each half,
 * then generates LTX video for each audio clip. Updates the script_json with
 * the new scene structure (10 scenes instead of 6).
 *
 * This is a one-shot orchestrator: it generates all per-scene audio clips,
 * then triggers video generation for each scene.
 */
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { job_id } = await req.json();
    if (!job_id) throw new Error("job_id is required");

    const elevenLabsKey = Deno.env.get("ELEVENLABS_API_KEY");
    if (!elevenLabsKey) throw new Error("ELEVENLABS_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Fetch job
    const { data: job, error: jobErr } = await supabase
      .from("generation_jobs")
      .select("*")
      .eq("id", job_id)
      .single();
    if (jobErr) throw jobErr;

    const lyrics = job.rap_lyrics as any;
    if (!lyrics) throw new Error("No lyrics on job");

    const profileId = job.profile_id;

    // ElevenLabs voices available on this account
    const narratorVoiceId = "pNInz6obpgDQGcFmaJgB"; // Adam - Dominant, Firm
    const voiceA = "SOYHLrjzK2X1ezoPC6cr"; // Harry - Fierce Warrior
    const voiceB = "IKne3meq5aSn9XLyUdCD"; // Charlie - Deep, Confident, Energetic

    // Build new split scene structure
    const newScenes: any[] = [];
    let sceneNum = 1;

    // Intro
    newScenes.push({
      sceneNumber: sceneNum++,
      name: "Intro",
      character: "narrator",
      lyrics: lyrics.intro ?? "EPIC RAP BATTLES OF THE S-E-C! MR. T! VERSUS! KEN TUCKY! BEGIN!",
      visualPrompt: "Dramatic announcer on stage",
      duration: 6,
    });

    // Split each verse into 2 halves
    for (const verse of lyrics.verses ?? []) {
      const bars = (verse.bars ?? "").trim().split("\n");
      const mid = Math.ceil(bars.length / 2);
      const firstHalf = bars.slice(0, mid).join("\n");
      const secondHalf = bars.slice(mid).join("\n");

      const charLabel = verse.character === "a" ? "Mr. T" : "Ken Tucky";

      newScenes.push({
        sceneNumber: sceneNum++,
        name: `${charLabel} - Part 1`,
        character: verse.character,
        lyrics: firstHalf,
        flow_notes: verse.flow_notes,
        duration: 10,
      });

      newScenes.push({
        sceneNumber: sceneNum++,
        name: `${charLabel} - Part 2`,
        character: verse.character,
        lyrics: secondHalf,
        flow_notes: verse.flow_notes,
        duration: 10,
      });
    }

    // Outro
    newScenes.push({
      sceneNumber: sceneNum++,
      name: "Outro",
      character: "narrator",
      lyrics: lyrics.outro ?? "WHO WON? WHO'S NEXT? YOU DECIDE!",
      visualPrompt: "Announcer finale",
      duration: 5,
    });

    console.log(`split-and-generate: Created ${newScenes.length} scenes from ${(lyrics.verses ?? []).length} verses`);

    // Generate TTS audio for each scene
    for (const scene of newScenes) {
      if (!scene.lyrics) continue;

      const isNarrator = scene.character === "narrator";
      const voiceId = isNarrator ? narratorVoiceId : scene.character === "a" ? voiceA : voiceB;

      try {
        console.log(`split-and-generate: TTS for scene ${scene.sceneNumber} (${scene.name})`);

        const ttsResponse = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "xi-api-key": elevenLabsKey,
          },
          body: JSON.stringify({
            text: scene.lyrics,
            model_id: "eleven_multilingual_v2",
            voice_settings: {
              stability: isNarrator ? 0.6 : 0.35,
              similarity_boost: 0.75,
              style: isNarrator ? 0.3 : 0.8,
              use_speaker_boost: true,
              speed: 1.15, // Slightly faster for rap delivery
            },
          }),
        });

        if (!ttsResponse.ok) {
          const errText = await ttsResponse.text();
          console.error(`TTS failed for scene ${scene.sceneNumber}: ${errText.substring(0, 200)}`);
          continue;
        }

        const ttsBlob = await ttsResponse.blob();
        const scenePath = `${profileId}/${job_id}/rap_scene_audio_${scene.sceneNumber}.mp3`;

        const { error: uploadErr } = await supabase.storage
          .from("generations")
          .upload(scenePath, ttsBlob, { contentType: "audio/mpeg", upsert: true });

        if (uploadErr) {
          console.error(`Upload failed: ${uploadErr.message}`);
          continue;
        }

        const { data: urlData } = supabase.storage.from("generations").getPublicUrl(scenePath);
        scene.sceneAudioUrl = urlData.publicUrl;

        console.log(`split-and-generate: Scene ${scene.sceneNumber} TTS: ${ttsBlob.size} bytes → ${urlData.publicUrl}`);
      } catch (e: any) {
        console.error(`TTS error scene ${scene.sceneNumber}:`, e.message);
      }
    }

    // Update job with new scene structure
    await supabase.from("generation_jobs").update({
      script_json: newScenes,
      scene_video_urls: {},
      kie_task_ids: {},
      scene_prompts: {},
      status: "running",
      progress: 65,
    }).eq("id", job_id);

    console.log(`split-and-generate: Updated job with ${newScenes.length} scenes. TTS complete.`);

    // Now trigger video generation for each scene sequentially
    // Start with scene 1, the rest will be triggered by the caller
    fetch(`${supabaseUrl}/functions/v1/generate-rap-scene`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({ job_id, scene_number: 1 }),
    }).catch((err) => console.error("Failed to trigger scene 1:", err));

    return new Response(JSON.stringify({
      scenes: newScenes.length,
      scenes_with_audio: newScenes.filter((s: any) => s.sceneAudioUrl).length,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("split-and-generate error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
