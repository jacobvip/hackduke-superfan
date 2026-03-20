import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logApiUsage, calculateElevenLabsCost } from "../_shared/logUsage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let jobId: string | null = null;

  try {
    const body = await req.json();
    jobId = body.job_id;
    if (!jobId) throw new Error("job_id is required");

    const job_id = jobId;
    const elevenLabsKey = Deno.env.get("ELEVENLABS_API_KEY");
    const apiUrl = Deno.env.get("VITE_API_URL");
    const apiKey = Deno.env.get("VITE_API_KEY");
    if (!elevenLabsKey) throw new Error("ELEVENLABS_API_KEY not configured");
    if (!apiUrl || !apiKey) throw new Error("VITE_API_URL or VITE_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Fetch job + profile
    const { data: job, error: jobErr } = await supabase
      .from("generation_jobs")
      .select("*, profiles(*)")
      .eq("id", job_id)
      .single();
    if (jobErr) throw jobErr;

    const profile = (job as any).profiles;
    const voiceId = profile?.elevenlabs_voice_id;
    if (!voiceId) throw new Error("Profile has no ElevenLabs voice set");

    const stitchedUrl = job.stitched_video_url;
    if (!stitchedUrl) throw new Error("No stitched video URL found");

    console.log(`Starting voice replacement for job ${job_id}, voice ${voiceId}`);

    // Step 1: Download the stitched video directly
    // (Railway /extract returns null audio for stitched videos, so we download directly)
    console.log("Downloading stitched video...");
    const videoRes = await fetch(stitchedUrl);
    if (!videoRes.ok) throw new Error(`Failed to download stitched video: ${videoRes.status}`);
    const videoBytes = new Uint8Array(await videoRes.arrayBuffer());
    console.log(`Downloaded video: ${videoBytes.length} bytes`);

    // Use the video file directly as audio input to ElevenLabs
    // ElevenLabs STS accepts audio files — MP4 containers with AAC audio work
    const audioBlob = new Blob([videoBytes], { type: "video/mp4" });

    // Step 2: Send audio to ElevenLabs Speech-to-Speech
    console.log("Sending to ElevenLabs Speech-to-Speech...");
    const formData = new FormData();
    formData.append("audio", audioBlob, "audio.wav");
    formData.append("model_id", "eleven_english_sts_v2");
    formData.append("remove_background_noise", "true");

    const stsStart = Date.now();
    const stsRes = await fetch(
      `https://api.elevenlabs.io/v1/speech-to-speech/${voiceId}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: { "xi-api-key": elevenLabsKey },
        body: formData,
      }
    );
    if (!stsRes.ok) {
      const errBody = await stsRes.text();
      throw new Error(`ElevenLabs STS failed (${stsRes.status}): ${errBody}`);
    }

    // ElevenLabs returns audio as binary stream
    const newAudioBlob = await stsRes.blob();
    const stsDurationMs = Date.now() - stsStart;
    console.log(`Voice replaced audio received: ${newAudioBlob.size} bytes`);
    // Estimate audio duration: MP3 at 128kbps ≈ 16 KB/s
    const estimatedAudioDurationMs = (newAudioBlob.size / (128 * 1024 / 8)) * 1000;
    await logApiUsage(supabase, {
      job_id,
      edge_function: "replace-voice",
      api_provider: "elevenlabs",
      model: "speech-to-speech",
      duration_ms: stsDurationMs,
      estimated_cost_cents: calculateElevenLabsCost(estimatedAudioDurationMs),
      metadata: { voice_id: voiceId, audio_bytes: newAudioBlob.size },
    });

    // Step 3: Upload replacement audio to Supabase storage (temp)
    const audioPath = `${job.profile_id}/${job_id}/replaced_audio.mp3`;
    const { error: audioUploadErr } = await supabase.storage
      .from("generations")
      .upload(audioPath, newAudioBlob, {
        contentType: "audio/mpeg",
        upsert: true,
      });
    if (audioUploadErr) throw new Error(`Audio upload failed: ${audioUploadErr.message}`);

    const { data: audioUrlData } = supabase.storage
      .from("generations")
      .getPublicUrl(audioPath);
    const audioUrl = audioUrlData.publicUrl;

    // Step 4: Send stitched video + new audio to Railway /replace-audio
    console.log("Muxing replacement audio into video...");
    const replaceStart = Date.now();
    const replaceRes = await fetch(`${apiUrl}/replace-audio`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        video_url: stitchedUrl,
        audio_url: audioUrl,
      }),
    });
    if (!replaceRes.ok) {
      const errBody = await replaceRes.text();
      throw new Error(`Railway replace-audio failed: ${errBody}`);
    }

    const { final_video_url } = await replaceRes.json();
    await logApiUsage(supabase, {
      job_id,
      edge_function: "replace-voice",
      api_provider: "railway",
      duration_ms: Date.now() - replaceStart,
      estimated_cost_cents: 0,
      metadata: { operation: "replace-audio" },
    });
    console.log(`Voice-replaced video ready: ${final_video_url}`);

    // Step 5: Download and persist final video to Supabase storage
    const finalVideoRes = await fetch(final_video_url);
    if (!finalVideoRes.ok) throw new Error(`Failed to download final video: ${finalVideoRes.status}`);
    const videoBlob = await finalVideoRes.blob();
    const storagePath = `${job.profile_id}/${job_id}/final_voice_replaced.mp4`;

    const { error: uploadErr } = await supabase.storage
      .from("generations")
      .upload(storagePath, videoBlob, {
        contentType: "video/mp4",
        upsert: true,
      });
    if (uploadErr) throw new Error(`Final video upload failed: ${uploadErr.message}`);

    const { data: publicUrlData } = supabase.storage
      .from("generations")
      .getPublicUrl(storagePath);
    const persistedUrl = publicUrlData.publicUrl;

    // Step 6: Update job
    await supabase
      .from("generation_jobs")
      .update({
        output_video_url: persistedUrl,
        output_video_path: storagePath,
        status: "done",
      })
      .eq("id", job_id);

    console.log(`Voice replacement complete for job ${job_id}`);

    return new Response(JSON.stringify({ url: persistedUrl }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("replace-voice error:", msg);

    // Try to mark job as failed
    if (jobId) {
      try {
        const supabase = createClient(
          Deno.env.get("SUPABASE_URL")!,
          Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
        );
        await supabase
          .from("generation_jobs")
          .update({ status: "failed", error_message: `Voice replacement failed: ${msg}` })
          .eq("id", jobId);
      } catch { /* best effort */ }
    }

    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
