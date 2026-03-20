import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

/**
 * Clone a voice using ElevenLabs Instant Voice Cloning.
 *
 * Supports two modes:
 *
 * 1. JSON body with audio_urls:
 *    { voice_name, description?, labels?, profile_id?, audio_urls: string[] }
 *
 * 2. Multipart form data with audio files:
 *    voice_name (text), description (text), labels (text/JSON),
 *    profile_id (text), files (File[])
 */
serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const apiKey = Deno.env.get("ELEVENLABS_API_KEY");
    if (!apiKey) throw new Error("ELEVENLABS_API_KEY not configured");

    let voiceName: string;
    let description: string | undefined;
    let labels: Record<string, string> | undefined;
    let profileId: string | undefined;
    const audioBlobs: { blob: Blob; name: string }[] = [];

    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      // Mode 2: Multipart form data with audio files
      const formData = await req.formData();
      voiceName = formData.get("voice_name") as string;
      description = (formData.get("description") as string) || undefined;
      profileId = (formData.get("profile_id") as string) || undefined;

      const labelsStr = formData.get("labels") as string;
      if (labelsStr) {
        try {
          labels = JSON.parse(labelsStr);
        } catch {
          // ignore
        }
      }

      const files = formData.getAll("files");
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file instanceof File) {
          audioBlobs.push({
            blob: file,
            name: file.name || `sample_${i + 1}.mp3`,
          });
        }
      }
    } else {
      // Mode 1: JSON body with audio URLs
      const body = await req.json();
      voiceName = body.voice_name;
      description = body.description;
      labels = body.labels;
      profileId = body.profile_id;
      const audioUrls: string[] = body.audio_urls || [];

      if (audioUrls.length === 0)
        throw new Error("audio_urls or files are required");

      for (let i = 0; i < audioUrls.length; i++) {
        const url = audioUrls[i];
        console.log(`  Downloading sample ${i + 1}: ${url.slice(-60)}`);
        const res = await fetch(url);
        if (!res.ok)
          throw new Error(`Failed to download audio ${i + 1}: ${res.status}`);
        const blob = await res.blob();
        const ext = url.match(/\.(mp3|wav|m4a|ogg|mp4)$/i)?.[1] || "mp3";
        audioBlobs.push({ blob, name: `sample_${i + 1}.${ext}` });
      }
    }

    if (!voiceName) throw new Error("voice_name is required");
    if (audioBlobs.length === 0)
      throw new Error("At least one audio sample is required");

    console.log(
      `Cloning voice "${voiceName}" with ${audioBlobs.length} samples...`
    );

    // Build multipart form for ElevenLabs
    const form = new FormData();
    form.append("name", voiceName);
    if (description) form.append("description", description);
    if (labels) form.append("labels", JSON.stringify(labels));
    form.append("remove_background_noise", "true");

    for (const { blob, name } of audioBlobs) {
      form.append("files", blob, name);
    }

    // Call ElevenLabs Add Voice API
    console.log("Sending to ElevenLabs voice clone API...");
    const cloneRes = await fetch("https://api.elevenlabs.io/v1/voices/add", {
      method: "POST",
      headers: { "xi-api-key": apiKey },
      body: form,
    });

    if (!cloneRes.ok) {
      const errBody = await cloneRes.text();
      throw new Error(`ElevenLabs clone error ${cloneRes.status}: ${errBody}`);
    }

    const cloneData = await cloneRes.json();
    const voiceId = cloneData.voice_id;
    console.log(`Voice cloned successfully: ${voiceId}`);

    // If profile_id provided, update the profile
    if (profileId) {
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      const supabase = createClient(supabaseUrl, serviceKey);

      const { error: updateErr } = await supabase
        .from("profiles")
        .update({
          elevenlabs_voice_id: voiceId,
          elevenlabs_voice_name: voiceName,
        })
        .eq("id", profileId);

      if (updateErr) {
        console.error("Failed to update profile:", updateErr.message);
      } else {
        console.log(`Updated profile ${profileId} with voice ${voiceId}`);
      }
    }

    return new Response(
      JSON.stringify({
        voice_id: voiceId,
        voice_name: voiceName,
        profile_id: profileId || null,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("clone-voice error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
