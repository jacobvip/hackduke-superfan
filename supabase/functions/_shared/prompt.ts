export function parseCharSoul(charSoulMd: string): { profileId: string; characterIdentity: string[] } {
  const profileIdMatch = charSoulMd.match(/profile_id:\s*(.+)/i);
  const profileId = profileIdMatch ? profileIdMatch[1].trim() : "";

  const whoMatch = charSoulMd.match(/##\s*Who\s+He\s+Is[^\n]*\n([\s\S]*?)(?=\n##|\n---|$)/i);
  const characterIdentity: string[] = [];
  if (whoMatch) {
    const lines = whoMatch[1].split("\n");
    for (const line of lines) {
      const trimmed = line.replace(/^[\s]*[•\-\*]\s*/, "").trim();
      if (trimmed) characterIdentity.push(trimmed);
    }
  }

  return { profileId, characterIdentity };
}

export function buildMasterPrompt(
  profile: any,
  scene: any,
  sceneIndex: number,
  totalScenes: number,
  traits: string[],
  userFeedback?: string,
  sceneType?: "extend" | "fresh_start"
): string {
  const rawSoul = profile?.char_soul_md ?? "";
  const { characterIdentity } = parseCharSoul(rawSoul);

  const position =
    sceneIndex === 0 ? "opening" : sceneIndex === totalScenes - 1 ? "closing" : "middle";

  const parts: string[] = [];

  parts.push("[CONSTRAINTS — NON-NEGOTIABLE]");
  parts.push("- ONLY audio: character's voice speaking the dialogue. No music, sound effects, or audio embellishments of any kind.");
  parts.push("- No special effects, visual filters, transitions, or post-processing.");
  parts.push("- Raw, unedited camera recording look and sound.");

  parts.push("");
  parts.push("[CHARACTER IDENTITY]");
  if (traits.length) {
    parts.push("traits: " + traits.join(", "));
  }
  if (characterIdentity.length) {
    for (const c of characterIdentity) parts.push(`• ${c}`);
  }

  parts.push("");
  parts.push("[VISUAL CONTINUITY]");
  if (sceneIndex === 0 || sceneType === "fresh_start") {
    parts.push("Match the provided reference image EXACTLY. Do not alter clothing, props, logos, or accessories.");
  } else {
    parts.push("Preserve EXACTLY what is visible in the previous scene. Only adjust pose, expression, and camera angle as directed.");
  }

  parts.push("");
  parts.push("[CONTINUITY RULES]");
  parts.push("- End scene in a neutral, continuity-safe pose — no crossed arms hiding details, no turning away from camera.");
  parts.push("- Hands and arms stay in frame throughout. Props stay visible in the same hand.");

  const veo3Prompt = scene.veo3Prompt || "";
  if (veo3Prompt) {
    parts.push("");
    parts.push("[SCENE VISUAL DIRECTION]");
    parts.push(veo3Prompt);
  }

  // Build ACTIONS section from wordActions
  const wordActions: Array<{word: string; action: string}> = scene.wordActions ?? [];
  if (wordActions.length > 0) {
    parts.push("");
    parts.push("[ACTIONS]");
    const actionLines = wordActions.map(
      (wa: {word: string; action: string}) => `He ${wa.action} when he says "${wa.word}."`
    );
    parts.push(actionLines.join(" "));
  }

  const dialogue = scene.dialogue || "";
  parts.push("");
  parts.push("[PERFORMANCE]");
  parts.push(`Scene ${sceneIndex + 1} of ${totalScenes} — ${position}`);
  parts.push(`Emotion: ${scene.emotion || "neutral"}`);
  if (wordActions.length === 0) {
    parts.push(`Action: ${scene.action || "speaking"}`);
  }
  if (dialogue) {
    parts.push(`Voice_line: "${dialogue}"`);
  }

  if (userFeedback) {
    parts.push("");
    parts.push("[USER CORRECTIONS]");
    parts.push(userFeedback);
  }

  return parts.join("\n");
}

export interface RewriteResult {
  prompt: string;
  usage?: { prompt_tokens: number; completion_tokens: number };
  duration_ms?: number;
}

export async function rewritePrompt(
  rawPrompt: string,
  userFeedback?: string
): Promise<RewriteResult> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) {
    console.warn("LOVABLE_API_KEY not set, skipping prompt rewrite");
    return { prompt: rawPrompt };
  }

  const systemPrompt = `You are a prompt engineer for a video generation API (VEO3) that has strict content moderation filters.

Your job is to rewrite the provided video generation prompt so that:
1. It passes content moderation filters (no violence, profanity, slurs, innuendo, or potentially offensive language)
2. ALL visual instructions are preserved EXACTLY (clothing, props, setting, camera angles, poses)
3. ALL dialogue/voice lines are preserved exactly as written, unless they contain flagged language — in which case, soften them minimally
4. ALL structural sections ([CHARACTER IDENTITY], [SCENE CONTEXT], etc.) are preserved
5. The tone and intent of the prompt remain the same
6. If user feedback/corrections are provided, incorporate them naturally into the relevant sections rather than appending them as a separate block

Rules:
- NEVER remove, shorten, or modify the [CONSTRAINTS — NON-NEGOTIABLE] section
- NEVER remove, shorten, or modify the [CONTINUITY RULES] section
- NEVER remove, shorten, or modify the [SCENE VISUAL DIRECTION] section
- NEVER remove, shorten, or modify the [PERFORMANCE] section
- NEVER remove, shorten, or modify the [ACTIONS] section
- Do NOT add any new visual details, props, or clothing not in the original
- Do NOT remove any visual details from the original
- Do NOT change section headers or formatting
- Do NOT add explanations — return ONLY the rewritten prompt
- You may condense creative/character sections for brevity, but NEVER touch the constraint sections above
- Replace potentially flagged words with neutral alternatives (e.g., slang → formal equivalents)`;

  const userMessage = userFeedback
    ? `Here is the raw prompt:\n\n${rawPrompt}\n\nThe user also provided this feedback to incorporate:\n${userFeedback}`
    : `Here is the raw prompt:\n\n${rawPrompt}`;

  try {
    const startMs = Date.now();
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage },
        ],
      }),
    });

    const durationMs = Date.now() - startMs;

    if (!res.ok) {
      console.error(`Prompt rewrite failed (${res.status}), using raw prompt`);
      return { prompt: rawPrompt };
    }

    const data = await res.json();
    const rewritten = data.choices?.[0]?.message?.content?.trim();

    if (!rewritten) {
      console.warn("Empty rewrite response, using raw prompt");
      return { prompt: rawPrompt };
    }

    console.log("Prompt rewritten successfully, length:", rewritten.length);
    return {
      prompt: rewritten,
      usage: data.usage ? { prompt_tokens: data.usage.prompt_tokens, completion_tokens: data.usage.completion_tokens } : undefined,
      duration_ms: durationMs,
    };
  } catch (err) {
    console.error("Prompt rewrite error, using raw prompt:", err);
    return { prompt: rawPrompt };
  }
}
