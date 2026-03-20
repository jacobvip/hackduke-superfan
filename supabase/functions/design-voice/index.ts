import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const apiKey = Deno.env.get("ELEVENLABS_API_KEY");
    if (!apiKey) throw new Error("ELEVENLABS_API_KEY not configured");

    const body = await req.json();
    const { mode } = body;

    if (mode === "design") {
      // Mode 1: Generate 3 voice previews from a text description
      const { voice_description, text } = body;
      if (!voice_description) throw new Error("voice_description is required");

      const previewText =
        text ||
        "Y'all already know what it is! Your boy is FIRED UP about this one. We're talking about the biggest game of the season and I am NOT going to hold back!";

      console.log(`design-voice: generating previews for "${voice_description.slice(0, 60)}..."`);

      // Generate 3 previews in parallel
      const previews = await Promise.all(
        [0, 1, 2].map(async (i) => {
          const res = await fetch(
            "https://api.elevenlabs.io/v1/text-to-voice/create-previews",
            {
              method: "POST",
              headers: {
                "xi-api-key": apiKey,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                voice_description,
                text: previewText,
              }),
            }
          );

          if (!res.ok) {
            const errBody = await res.text();
            throw new Error(
              `ElevenLabs voice design error ${res.status}: ${errBody}`
            );
          }

          const data = await res.json();
          // The API returns { previews: [{ generated_voice_id, audio_base_64, ... }] }
          const preview = data.previews?.[i] ?? data.previews?.[0];
          if (!preview) throw new Error("No preview returned from ElevenLabs");

          return {
            generated_voice_id: preview.generated_voice_id,
            audio_base64: preview.audio_base_64,
            duration_secs: preview.duration_secs ?? null,
          };
        })
      );

      return new Response(JSON.stringify({ previews }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } else if (mode === "create") {
      // Mode 2: Save a previewed voice as a permanent voice
      const { generated_voice_id, voice_name, voice_description, profile_id, labels } =
        body;
      if (!generated_voice_id)
        throw new Error("generated_voice_id is required");
      if (!voice_name) throw new Error("voice_name is required");

      console.log(`design-voice: saving voice "${voice_name}" from preview ${generated_voice_id}`);

      const res = await fetch(
        "https://api.elevenlabs.io/v1/text-to-voice/create-voice-from-preview",
        {
          method: "POST",
          headers: {
            "xi-api-key": apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            voice_name,
            voice_description: voice_description || "",
            generated_voice_id,
            labels: labels || {},
          }),
        }
      );

      if (!res.ok) {
        const errBody = await res.text();
        throw new Error(
          `ElevenLabs save voice error ${res.status}: ${errBody}`
        );
      }

      const data = await res.json();
      const voiceId = data.voice_id;

      // If profile_id provided, update the profile
      if (profile_id) {
        const supabase = createClient(
          Deno.env.get("SUPABASE_URL")!,
          Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
        );
        await supabase
          .from("profiles")
          .update({
            elevenlabs_voice_id: voiceId,
            elevenlabs_voice_name: voice_name,
          })
          .eq("id", profile_id);
      }

      return new Response(
        JSON.stringify({ voice_id: voiceId, voice_name }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    } else {
      throw new Error(
        'mode must be "design" (generate previews) or "create" (save voice)'
      );
    }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("design-voice error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
