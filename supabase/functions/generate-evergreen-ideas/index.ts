import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logApiUsage, calculateTokenCost } from "../_shared/logUsage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const ARCTIC_SHIFT_BASE = "https://arctic-shift.photon-reddit.com/api";

interface EvergreenFormula {
  id: string;
  slug: string;
  name: string;
  description: string;
  prompt_template: string;
  emotional_tones: string[];
  data_requirements: string[];
  scheduling_notes: string | null;
}

interface EvergreenIdea {
  title: string;
  summary: string;
  emotional_tone: string;
  key_facts: string[];
  scene_plan_hint: string;
}

/**
 * Fetch trending topics from school subreddits via Arctic Shift.
 * Returns a text summary of what fans are talking about (last 30 days).
 */
async function fetchTrendingTopics(
  subreddits: string[],
  schoolName: string
): Promise<string> {
  if (subreddits.length === 0) return "(no subreddit data available)";

  const thirtyDaysAgo = Math.floor(
    (Date.now() - 30 * 24 * 60 * 60 * 1000) / 1000
  );

  const results = await Promise.allSettled(
    subreddits.slice(0, 3).map(async (sub) => {
      const params = new URLSearchParams({
        subreddit: sub,
        limit: "20",
        after: String(thirtyDaysAgo),
        sort: "desc",
        sort_type: "score",
      });

      const resp = await fetch(
        `${ARCTIC_SHIFT_BASE}/posts/search?${params}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (!resp.ok) return [];
      const data = await resp.json();
      return data?.data ?? [];
    })
  );

  // Deduplicate and sort by engagement
  const allPosts = new Map<string, any>();
  for (const result of results) {
    if (result.status === "fulfilled") {
      for (const p of result.value) allPosts.set(p.id, p);
    }
  }

  const sorted = [...allPosts.values()]
    .sort(
      (a, b) =>
        (b.score ?? 0) + (b.num_comments ?? 0) -
        ((a.score ?? 0) + (a.num_comments ?? 0))
    )
    .slice(0, 15);

  if (sorted.length === 0) return "(no recent trending topics found)";

  const lines = sorted.map(
    (p) =>
      `- [r/${p.subreddit}] "${p.title}" (score: ${p.score ?? 0}, comments: ${p.num_comments ?? 0})`
  );

  return lines.join("\n");
}

/**
 * Select formulas for idea generation, prioritizing variety.
 * Checks which formulas have been used recently for this profile.
 */
async function selectFormulas(
  supabase: any,
  profileId: string,
  allFormulas: EvergreenFormula[],
  count: number
): Promise<EvergreenFormula[]> {
  // Get recently used formula IDs for this profile (last 30 days)
  const thirtyDaysAgo = new Date(
    Date.now() - 30 * 24 * 60 * 60 * 1000
  ).toISOString();

  const { data: recentIdeas } = await supabase
    .from("evergreen_ideas")
    .select("formula_id")
    .eq("profile_id", profileId)
    .gte("created_at", thirtyDaysAgo);

  const recentFormulaIds = new Set(
    (recentIdeas ?? []).map((i: any) => i.formula_id)
  );

  // Separate unused and used formulas
  const unused = allFormulas.filter((f) => !recentFormulaIds.has(f.id));
  const used = allFormulas.filter((f) => recentFormulaIds.has(f.id));

  // Prioritize unused, then cycle through used
  const selected: EvergreenFormula[] = [];

  // Shuffle for variety
  const shuffleArray = <T>(arr: T[]): T[] => {
    const shuffled = [...arr];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  };

  const shuffledUnused = shuffleArray(unused);
  const shuffledUsed = shuffleArray(used);

  for (const f of [...shuffledUnused, ...shuffledUsed]) {
    if (selected.length >= count) break;
    selected.push(f);
  }

  return selected;
}

serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const { profile_id, count = 5 } = body;

    if (!profile_id) {
      throw new Error("profile_id required");
    }

    const ideaCount = Math.min(Math.max(1, count), 10);

    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiKey) throw new Error("OPENAI_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Step 1: Load profile + school
    const { data: profile } = await supabase
      .from("profiles")
      .select(
        "id, name, slug, char_soul_md, personality_traits, catchphrases, school_id, schools(id, name, mascot, rivals, conference, subreddits, keywords, info_json)"
      )
      .eq("id", profile_id)
      .single();

    if (!profile) throw new Error("Profile not found");

    const school = (profile as any).schools;
    if (!school) throw new Error("No school linked to this profile");

    const schoolName: string = school.name ?? "";
    const mascot: string = school.mascot ?? "";
    const rivals: string[] = Array.isArray(school.rivals)
      ? school.rivals
      : [];
    const subreddits: string[] = Array.isArray(school.subreddits)
      ? school.subreddits
      : [];
    const conference: string = school.conference ?? "";

    // Extract content pillars from char_soul_md
    const pillarsMatch = (profile.char_soul_md ?? "").match(
      /##\s*Topics\s*&?\s*Content\s*Pillars[^\n]*\n([\s\S]*?)(?=\n##|\n---|$)/i
    );
    const contentPillars: string[] = [];
    if (pillarsMatch) {
      for (const line of pillarsMatch[1].split("\n")) {
        const trimmed = line.replace(/^[\s]*[•\-\*]\s*/, "").trim();
        if (trimmed) contentPillars.push(trimmed);
      }
    }

    // Extract school info for traditions/history
    const infoJson = school.info_json ?? {};
    const schoolContext = JSON.stringify(infoJson).substring(0, 2000);

    console.log(
      `generate-evergreen-ideas: profile="${profile.name}", school="${schoolName}", pillars=${contentPillars.length}, rivals=${rivals.length}`
    );

    // Step 2: Load all formulas
    const { data: allFormulas } = await supabase
      .from("evergreen_formulas")
      .select("*")
      .order("slug");

    if (!allFormulas || allFormulas.length === 0) {
      throw new Error("No evergreen formulas found. Run the migration first.");
    }

    // Step 3: Select formulas (prioritize variety)
    const selectedFormulas = await selectFormulas(
      supabase,
      profile_id,
      allFormulas,
      ideaCount
    );

    console.log(
      `generate-evergreen-ideas: selected ${selectedFormulas.length} formulas: ${selectedFormulas.map((f) => f.slug).join(", ")}`
    );

    // Step 4: Fetch trending topics from Reddit
    const trendingTopics = await fetchTrendingTopics(subreddits, schoolName);

    // Step 5: Build GPT prompt with all selected formulas
    const formulaBlocks = selectedFormulas
      .map((f, i) => {
        // Replace template variables
        const template = f.prompt_template
          .replace(/\{\{school_name\}\}/g, schoolName)
          .replace(/\{\{rival_name\}\}/g, rivals[0] ?? "their biggest rival")
          .replace(/\{\{trending_topics\}\}/g, trendingTopics.substring(0, 1500));

        return `--- FORMULA ${i + 1}: ${f.name} (${f.slug}) ---
${template}`;
      })
      .join("\n\n");

    const traits = (profile.personality_traits ?? []).join(", ");
    const catchphrases = (profile.catchphrases ?? []).join(", ");

    const gptPrompt = `You are an evergreen content strategist for a sports superfan video channel.

CHARACTER: ${profile.name} (${profile.slug})
Personality traits: ${traits}
Catchphrases: ${catchphrases}

SCHOOL: ${schoolName} ${mascot} (${conference})
RIVALS: ${rivals.join(", ") || "none specified"}
CONTENT PILLARS: ${contentPillars.join(", ") || "general sports content"}

SCHOOL CONTEXT & TRADITIONS:
${schoolContext}

TRENDING FAN TOPICS (from Reddit, last 30 days):
${trendingTopics}

Generate exactly ${ideaCount} video ideas, one per formula below. Each idea must be SPECIFIC to ${schoolName} — use real names, real history, real rivalries, real traditions. NO generic sports content.

${formulaBlocks}

For each idea, return:
- formula_slug: the slug of the formula used
- title: compelling video title, under 60 characters, written how a fan would say it
- summary: 2-3 sentence pitch explaining the specific angle and why fans will engage
- emotional_tone: primary tone (one of: hype, frustration, pride, anxiety, celebration, trash_talk, heartbreak, vindication)
- key_facts: array of 3-5 specific details to include (real names, stats, dates, scores)
- scene_plan_hint: how the character should physically react/perform in the video (desk slam, standing ovation, pacing, finger-wagging, etc.)

Return format: { "ideas": [...] }`;

    // Step 6: Call GPT-4o
    const gptStart = Date.now();
    const gptResponse = await fetch(
      "https://api.openai.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openaiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o",
          temperature: 0.8,
          response_format: { type: "json_object" },
          messages: [{ role: "user", content: gptPrompt }],
        }),
      }
    );

    if (!gptResponse.ok) {
      const errText = await gptResponse.text();
      throw new Error(`OpenAI API ${gptResponse.status}: ${errText}`);
    }

    const gptResult = await gptResponse.json();
    const gptElapsed = Date.now() - gptStart;

    await logApiUsage(supabase, {
      job_id: null,
      edge_function: "generate-evergreen-ideas",
      api_provider: "openai",
      model: "gpt-4o",
      prompt_tokens: gptResult.usage?.prompt_tokens ?? undefined,
      completion_tokens: gptResult.usage?.completion_tokens ?? undefined,
      duration_ms: gptElapsed,
      estimated_cost_cents: calculateTokenCost(
        "openai",
        "gpt-4o",
        gptResult.usage?.prompt_tokens ?? 0,
        gptResult.usage?.completion_tokens ?? 0
      ),
      metadata: { school: schoolName, formulas: selectedFormulas.map((f) => f.slug) },
    });

    const gptContent = gptResult.choices?.[0]?.message?.content ?? "{}";

    let parsed: { ideas?: any[] };
    try {
      parsed = JSON.parse(gptContent);
    } catch {
      console.error(
        "GPT JSON parse failed:",
        gptContent.substring(0, 300)
      );
      parsed = { ideas: [] };
    }

    const ideas = (parsed.ideas ?? []).slice(0, ideaCount);
    console.log(`generate-evergreen-ideas: GPT returned ${ideas.length} ideas`);

    // Step 7: Map formula slugs to IDs and insert into DB
    const formulaMap = new Map(allFormulas.map((f: any) => [f.slug, f.id]));

    const ideaRows = ideas.map((idea: any) => ({
      profile_id,
      school_id: school.id,
      formula_id: formulaMap.get(idea.formula_slug) ?? null,
      title: idea.title ?? "Untitled",
      summary: idea.summary ?? "",
      emotional_tone: idea.emotional_tone ?? "hype",
      raw: {
        key_facts: idea.key_facts ?? [],
        scene_plan_hint: idea.scene_plan_hint ?? "",
        formula_slug: idea.formula_slug ?? "",
        formula_name:
          selectedFormulas.find((f) => f.slug === idea.formula_slug)?.name ??
          "",
      },
      score: Math.min(10, Math.max(1, idea.score ?? 7)),
      used: false,
    }));

    if (ideaRows.length > 0) {
      const { error: insertErr } = await supabase
        .from("evergreen_ideas")
        .insert(ideaRows);
      if (insertErr) {
        console.error("evergreen_ideas insert error:", insertErr.message);
      }
    }

    // Re-fetch from DB to get IDs
    const { data: savedIdeas } = await supabase
      .from("evergreen_ideas")
      .select("*")
      .eq("profile_id", profile_id)
      .eq("used", false)
      .order("created_at", { ascending: false })
      .limit(ideaCount);

    return new Response(
      JSON.stringify({
        ideas: savedIdeas ?? ideaRows,
        formulas_used: selectedFormulas.map((f) => f.slug),
        trending_topics_found: trendingTopics !== "(no recent trending topics found)",
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("generate-evergreen-ideas error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
