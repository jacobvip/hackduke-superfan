import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logApiUsage, calculateTokenCost } from "../_shared/logUsage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    let { burn_sheet } = body;
    const { job_id, profile_id_a, profile_id_b } = body;

    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiKey) throw new Error("OPENAI_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // If burn_sheet not provided, fetch from job
    if (!burn_sheet && job_id) {
      const { data: jobData } = await supabase
        .from("generation_jobs")
        .select("rap_battle_ammo, profile_id, profile_id_b")
        .eq("id", job_id)
        .single();
      if (jobData?.rap_battle_ammo) {
        burn_sheet = jobData.rap_battle_ammo;
      }
    }

    if (!burn_sheet) throw new Error("burn_sheet is required (pass directly or via job_id)");

    // Fetch character personalities
    const profileIds = [
      burn_sheet.character_a?.profile_id ?? profile_id_a,
      burn_sheet.character_b?.profile_id ?? profile_id_b,
    ].filter(Boolean);

    let charSoulA = "";
    let charSoulB = "";
    let nameA = burn_sheet.character_a?.name ?? "Character A";
    let nameB = burn_sheet.character_b?.name ?? "Character B";

    if (profileIds.length >= 2) {
      const [pA, pB] = await Promise.all([
        supabase.from("profiles").select("name, char_soul_md, personality_traits, catchphrases").eq("id", profileIds[0]).single(),
        supabase.from("profiles").select("name, char_soul_md, personality_traits, catchphrases").eq("id", profileIds[1]).single(),
      ]);
      if (pA.data) {
        charSoulA = pA.data.char_soul_md ?? "";
        nameA = pA.data.name ?? nameA;
      }
      if (pB.data) {
        charSoulB = pB.data.char_soul_md ?? "";
        nameB = pB.data.name ?? nameB;
      }
    }

    const schoolA = burn_sheet.character_a?.school_name ?? "School A";
    const schoolB = burn_sheet.character_b?.school_name ?? "School B";

    if (job_id) {
      await supabase.from("generation_jobs").update({ progress: 35 }).eq("id", job_id);
    }

    const gptStart = Date.now();
    const gptResponse = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openaiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o",
        temperature: 0.85,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `You are the head writer for "Epic Rap Battles of the SEC" — a viral sports comedy series in the style of Epic Rap Battles of History (ERB). You write FIRE rap battle lyrics that make SEC football fans laugh, share, and tag their rival friends.

Return JSON with this EXACT schema:
{
  "intro": "string — dramatic narrator intro, ERB-style. Example: 'EPIC RAP BATTLES OF THE S-E-C! [nameA]! VERSUS! [nameB]! BEGIN!'",
  "verses": [
    {
      "character": "a" or "b",
      "bars": "string — 4-8 bars of rap lyrics. Each bar on a new line.",
      "flow_notes": "string — delivery style hints (e.g., 'fast and cocky', 'slow and menacing', 'yelling')",
      "duration_ms": number (estimated duration in milliseconds, 12000-18000 per verse)
    }
  ],
  "outro": "string — dramatic narrator outro. Example: 'WHO WON? WHO'S NEXT? YOU DECIDE!'",
  "music_prompt": "string — detailed prompt for generating the backing beat. Include tempo, genre, energy, instruments.",
  "total_duration_ms": number (total estimated song duration including intro/outro, 60000-90000)
}

LYRICS RULES:
1. EXACTLY 4 verses: A, B, A, B (alternating)
2. Each verse is 4-8 bars (lines). A "bar" = one line of rap.
3. Rhyme scheme: couplets (AA BB) or ABAB. Every bar MUST rhyme with another.
4. SPECIFICITY IS EVERYTHING: Every bar must reference a SPECIFIC fact from the burn sheet. No generic trash talk.
5. Wordplay, double meanings, and clever puns elevate bars from good to great.
6. Each character must have a DIFFERENT flow/energy:
   - Character A's style should match their personality from char_soul_md
   - Character B's style should be distinctly different
7. ESCALATION: Verse 1 is confident. Verse 2 fires back harder. Verse 3 responds with heat. Verse 4 goes for the kill.
8. Cover MORE than just sports: state stereotypes, fan culture, traditions, coaching drama, memes, food, accents.
9. The tone is COMPETITIVE HUMOR — think sports bar banter turned up to 11. Not mean-spirited hate.
10. Target word count per verse: 40-70 words (battle rap runs 3-5 words per second).

MUSIC PROMPT RULES:
- Genre: battle rap / hip hop
- Tempo: 85-100 BPM (slower = more menacing, faster = more energetic)
- Include: hard-hitting drums, bass, maybe horns or choir hits for drama
- The beat should SLAP — this isn't background music, it's a battle arena
- Specify: "two distinct male/female voices, one deeper and one higher" to help differentiate characters`,
          },
          {
            role: "user",
            content: `Write Epic Rap Battle lyrics for:

${nameA} (${schoolA}) vs ${nameB} (${schoolB})

CHARACTER A PERSONALITY:
${charSoulA.substring(0, 800)}

CHARACTER B PERSONALITY:
${charSoulB.substring(0, 800)}

BURN SHEET — CHARACTER A's AMMO AGAINST B:
${(burn_sheet.character_a?.ammo_against_b ?? []).map((b: string, i: number) => `${i + 1}. ${b}`).join("\n")}

BURN SHEET — CHARACTER B's AMMO AGAINST A:
${(burn_sheet.character_b?.ammo_against_a ?? []).map((b: string, i: number) => `${i + 1}. ${b}`).join("\n")}

HEAD-TO-HEAD FACTS:
${(burn_sheet.head_to_head ?? []).join("\n")}

RIVALRY HISTORY:
${(burn_sheet.rivalry_history ?? []).join("\n")}

Make it SLAP. Every bar should make a fan go "OHHH!" Use the specific facts. Don't waste a single line on generic trash talk.`,
          },
        ],
      }),
    });

    if (!gptResponse.ok) {
      const errText = await gptResponse.text();
      throw new Error(`OpenAI API ${gptResponse.status}: ${errText}`);
    }

    const gptResult = await gptResponse.json();
    await logApiUsage(supabase, {
      job_id: job_id ?? undefined,
      edge_function: "create-rap-battle-script",
      api_provider: "openai",
      model: "gpt-4o",
      prompt_tokens: gptResult.usage?.prompt_tokens,
      completion_tokens: gptResult.usage?.completion_tokens,
      duration_ms: Date.now() - gptStart,
      estimated_cost_cents: calculateTokenCost(
        "openai",
        "gpt-4o",
        gptResult.usage?.prompt_tokens ?? 0,
        gptResult.usage?.completion_tokens ?? 0
      ),
    });

    const gptContent = gptResult.choices?.[0]?.message?.content ?? "{}";
    let lyrics: any;
    try {
      lyrics = JSON.parse(gptContent);
    } catch {
      console.error("Failed to parse lyrics:", gptContent.substring(0, 500));
      throw new Error("Failed to parse lyrics from GPT-4o");
    }

    console.log(
      `create-rap-battle-script: ${lyrics.verses?.length ?? 0} verses, total ${lyrics.total_duration_ms ?? 0}ms`
    );

    // Build scene array for video generation
    const scenes: any[] = [];
    let sceneNum = 1;
    let audioOffset = 0;

    // Intro scene
    const introDuration = 8000;
    scenes.push({
      sceneNumber: sceneNum++,
      name: "Intro",
      character: "narrator",
      lyrics: lyrics.intro ?? `EPIC RAP BATTLES OF THE S-E-C! ${nameA}! VERSUS! ${nameB}! BEGIN!`,
      visualPrompt: `Dramatic title card reveal. Dark stage with spotlights. Text "EPIC RAP BATTLES OF THE SEC" appears with impact. Split screen showing both characters in dramatic poses. Cinematic camera zoom.`,
      duration: 8,
      audioStartMs: 0,
      audioEndMs: introDuration,
    });
    audioOffset += introDuration;

    // Verse scenes
    for (const verse of lyrics.verses ?? []) {
      const duration = verse.duration_ms ?? 15000;
      const charLabel = verse.character === "a" ? nameA : nameB;
      scenes.push({
        sceneNumber: sceneNum++,
        name: `${charLabel} - Verse ${verse.character === "a" ? scenes.filter((s: any) => s.character === "a").length + 1 : scenes.filter((s: any) => s.character === "b").length + 1}`,
        character: verse.character,
        lyrics: verse.bars,
        visualPrompt: `${charLabel} rapping with ${verse.flow_notes ?? "confident energy"}. Close-up to medium shot. Character is animated, gesturing, performing directly to camera. Stage lighting, dramatic. The character looks like they're in a rap battle, delivering bars with intensity.`,
        duration: Math.ceil(duration / 1000),
        audioStartMs: audioOffset,
        audioEndMs: audioOffset + duration,
      });
      audioOffset += duration;
    }

    // Outro scene
    const outroDuration = 8000;
    scenes.push({
      sceneNumber: sceneNum++,
      name: "Outro",
      character: "narrator",
      lyrics: lyrics.outro ?? "WHO WON? WHO'S NEXT? YOU DECIDE!",
      visualPrompt: `Both characters shown in split screen. Dramatic lighting fades. Text "WHO WON? WHO'S NEXT? YOU DECIDE!" appears. Cinematic outro with branding.`,
      duration: 8,
      audioStartMs: audioOffset,
      audioEndMs: audioOffset + outroDuration,
    });

    // Store on job
    if (job_id) {
      await supabase
        .from("generation_jobs")
        .update({
          rap_lyrics: lyrics,
          script_json: scenes,
          progress: 45,
        })
        .eq("id", job_id);
    }

    return new Response(JSON.stringify({ lyrics, scenes }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("create-rap-battle-script error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
