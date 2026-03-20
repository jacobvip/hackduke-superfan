import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logApiUsage } from "../_shared/logUsage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * generate-rap-audio: Generates audio for the rap battle.
 *
 * Two strategies:
 * A) ElevenLabs Eleven Music — generates full song (beat + vocals). Best quality.
 *    Stored as rap_audio_url for final audio replacement in stitching step.
 *
 * B) Per-scene TTS — generates individual audio clips per verse using ElevenLabs TTS.
 *    These are stored as scene audio segments for LTX audio-to-video generation.
 *    The full song is ALSO generated as the master track for the final stitch.
 *
 * This function does BOTH:
 * 1. Generate the full song via Eleven Music (stored as rap_audio_url)
 * 2. Generate per-scene audio clips via TTS (stored in storage + referenced in script_json)
 */
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { job_id, lyrics, music_prompt } = await req.json();
    if (!job_id) throw new Error("job_id is required");

    const elevenLabsKey = Deno.env.get("ELEVENLABS_API_KEY");
    if (!elevenLabsKey) throw new Error("ELEVENLABS_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Get lyrics from job if not provided directly
    let rapLyrics = lyrics;
    if (!rapLyrics) {
      const { data: job, error: jobErr } = await supabase
        .from("generation_jobs")
        .select("rap_lyrics, profile_id, script_json")
        .eq("id", job_id)
        .single();
      if (jobErr) throw jobErr;
      rapLyrics = job.rap_lyrics;
    }

    if (!rapLyrics) throw new Error("No lyrics found for this job");

    await supabase.from("generation_jobs").update({ progress: 50, status: "running" }).eq("id", job_id);

    // ============================================================
    // Step 1: Generate the FULL song via ElevenLabs Eleven Music
    // ============================================================
    const introText = rapLyrics.intro ?? "EPIC RAP BATTLES OF THE SEC!";
    const outroText = rapLyrics.outro ?? "WHO WON? WHO'S NEXT? YOU DECIDE!";
    const verses = rapLyrics.verses ?? [];

    let fullLyrics = `[Intro]\n${introText}\n\n`;
    for (let i = 0; i < verses.length; i++) {
      const verse = verses[i];
      const charLabel = verse.character === "a" ? "Character A" : "Character B";
      fullLyrics += `[Verse ${i + 1} - ${charLabel}]\n${verse.bars}\n\n`;
    }
    fullLyrics += `[Outro]\n${outroText}`;

    const beatPrompt = music_prompt ?? rapLyrics.music_prompt ?? "Hard-hitting battle rap beat, 90 BPM, aggressive drums, heavy bass, dramatic horns";
    const compositionPrompt = `${beatPrompt}\n\nStyle: Epic rap battle, two distinct male voices trading verses, competitive energy.\n\nLyrics:\n${fullLyrics}`;

    const totalDuration = rapLyrics.total_duration_ms ?? 75000;

    console.log(`generate-rap-audio: Generating full song via Eleven Music (${totalDuration}ms)`);

    const musicStart = Date.now();
    const musicResponse = await fetch("https://api.elevenlabs.io/v1/music", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "xi-api-key": elevenLabsKey,
      },
      body: JSON.stringify({
        prompt: compositionPrompt,
        music_length_ms: Math.min(Math.max(totalDuration, 30000), 300000),
        model_id: "music_v1",
      }),
    });

    let fullAudioUrl: string | null = null;

    if (musicResponse.ok) {
      const audioBlob = await musicResponse.blob();
      console.log(`generate-rap-audio: Full song: ${audioBlob.size} bytes`);

      const contentType = musicResponse.headers.get("content-type") ?? "audio/mpeg";
      const ext = contentType.includes("wav") ? "wav" : "mp3";

      const { data: job } = await supabase.from("generation_jobs").select("profile_id").eq("id", job_id).single();
      const storagePath = `${job?.profile_id ?? "unknown"}/${job_id}/rap_audio.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from("generations")
        .upload(storagePath, audioBlob, { contentType, upsert: true });
      if (uploadErr) {
        console.error("Full audio upload failed:", uploadErr.message);
      } else {
        const { data: publicUrlData } = supabase.storage.from("generations").getPublicUrl(storagePath);
        fullAudioUrl = publicUrlData.publicUrl;
        console.log(`generate-rap-audio: Full song uploaded: ${fullAudioUrl}`);
      }

      await logApiUsage(supabase, {
        job_id,
        edge_function: "generate-rap-audio",
        api_provider: "elevenlabs",
        model: "music_v1",
        duration_ms: Date.now() - musicStart,
        estimated_cost_cents: 15,
        metadata: { audio_size_bytes: audioBlob.size, step: "full_song" },
      });
    } else {
      const errText = await musicResponse.text();
      console.error(`Eleven Music failed ${musicResponse.status}: ${errText}`);
    }

    await supabase.from("generation_jobs").update({ progress: 55 }).eq("id", job_id);

    // ============================================================
    // Step 2: Generate per-scene TTS audio clips
    // ============================================================
    console.log(`generate-rap-audio: Generating per-scene TTS clips`);

    const { data: jobData } = await supabase
      .from("generation_jobs")
      .select("profile_id, script_json")
      .eq("id", job_id)
      .single();

    const scriptScenes = (jobData?.script_json ?? []) as any[];
    const profileId = jobData?.profile_id ?? "unknown";
    const sceneAudioUrls: Record<string, string> = {};

    // ElevenLabs voices available on this account
    const narratorVoiceId = "pNInz6obpgDQGcFmaJgB"; // Adam - Dominant, Firm
    const rapVoiceIds = [
      "SOYHLrjzK2X1ezoPC6cr", // Harry - Fierce Warrior (Character A)
      "IKne3meq5aSn9XLyUdCD", // Charlie - Deep, Confident, Energetic (Character B)
    ];

    for (const scene of scriptScenes) {
      if (!scene.lyrics) continue;

      const sceneNum = scene.sceneNumber;
      const isNarrator = scene.character === "narrator";
      const voiceId = isNarrator
        ? narratorVoiceId
        : scene.character === "a"
        ? rapVoiceIds[0]
        : rapVoiceIds[1];

      try {
        const ttsStart = Date.now();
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
              stability: isNarrator ? 0.6 : 0.4,
              similarity_boost: 0.75,
              style: isNarrator ? 0.3 : 0.7,
              use_speaker_boost: true,
            },
          }),
        });

        if (!ttsResponse.ok) {
          const errText = await ttsResponse.text();
          console.error(`TTS failed for scene ${sceneNum}: ${errText}`);
          continue;
        }

        const ttsBlob = await ttsResponse.blob();
        console.log(`generate-rap-audio: Scene ${sceneNum} TTS: ${ttsBlob.size} bytes`);

        const scenePath = `${profileId}/${job_id}/rap_scene_audio_${sceneNum}.mp3`;
        const { error: sceneUploadErr } = await supabase.storage
          .from("generations")
          .upload(scenePath, ttsBlob, {
            contentType: "audio/mpeg",
            upsert: true,
          });

        if (sceneUploadErr) {
          console.error(`Upload failed for scene ${sceneNum}:`, sceneUploadErr.message);
          continue;
        }

        const { data: sceneUrlData } = supabase.storage.from("generations").getPublicUrl(scenePath);
        sceneAudioUrls[String(sceneNum)] = sceneUrlData.publicUrl;

        await logApiUsage(supabase, {
          job_id,
          edge_function: "generate-rap-audio",
          api_provider: "elevenlabs",
          model: "eleven_multilingual_v2",
          duration_ms: Date.now() - ttsStart,
          estimated_cost_cents: Math.round(scene.lyrics.length * 0.003), // ~$0.003 per char
          metadata: { scene_number: sceneNum, voice_id: voiceId, step: "scene_tts" },
        });
      } catch (e: any) {
        console.error(`TTS error for scene ${sceneNum}:`, e.message);
      }
    }

    console.log(`generate-rap-audio: Generated ${Object.keys(sceneAudioUrls).length} scene audio clips`);

    // Update script_json with scene audio URLs
    const updatedScenes = scriptScenes.map((s: any) => ({
      ...s,
      sceneAudioUrl: sceneAudioUrls[String(s.sceneNumber)] ?? null,
    }));

    // Update job
    await supabase
      .from("generation_jobs")
      .update({
        rap_audio_url: fullAudioUrl,
        script_json: updatedScenes,
        progress: 60,
        status: "scene_review", // Signal frontend to preview audio
      })
      .eq("id", job_id);

    return new Response(JSON.stringify({
      full_audio_url: fullAudioUrl,
      scene_audio_urls: sceneAudioUrls,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("generate-rap-audio error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
