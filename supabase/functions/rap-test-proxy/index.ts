import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * rap-test-proxy: Proxy for testing rap battle audio APIs.
 * Handles Eleven Music generation and Speech-to-Speech conversion.
 * Returns raw audio bytes (not JSON) for music/STS actions.
 */
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const elevenLabsKey = Deno.env.get("ELEVENLABS_API_KEY");
  if (!elevenLabsKey) {
    return new Response(JSON.stringify({ error: "ELEVENLABS_API_KEY not set" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const body = await req.json();
    const { action } = body;

    if (action === "generate_music") {
      const { lyrics, charA, charB } = body;

      const introText = lyrics?.intro ?? `EPIC RAP BATTLES OF THE S-E-C! ${charA}! VERSUS! ${charB}! BEGIN!`;
      const outroText = lyrics?.outro ?? "WHO WON? WHO'S NEXT? YOU DECIDE!";
      const verses = lyrics?.verses ?? [];

      let fullLyrics = `[Intro]\n${introText}\n\n`;
      for (let i = 0; i < verses.length; i++) {
        const v = verses[i];
        const label = v.character === "a" ? (charA ?? "Character A") : (charB ?? "Character B");
        fullLyrics += `[Verse ${i + 1} - ${label}]\n${v.bars}\n\n`;
      }
      fullLyrics += `[Outro]\n${outroText}`;

      const beatPrompt = lyrics?.music_prompt ?? "Hard-hitting battle rap beat, 90 BPM, aggressive drums, heavy bass, dramatic horns";
      const prompt = `${beatPrompt}

Style: Epic rap battle, two distinct voices trading verses, competitive energy, dramatic production.
The intro has a dramatic announcer voice. The outro has the same announcer.

Lyrics:
${fullLyrics}`;

      console.log(`rap-test-proxy: Generating music (${prompt.length} chars, ${lyrics?.total_duration_ms ?? 75000}ms)`);

      const musicRes = await fetch("https://api.elevenlabs.io/v1/music", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "xi-api-key": elevenLabsKey,
        },
        body: JSON.stringify({
          prompt,
          music_length_ms: Math.min(Math.max(lyrics?.total_duration_ms ?? 75000, 30000), 300000),
          model_id: "music_v1",
        }),
      });

      if (!musicRes.ok) {
        const err = await musicRes.text();
        console.error(`Eleven Music error: ${musicRes.status} ${err}`);
        return new Response(err, { status: musicRes.status, headers: corsHeaders });
      }

      // Return raw audio bytes
      const audioBlob = await musicRes.blob();
      console.log(`rap-test-proxy: Music generated (${audioBlob.size} bytes)`);

      return new Response(audioBlob, {
        headers: {
          ...corsHeaders,
          "Content-Type": musicRes.headers.get("content-type") ?? "audio/mpeg",
        },
      });
    }

    if (action === "demucs_separate") {
      // Proper AI stem separation via Demucs on Fal.ai
      // Returns separate vocals and instrumental tracks
      const { audio_url } = body;
      if (!audio_url) {
        return new Response(JSON.stringify({ error: "audio_url required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const falKey = Deno.env.get("FAL_API-KEY") ?? Deno.env.get("FAL_API_KEY");
      if (!falKey) {
        return new Response(JSON.stringify({ error: "FAL API key not set" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      console.log(`rap-test-proxy: Demucs stem separation for ${audio_url}`);

      // Submit to Fal.ai queue
      const submitRes = await fetch("https://queue.fal.run/fal-ai/demucs", {
        method: "POST",
        headers: {
          Authorization: `Key ${falKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          audio_url,
          model: "htdemucs",
          stems: ["vocals"],
          output_format: "mp3",
        }),
      });

      if (!submitRes.ok) {
        const err = await submitRes.text();
        console.error(`Demucs submit error: ${submitRes.status} ${err}`);
        return new Response(err, { status: submitRes.status, headers: corsHeaders });
      }

      const submitData = await submitRes.json();
      const requestId = submitData.request_id;
      console.log(`rap-test-proxy: Demucs queued, request_id=${requestId}`);

      // Poll for completion
      for (let i = 0; i < 30; i++) {
        await new Promise(r => setTimeout(r, 3000));

        const statusRes = await fetch(
          `https://queue.fal.run/fal-ai/demucs/requests/${requestId}/status`,
          { headers: { Authorization: `Key ${falKey}` } }
        );
        const statusData = await statusRes.json();
        console.log(`rap-test-proxy: Demucs poll ${i + 1}: ${statusData.status}`);

        if (statusData.status === "COMPLETED") {
          // Get result
          const resultRes = await fetch(
            `https://queue.fal.run/fal-ai/demucs/requests/${requestId}`,
            { headers: { Authorization: `Key ${falKey}` } }
          );
          const result = await resultRes.json();
          console.log(`rap-test-proxy: Demucs complete`);

          return new Response(JSON.stringify({
            vocals: result.vocals,
            drums: result.drums,
            bass: result.bass,
            other: result.other,
          }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        if (statusData.status === "FAILED") {
          return new Response(JSON.stringify({ error: "Demucs failed" }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      return new Response(JSON.stringify({ error: "Demucs timed out" }), {
        status: 504,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "audio_isolation") {
      const { audio_base64 } = body;
      if (!audio_base64) {
        return new Response(JSON.stringify({ error: "audio_base64 required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      console.log(`rap-test-proxy: Audio isolation, input_size=${audio_base64.length}`);

      const audioBytes = Uint8Array.from(atob(audio_base64), c => c.charCodeAt(0));
      const formData = new FormData();
      formData.append("audio", new Blob([audioBytes], { type: "audio/mpeg" }), "input.mp3");

      const isoRes = await fetch("https://api.elevenlabs.io/v1/audio-isolation", {
        method: "POST",
        headers: { "xi-api-key": elevenLabsKey },
        body: formData,
      });

      if (!isoRes.ok) {
        const err = await isoRes.text();
        console.error(`Audio isolation error: ${isoRes.status} ${err}`);
        return new Response(err, { status: isoRes.status, headers: corsHeaders });
      }

      const isoBlob = await isoRes.blob();
      console.log(`rap-test-proxy: Audio isolation complete (${isoBlob.size} bytes)`);

      return new Response(isoBlob, {
        headers: { ...corsHeaders, "Content-Type": "audio/mpeg" },
      });
    }

    if (action === "speech_to_speech") {
      const { voice_id, audio_base64 } = body;
      if (!voice_id || !audio_base64) {
        return new Response(JSON.stringify({ error: "voice_id and audio_base64 required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      console.log(`rap-test-proxy: STS voice=${voice_id}, audio_size=${audio_base64.length}`);

      // Decode base64 to binary
      const audioBytes = Uint8Array.from(atob(audio_base64), c => c.charCodeAt(0));

      // Build multipart form data
      const formData = new FormData();
      formData.append("audio", new Blob([audioBytes], { type: "audio/mpeg" }), "input.mp3");
      formData.append("model_id", "eleven_english_sts_v2");
      formData.append("remove_background_noise", "false");

      const stsRes = await fetch(
        `https://api.elevenlabs.io/v1/speech-to-speech/${voice_id}?output_format=mp3_44100_128`,
        {
          method: "POST",
          headers: { "xi-api-key": elevenLabsKey },
          body: formData,
        }
      );

      if (!stsRes.ok) {
        const err = await stsRes.text();
        console.error(`STS error: ${stsRes.status} ${err}`);
        return new Response(err, { status: stsRes.status, headers: corsHeaders });
      }

      const stsBlob = await stsRes.blob();
      console.log(`rap-test-proxy: STS complete (${stsBlob.size} bytes)`);

      return new Response(stsBlob, {
        headers: {
          ...corsHeaders,
          "Content-Type": "audio/mpeg",
        },
      });
    }

    if (action === "whisper") {
      const { audio_base64 } = body;
      if (!audio_base64) {
        return new Response(JSON.stringify({ error: "audio_base64 required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const openaiKey = Deno.env.get("OPENAI_API_KEY");
      if (!openaiKey) {
        return new Response(JSON.stringify({ error: "OPENAI_API_KEY not set" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      console.log(`rap-test-proxy: Whisper transcription, audio_size=${audio_base64.length}`);

      const audioBytes = Uint8Array.from(atob(audio_base64), c => c.charCodeAt(0));
      const formData = new FormData();
      formData.append("file", new Blob([audioBytes], { type: "audio/mpeg" }), "audio.mp3");
      formData.append("model", "whisper-1");
      formData.append("response_format", "verbose_json");
      formData.append("timestamp_granularities[]", "word");
      formData.append("timestamp_granularities[]", "segment");

      const whisperRes = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${openaiKey}` },
        body: formData,
      });

      if (!whisperRes.ok) {
        const err = await whisperRes.text();
        console.error(`Whisper error: ${whisperRes.status} ${err}`);
        return new Response(err, { status: whisperRes.status, headers: corsHeaders });
      }

      const result = await whisperRes.json();
      console.log(`rap-test-proxy: Whisper complete, ${result.words?.length ?? 0} words, ${result.segments?.length ?? 0} segments`);

      return new Response(JSON.stringify(result), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: `Unknown action: ${action}` }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("rap-test-proxy error:", e.message);
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
