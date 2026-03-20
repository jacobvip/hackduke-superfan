import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logApiUsage, calculateTokenCost } from "../_shared/logUsage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/** Strip markdown code fences (```json ... ```) from LLM responses */
function stripCodeFences(text: string): string {
  return text.replace(/^```(?:json)?\s*\n?/i, "").replace(/\n?```\s*$/i, "").trim();
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { job_id, scene_number } = await req.json();
    if (!job_id) throw new Error("job_id is required");
    if (scene_number == null) throw new Error("scene_number is required");

    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiKey) throw new Error("OPENAI_API_KEY not configured");
    const apiUrl = Deno.env.get("VITE_API_URL");
    const apiKey = Deno.env.get("VITE_API_KEY");
    if (!apiUrl || !apiKey) throw new Error("VITE_API_URL or VITE_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // 1. Fetch job row
    console.log(`[evaluate-scene] Fetching job ${job_id}, scene ${scene_number}`);
    const { data: job, error: jobErr } = await supabase
      .from("generation_jobs")
      .select("*")
      .eq("id", job_id)
      .single();
    if (jobErr) throw jobErr;

    const sceneVideoUrls = (job.scene_video_urls as Record<string, string>) ?? {};
    const scenePrompts = (job.scene_prompts as Record<string, string>) ?? {};
    const sceneKey = String(scene_number);

    const videoUrl = sceneVideoUrls[sceneKey];
    if (!videoUrl) throw new Error(`No video URL found for scene ${scene_number}`);

    const scenePrompt = scenePrompts[sceneKey] ?? "(prompt not available)";

    // 2. Call Railway /extract to get frames + audio
    console.log(`[evaluate-scene] Calling Railway /extract for scene ${scene_number}`);
    const extractStart = Date.now();
    const extractRes = await fetch(`${apiUrl}/extract`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        video_url: videoUrl,
        timestamps: [0.0, 2.0, 4.0, 6.0, 7.0, 7.3, 7.5, 7.7, 7.85, 8.0],
        extract_audio: true,
      }),
    });
    const extractDuration = Date.now() - extractStart;
    if (!extractRes.ok) {
      const errBody = await extractRes.text();
      throw new Error(`Railway /extract failed (${extractRes.status}): ${errBody}`);
    }
    const extractData = await extractRes.json();
    console.log(`[evaluate-scene] Extract returned ${extractData.frames?.length ?? 0} frames, audio: ${!!extractData.audio}`);

    await logApiUsage(supabase, {
      job_id,
      edge_function: "evaluate-scene",
      api_provider: "railway",
      duration_ms: extractDuration,
      estimated_cost_cents: 0,
    });

    const frames: { timestamp: number; data_uri: string }[] = extractData.frames ?? [];
    const audioBase64: string | null = extractData.audio ?? null;

    // 3. Whisper STT on audio
    let transcript = "";
    let whisperSegments: any[] = [];

    if (audioBase64) {
      console.log(`[evaluate-scene] Sending audio to Whisper STT`);
      try {
        // Decode base64 audio to binary
        const audioBinary = Uint8Array.from(atob(audioBase64), (c) => c.charCodeAt(0));
        const audioBlob = new Blob([audioBinary], { type: "audio/wav" });

        const formData = new FormData();
        formData.append("file", audioBlob, "audio.wav");
        formData.append("model", "whisper-1");
        formData.append("response_format", "verbose_json");
        formData.append("timestamp_granularities[]", "segment");

        const whisperStart = Date.now();
        const whisperRes = await fetch("https://api.openai.com/v1/audio/transcriptions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${openaiKey}`,
          },
          body: formData,
        });
        const whisperDuration = Date.now() - whisperStart;
        if (!whisperRes.ok) {
          const errText = await whisperRes.text();
          throw new Error(`Whisper API failed (${whisperRes.status}): ${errText}`);
        }
        const whisperData = await whisperRes.json();
        transcript = whisperData.text ?? "";
        whisperSegments = whisperData.segments ?? [];
        console.log(`[evaluate-scene] Whisper transcript: "${transcript.slice(0, 200)}"`);

        await logApiUsage(supabase, {
          job_id,
          edge_function: "evaluate-scene",
          api_provider: "openai",
          model: "whisper-1",
          duration_ms: whisperDuration,
          estimated_cost_cents: 1,
        });
      } catch (whisperErr) {
        console.error(`[evaluate-scene] Whisper failed:`, whisperErr);
        transcript = "(whisper transcription failed)";
      }
    } else {
      console.log(`[evaluate-scene] No audio returned from extract`);
      transcript = "(no audio extracted)";
    }

    // 4. Audio evaluation via GPT-4o-mini
    console.log(`[evaluate-scene] Evaluating audio criteria with GPT-4o-mini`);
    let audioCriteria = {
      dialogue_accuracy: { result: "fail" as string, detail: "Audio evaluation failed" },
      voice_clarity: { result: "fail" as string, detail: "Audio evaluation failed" },
      no_background_noise: { result: "fail" as string, detail: "Audio evaluation failed" },
    };

    // Short-circuit: if Whisper failed or no audio, skip the LLM call
    const whisperFailed = transcript.startsWith("(");
    if (whisperFailed) {
      console.log(`[evaluate-scene] Skipping audio LLM eval — Whisper did not produce a valid transcript`);
      audioCriteria = {
        dialogue_accuracy: { result: "fail", detail: `Cannot evaluate: ${transcript}` },
        voice_clarity: { result: "fail", detail: `Cannot evaluate: ${transcript}` },
        no_background_noise: { result: "fail", detail: `Cannot evaluate: ${transcript}` },
      };
    }

    if (!whisperFailed) try {
      const noSpeechProbs = whisperSegments.map((s: any) => ({
        start: s.start,
        end: s.end,
        no_speech_prob: s.no_speech_prob,
        text: s.text,
      }));

      const audioPrompt = `You are a video QA evaluator. Compare the Whisper transcript against the original scene prompt that was sent to the video generator.

SCENE PROMPT (what was requested):
${scenePrompt}

WHISPER TRANSCRIPT (what was actually said):
${transcript}

WHISPER SEGMENT DATA (for noise analysis):
${JSON.stringify(noSpeechProbs)}

Evaluate these 3 criteria:

1. DIALOGUE_ACCURACY: Did the character deliver the voice lines from the prompt accurately? Minor word substitutions are acceptable; missing lines or completely wrong dialogue = fail.
2. VOICE_CLARITY: Is the voice clear and consistent throughout? Garbled, distorted, or unintelligible speech = fail.
3. NO_BACKGROUND_NOISE: Is the audio clean with only the character's voice? Check no_speech_prob values — high values in segments with text suggest noise. Significant background music, static, or competing voices = fail.

Return ONLY valid JSON with no extra text:
{"dialogue_accuracy": {"result": "pass"|"fail", "detail": "..."}, "voice_clarity": {"result": "pass"|"fail", "detail": "..."}, "no_background_noise": {"result": "pass"|"fail", "detail": "..."}}`;

      const audioEvalStart = Date.now();
      const audioEvalRes = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${openaiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.1,
          messages: [{ role: "user", content: audioPrompt }],
        }),
      });
      const audioEvalDuration = Date.now() - audioEvalStart;
      if (!audioEvalRes.ok) {
        throw new Error(`GPT-4o-mini audio eval failed (${audioEvalRes.status})`);
      }
      const audioEvalData = await audioEvalRes.json();
      const rawAudio = audioEvalData.choices?.[0]?.message?.content ?? "";
      audioCriteria = JSON.parse(stripCodeFences(rawAudio));
      console.log(`[evaluate-scene] Audio eval results:`, JSON.stringify(audioCriteria));

      const audioUsage = audioEvalData.usage;
      await logApiUsage(supabase, {
        job_id,
        edge_function: "evaluate-scene",
        api_provider: "openai",
        model: "gpt-4o-mini",
        prompt_tokens: audioUsage?.prompt_tokens,
        completion_tokens: audioUsage?.completion_tokens,
        duration_ms: audioEvalDuration,
        estimated_cost_cents: calculateTokenCost(
          "openai",
          "gpt-4o-mini",
          audioUsage?.prompt_tokens ?? 0,
          audioUsage?.completion_tokens ?? 0
        ),
      });
    } catch (audioErr) {
      console.error(`[evaluate-scene] Audio evaluation error:`, audioErr);
      audioCriteria = {
        dialogue_accuracy: { result: "fail", detail: `Audio evaluation error: ${audioErr instanceof Error ? audioErr.message : String(audioErr)}` },
        voice_clarity: { result: "fail", detail: `Audio evaluation error: ${audioErr instanceof Error ? audioErr.message : String(audioErr)}` },
        no_background_noise: { result: "fail", detail: `Audio evaluation error: ${audioErr instanceof Error ? audioErr.message : String(audioErr)}` },
      };
    }

    // 5. Visual evaluation via GPT-4o
    console.log(`[evaluate-scene] Evaluating visual criteria with GPT-4o (${frames.length} frames)`);
    let visualCriteria = {
      scene_consistency: { result: "fail" as string, detail: "Visual evaluation failed" },
      end_behavior: { result: "fail" as string, detail: "Visual evaluation failed" },
      character_stability: { result: "fail" as string, detail: "Visual evaluation failed" },
    };

    try {
      // Build content array with all frames as image_url parts
      const contentParts: any[] = [
        {
          type: "text",
          text: `You are a video QA evaluator. You are given 10 frames extracted from an 8-second AI-generated video at timestamps [0.0, 2.0, 4.0, 6.0, 7.0, 7.3, 7.5, 7.7, 7.85, 8.0] seconds.

SCENE PROMPT (what was requested):
${scenePrompt}

The frames are provided in chronological order. Evaluate these 3 criteria:

1. SCENE_CONSISTENCY: Do all frames show the same environment/background? Any scene transition (completely different location or background) = fail. Minor camera movement is acceptable.
2. END_BEHAVIOR: Look at frames from 7.0s onward (frames 5-10). Is the character doing anything unexpected like jumping, kicking, raising feet off the ground, wild gestures, or dancing? The character should be standing naturally with feet on the ground. Unexpected erratic movement = fail.
3. CHARACTER_STABILITY: Compare the first frame (0.0s) to the last frame (8.0s). Is it the same character? If the face, body shape, or clothing changed unnaturally between first and last frame = fail.

Return ONLY valid JSON with no extra text:
{"scene_consistency": {"result": "pass"|"fail", "detail": "..."}, "end_behavior": {"result": "pass"|"fail", "detail": "..."}, "character_stability": {"result": "pass"|"fail", "detail": "..."}}`,
        },
      ];

      for (const frame of frames) {
        contentParts.push({
          type: "image_url",
          image_url: {
            url: frame.data_uri,
            detail: "low",
          },
        });
      }

      const visionStart = Date.now();
      const visionRes = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${openaiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o",
          temperature: 0.1,
          max_tokens: 1000,
          messages: [{ role: "user", content: contentParts }],
        }),
      });
      const visionDuration = Date.now() - visionStart;
      if (!visionRes.ok) {
        throw new Error(`GPT-4o vision eval failed (${visionRes.status})`);
      }
      const visionData = await visionRes.json();
      const rawVision = visionData.choices?.[0]?.message?.content ?? "";
      visualCriteria = JSON.parse(stripCodeFences(rawVision));
      console.log(`[evaluate-scene] Visual eval results:`, JSON.stringify(visualCriteria));

      const visionUsage = visionData.usage;
      await logApiUsage(supabase, {
        job_id,
        edge_function: "evaluate-scene",
        api_provider: "openai",
        model: "gpt-4o",
        prompt_tokens: visionUsage?.prompt_tokens,
        completion_tokens: visionUsage?.completion_tokens,
        duration_ms: visionDuration,
        estimated_cost_cents: calculateTokenCost(
          "openai",
          "gpt-4o",
          visionUsage?.prompt_tokens ?? 0,
          visionUsage?.completion_tokens ?? 0
        ),
      });
    } catch (visErr) {
      console.error(`[evaluate-scene] Visual evaluation error:`, visErr);
      visualCriteria = {
        scene_consistency: { result: "fail", detail: `Visual evaluation error: ${visErr instanceof Error ? visErr.message : String(visErr)}` },
        end_behavior: { result: "fail", detail: `Visual evaluation error: ${visErr instanceof Error ? visErr.message : String(visErr)}` },
        character_stability: { result: "fail", detail: `Visual evaluation error: ${visErr instanceof Error ? visErr.message : String(visErr)}` },
      };
    }

    // 6. Assemble scorecard
    const allCriteria = {
      dialogue_accuracy: audioCriteria.dialogue_accuracy,
      voice_clarity: audioCriteria.voice_clarity,
      no_background_noise: audioCriteria.no_background_noise,
      scene_consistency: visualCriteria.scene_consistency,
      end_behavior: visualCriteria.end_behavior,
      character_stability: visualCriteria.character_stability,
    };

    const allPass = Object.values(allCriteria).every((c) => c.result === "pass");

    const evaluation = {
      scene_number: Number(scene_number),
      overall: allPass ? "pass" : "fail",
      criteria: allCriteria,
      transcript,
      evaluated_at: new Date().toISOString(),
    };

    console.log(`[evaluate-scene] Overall: ${evaluation.overall} for scene ${scene_number}`);

    // 7. Store evaluation in scene_evaluations JSONB
    const sceneEvaluations = (job.scene_evaluations as Record<string, any>) ?? {};
    sceneEvaluations[sceneKey] = evaluation;

    const { error: updateErr } = await supabase
      .from("generation_jobs")
      .update({ scene_evaluations: sceneEvaluations })
      .eq("id", job_id);
    if (updateErr) {
      console.error(`[evaluate-scene] Failed to save evaluation:`, updateErr);
      throw new Error(`Failed to save evaluation: ${updateErr.message}`);
    }

    console.log(`[evaluate-scene] Evaluation saved for job ${job_id}, scene ${scene_number}`);

    return new Response(JSON.stringify(evaluation), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("[evaluate-scene] Error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
