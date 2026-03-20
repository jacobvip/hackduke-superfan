import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logApiUsage, calculateTokenCost } from "../_shared/logUsage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// --- Word-count validation ---
// All VEO3 scenes are 8 seconds. At 170 WPM energetic pace: floor(8 * 170 / 60) = 22 words max.
// 80% floor = 18 words min. This is a hard constraint — no exceptions.
const SCENE_DURATION = 8;
const MAX_WORDS = 22;
const MIN_WORDS = 18;

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

interface OutOfRangeScene {
  sceneNumber: number;
  dialogue: string;
  words: number;
  issue: "over" | "under";
}

function validateDialogueLength(scenes: any[]): { valid: boolean; failures: OutOfRangeScene[] } {
  const failures: OutOfRangeScene[] = [];
  for (const scene of scenes) {
    const words = wordCount(scene.dialogue ?? "");
    if (words > MAX_WORDS) {
      failures.push({ sceneNumber: scene.sceneNumber, dialogue: scene.dialogue, words, issue: "over" });
    } else if (words < MIN_WORDS) {
      failures.push({ sceneNumber: scene.sceneNumber, dialogue: scene.dialogue, words, issue: "under" });
    }
  }
  return { valid: failures.length === 0, failures };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { profile_id, school_id, story_id, topic, traits, catchphrases } = await req.json();
    if (!profile_id) throw new Error("profile_id is required");

    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiKey) throw new Error("OPENAI_API_KEY not configured");
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: profile, error: profileErr } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", profile_id)
      .single();
    if (profileErr) throw profileErr;

    // Fetch school info for school-specific rules + rivals
    let schoolName = "";
    let schoolSpecificRules = "";
    let rivals: string[] = [];
    if (school_id || profile.school_id) {
      const { data: school } = await supabase
        .from("schools")
        .select("*")
        .eq("id", school_id ?? profile.school_id)
        .single();
      if (school) {
        schoolName = school.name ?? "";
        rivals = Array.isArray(school.rivals) ? school.rivals : [];
        // Vanderbilt-specific: use formal "Mr./Ms. LastName" for player references
        if (schoolName.toLowerCase().includes("vanderbilt")) {
          schoolSpecificRules = `\n\nSCHOOL-SPECIFIC DIALOGUE RULE (Vanderbilt):
When referencing players or coaches by name, ALWAYS use the formal style "Mr. LastName" or "Ms. LastName" (e.g., "Mr. Tanner", "Mr. Wright"). This is on-brand for Vanderbilt's elite, academic persona. Never use first names or full names — only "Mr./Ms. LastName".`;
        }
      }
    }

    let storyContext = "";
    if (story_id) {
      const { data: story } = await supabase.from("stories").select("*").eq("id", story_id).single();
      if (story) {
        const raw = story.raw as any;
        const parts = [`\n\nStory: ${story.title}`];
        if (story.url) parts.push(`URL: ${story.url}`);

        // Reddit-sourced stories (check story.source, not raw.source)
        if (story.source === "reddit" && raw) {
          if (raw.summary) parts.push(`Summary: ${raw.summary}`);
          if (raw.key_facts?.length) parts.push(`Key facts:\n- ${raw.key_facts.join("\n- ")}`);

          // --- SCENE ARC DIRECTIVE ---
          // The scene_plan_hint drives the physical arc of the video
          if (raw.scene_plan_hint) {
            parts.push("");
            parts.push(`[SCENE ARC]`);
            parts.push(`Core action: ${raw.scene_plan_hint}`);
            parts.push(`Build the scene progression around this physical moment. Scene 1 sets up the context (the character reacting to the news). Middle scenes escalate the energy. The final scene delivers the payoff action described above.`);
          }

          // --- COMMUNITY INTELLIGENCE ---
          parts.push("");
          parts.push("[COMMUNITY INTELLIGENCE]");
          if (raw.event_type) parts.push(`Event type: ${raw.event_type}`);
          if (raw.emotional_tone) parts.push(`Energy level: ${raw.emotional_tone}`);
          if (raw.narrative_angle) parts.push(`Narrative angle: ${raw.narrative_angle}`);

          if (raw.fan_sentiment) {
            const sentParts = Object.entries(raw.fan_sentiment)
              .map(([k, v]) => `${k}: ${Math.round((v as number) * 100)}%`)
              .join(", ");
            parts.push(`Fan sentiment: ${sentParts}`);
          }

          // --- RAW FAN COMMENTS ---
          // Prefer raw_comments (full objects with score) over top_fan_quotes (truncated strings)
          const fanComments = raw.raw_comments ?? raw.top_fan_quotes ?? [];
          if (fanComments.length > 0) {
            parts.push("");
            parts.push("[RAW FAN COMMENTS]");
            parts.push("Real fan reactions from Reddit. You MUST use at least 2 specific details from these comments in the dialogue — scores, player names, stats, trash talk angles, or concrete emotional beats. Do not quote verbatim, but absorb the specifics and energy. If these comments mention a score, that score MUST appear in the dialogue. If they mention a specific player or coach, reference them:");
            for (const c of fanComments.slice(0, 10)) {
              if (typeof c === "string") {
                if (c) parts.push(`• "${c.substring(0, 300)}"`);
              } else {
                const body = c.body ?? "";
                if (body) parts.push(`• [${c.score ?? 0} pts] "${body.substring(0, 500)}"`);
              }
            }
          }

          // --- RIVALRY AWARENESS ---
          if (rivals.length > 0) {
            const storyText = `${raw.title ?? ""} ${raw.summary ?? ""} ${(raw.key_facts ?? []).join(" ")}`.toLowerCase();
            const mentionedRivals = rivals.filter(r => storyText.includes(r.toLowerCase()));
            if (mentionedRivals.length > 0) {
              parts.push("");
              parts.push(`[RIVALRY ALERT]`);
              parts.push(`This story involves rival(s): ${mentionedRivals.join(", ")}`);
              parts.push(`The character MUST trash-talk the rival. Be specific — reference the score, the loss, the rival's failures. This is what fans live for. Make it personal, make it funny, make it memorable.`);
            }
          }

          // --- EMOTIONAL DIRECTIVE ---
          parts.push("");
          parts.push("[ENERGY DIRECTIVE]");
          const toneMap: Record<string, string> = {
            celebration: "Peak energy throughout. The character just witnessed greatness and can barely contain themselves. Big gestures, wide eyes, pointing at camera.",
            hype: "Building excitement. Start strong and escalate. The character is selling this moment to the audience — lean forward, raise voice, get animated.",
            frustration: "Controlled anger building to a boil. Start with disbelief, escalate to calling out what went wrong. Desk slams, head shakes, exasperated gestures.",
            trash_talk: "Cocky and relentless. The character is in their element — smug grins, finger wagging, leaning back with confidence then leaning in to deliver the kill shot.",
            pride: "Chest-out confidence. The character is savoring this moment. Measured at first, then letting the pride overflow. Nods, fist pumps, pointing at team gear.",
            anxiety: "Nervous energy. Fidgeting, looking around, talking fast. The character wants to believe but can't quite commit. Build to either hope or dread.",
            heartbreak: "Start stunned, progress to raw emotion. The character is processing loss in real time. Quiet disbelief → shaking head → rallying for next time.",
            vindication: "Pure satisfaction. The character was RIGHT and everyone else was WRONG. Start with a knowing smile, build to full 'I told you so' energy.",
          };
          const directive = toneMap[raw.emotional_tone ?? ""] ?? "Match the story's emotional intensity. Start conversational, escalate to peak energy by the final scene.";
          parts.push(directive);
        } else {
          // Legacy Perplexity-sourced stories
          if (raw?.summary) parts.push(`Summary: ${raw.summary}`);
          if (raw?.key_facts?.length) parts.push(`Key facts:\n- ${raw.key_facts.join("\n- ")}`);
          if (raw?.key_people?.length) parts.push(`Key people: ${raw.key_people.join(", ")}`);
          if (raw?.quotes?.length) parts.push(`Quotes:\n- "${raw.quotes.join('"\n- "')}"`);
          if (raw?.significance) parts.push(`Why it matters: ${raw.significance}`);
        }

        storyContext = parts.join("\n");
      }
    }

    const traitsStr = traits?.length ? `\n\nPersonality traits to emphasize: ${traits.join(", ")}` : "";
    const catchphrasesStr = catchphrases?.length ? `\n\nCatchphrases to weave into the dialogue: ${catchphrases.map((c: string) => `"${c}"`).join(", ")}` : "";

    const prompt = `You are a video script planner for a short sports fan character video.

Character Soul:
${profile.char_soul_md}

Scene Rules:
${profile.scene_rules_md}

Topic: ${topic ?? "General sports content"}
${storyContext}${traitsStr}${catchphrasesStr}${schoolSpecificRules}

Return ONLY valid JSON with this structure:
{"scenes": [{
  "sceneNumber": number,
  "name": string,
  "dialogue": string,
  "emotion": string,
  "action": string,
  "duration": 8,
  "veo3Prompt": string
}]}

DIALOGUE LENGTH RULE (NON-NEGOTIABLE):
Every scene is exactly 8 seconds. Each scene's dialogue MUST be between 18 and 22 words.
Not 17. Not 23. Between 18 and 22 words, inclusive. Count every word before finalizing.
If a scene has fewer than 18 words, add specific details. If it has more than 22, cut ruthlessly.

DIALOGUE FORMATTING RULES (NON-NEGOTIABLE):
- Scores must be written as words: "91 to 74", never "91-74". The video AI reads hyphens literally.
- Never use ALL CAPS for emphasis. Write "Chomp chomp" not "CHOMP CHOMP". Caps confuse the text-to-speech.
- Numbers under 100 should be spelled out when natural: "seventy-eight to seventy-two" reads better than "78 to 72" for dramatic delivery.

DIALOGUE SPECIFICITY RULE (NON-NEGOTIABLE):
The dialogue MUST include specific details from the story — scores, player names, stats, specific fan reactions, or concrete facts from [RAW FAN COMMENTS] and [KEY FACTS]. Generic sports phrases are BANNED. Examples of banned phrases: "what a game", "they put up a fight", "that was a nail-biter", "we held our ground", "what a battle". If you can swap the team names and the dialogue still works, it's too generic — rewrite it.

CATCHPHRASE RULE:
Catchphrases may appear in at most 2 scenes total. They must be EMBEDDED inside a larger, specific thought — never standalone. A scene that is ONLY catchphrases is a failure. Bad: "Go Big Blue!" Good: "Seventy-eight to seventy-two — that's Big Blue grindhouse basketball right there."

WORD COUNT VERIFICATION:
Before returning, count the words in each scene's dialogue. If ANY scene is outside 18-22 words, fix it before responding.

FIELD DEFINITIONS:
- dialogue: The exact words the character speaks aloud on camera. This is what the audience hears. Must fit within the word count budget above.
- veo3Prompt: A cinematic visual description of what the camera sees — camera angle, camera movement, lighting, and physical action ONLY. A reference image of the character is passed separately to the video AI, so do NOT describe the character's appearance, clothing, face, or body type in ANY scene. Instead focus on: camera angle (close-up, medium, wide), camera movement (slow zoom in, static, handheld pan), lighting quality (warm, dramatic, natural), and the character's physical action and expression changes throughout the scene. For scenes 2+, describe only changes in pose, camera movement, and expression. Do NOT reference image filenames, overlays, scoreboards, text graphics, or audio/sound effects. Do NOT repeat the dialogue here.
- emotion: The emotional tone (e.g. "hype", "angry", "smug", "laughing")
- action: What the character is physically doing (e.g. "leaning forward pointing at camera", "slamming desk")

LOCATION RULE: The character must stay in ONE consistent location/setting for the entire video. Since each scene is extended from the last frame of the previous scene, changing locations is not possible. Pick a single setting for scene 1 and keep it throughout. Vary the energy through pose, camera angle, expression, and dialogue — NOT by changing rooms or locations.

EXTEND TRANSITION RULE:
Each scene is generated by extending from the last frame of the previous scene (VEO3 extend API).
Design a PHYSICAL PROGRESSION across scenes — the character's body position must change between scenes to give the extend model a clear visual thread. Examples:
- Scene 1: seated, leaning back casually → Scene 2: leaning forward, slamming desk
- Scene 1: arms crossed, smirking → Scene 2: standing up, pointing at camera
- Scene 1: sitting at desk → Scene 2: rising from chair, chest pound
The "action" field must describe a DIFFERENT physical pose/position than the previous scene.
Do NOT have the character in the same pose for every scene.
The last 1-2 seconds of each scene should naturally transition toward the next scene's starting pose.

Create 3-5 scenes. Each scene is exactly 8 seconds.`;

    const openaiT0 = Date.now();
    const openaiResponse = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o",
        messages: [
          { role: "system", content: "You are a video script planner. Return ONLY valid JSON." },
          { role: "user", content: prompt },
        ],
        temperature: 0.7,
        response_format: { type: "json_object" },
      }),
    });
    const openaiDurationMs = Date.now() - openaiT0;

    if (!openaiResponse.ok) {
      const errText = await openaiResponse.text();
      console.error("OpenAI error:", openaiResponse.status, errText);
      throw new Error(`OpenAI API error: ${openaiResponse.status}`);
    }

    const openaiResult = await openaiResponse.json();
    await logApiUsage(supabase, {
      job_id: undefined,
      edge_function: "create-script-plan",
      api_provider: "openai",
      model: "gpt-4o",
      prompt_tokens: openaiResult.usage?.prompt_tokens,
      completion_tokens: openaiResult.usage?.completion_tokens,
      duration_ms: openaiDurationMs,
      estimated_cost_cents: calculateTokenCost(
        "openai",
        "gpt-4o",
        openaiResult.usage?.prompt_tokens ?? 0,
        openaiResult.usage?.completion_tokens ?? 0
      ),
    });
    const rawContent = openaiResult.choices?.[0]?.message?.content ?? "{}";
    console.log("OpenAI raw response:", rawContent);

    let scriptJson: any[];
    try {
      const parsed = JSON.parse(rawContent);
      // Handle both bare array and wrapped object (e.g. {scenes: [...]})
      scriptJson = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.scenes) ? parsed.scenes : []);
    } catch {
      console.error("Failed to parse OpenAI response:", rawContent);
      scriptJson = [];
    }

    if (scriptJson.length === 0) {
      throw new Error("Script generation returned no scenes. Raw response: " + rawContent.slice(0, 200));
    }

    // --- Word-count validation with full retry ---
    let validation = validateDialogueLength(scriptJson);
    if (!validation.valid) {
      console.log(`Word count out of range in ${validation.failures.length} scene(s): ${JSON.stringify(validation.failures.map(f => ({ scene: f.sceneNumber, words: f.words, issue: f.issue })))}`);

      // Build feedback for retry
      const feedbackLines = validation.failures.map(f =>
        `Scene ${f.sceneNumber}: ${f.words} words (${f.issue === "over" ? "over 22 max" : "under 18 min"}). Dialogue: "${f.dialogue}"`
      );

      const retryPrompt = `${prompt}

YOUR PREVIOUS ATTEMPT FAILED WORD COUNT VALIDATION.
The following scenes were out of the 18-22 word range:
${feedbackLines.join("\n")}

Fix ONLY the word counts. Keep the same story beats, energy, and specifics. Every scene must have between 18 and 22 words.`;

      const retryT0 = Date.now();
      const retryResponse = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o",
          messages: [
            { role: "system", content: "You are a video script planner. Return ONLY valid JSON." },
            { role: "user", content: retryPrompt },
          ],
          temperature: 0.5,
          response_format: { type: "json_object" },
        }),
      });
      const retryDurationMs = Date.now() - retryT0;

      if (retryResponse.ok) {
        const retryResult = await retryResponse.json();
        await logApiUsage(supabase, {
          job_id: undefined,
          edge_function: "create-script-plan",
          api_provider: "openai",
          model: "gpt-4o",
          prompt_tokens: retryResult.usage?.prompt_tokens,
          completion_tokens: retryResult.usage?.completion_tokens,
          duration_ms: retryDurationMs,
          estimated_cost_cents: calculateTokenCost(
            "openai",
            "gpt-4o",
            retryResult.usage?.prompt_tokens ?? 0,
            retryResult.usage?.completion_tokens ?? 0
          ),
          metadata: { is_retry: true },
        });
        const retryContent = retryResult.choices?.[0]?.message?.content ?? "{}";
        console.log("Retry raw response:", retryContent);
        try {
          const retryParsed = JSON.parse(retryContent);
          const retryScenes = Array.isArray(retryParsed) ? retryParsed : (Array.isArray(retryParsed.scenes) ? retryParsed.scenes : []);
          if (retryScenes.length > 0) {
            scriptJson = retryScenes;
            validation = validateDialogueLength(scriptJson);
            if (!validation.valid) {
              console.warn(`Retry still out of range: ${JSON.stringify(validation.failures.map(f => ({ scene: f.sceneNumber, words: f.words, issue: f.issue })))}`);
            } else {
              console.log("Retry passed word count validation.");
            }
          }
        } catch {
          console.error("Failed to parse retry response, keeping original");
        }
      } else {
        console.error(`Retry request failed (${retryResponse.status}), keeping original`);
      }
    }

    // Create draft job
    const { data: job, error: jobErr } = await supabase
      .from("generation_jobs")
      .insert({
        profile_id,
        school_id: school_id ?? null,
        story_id: story_id ?? null,
        topic: topic ?? null,
        variables: { traits: traits ?? [], catchphrases: catchphrases ?? [] },
        script_json: scriptJson,
        status: "draft",
      })
      .select()
      .single();
    if (jobErr) throw jobErr;

    return new Response(JSON.stringify({ script_json: scriptJson, job_id: job.id }), {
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
