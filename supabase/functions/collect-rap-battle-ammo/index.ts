import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logApiUsage, calculateTokenCost } from "../_shared/logUsage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ARCTIC_SHIFT_BASE = "https://arctic-shift.photon-reddit.com/api";

async function arcticGet(path: string): Promise<any> {
  const url = `${ARCTIC_SHIFT_BASE}${path}`;
  const resp = await fetch(url, { headers: { Accept: "application/json" } });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Arctic Shift ${resp.status}: ${text.substring(0, 200)}`);
  }
  return resp.json();
}

async function searchRedditTrashTalk(
  schoolA: string,
  schoolB: string,
  subreddits: string[]
): Promise<string[]> {
  const trashTalk: string[] = [];
  const afterEpoch = Math.floor((Date.now() - 365 * 24 * 60 * 60 * 1000) / 1000);

  for (const sub of subreddits) {
    try {
      // Search for rivalry posts
      const queries = [
        `${schoolA} ${schoolB}`,
        `${schoolA} vs ${schoolB}`,
        `${schoolB} sucks`,
        `${schoolA} sucks`,
      ];

      for (const query of queries.slice(0, 2)) {
        const params = new URLSearchParams({
          subreddit: sub,
          limit: "10",
          after: String(afterEpoch),
          sort: "desc",
          sort_type: "score",
          title: query,
        });

        const data = await arcticGet(`/posts/search?${params}`);
        const posts = data?.data ?? [];

        for (const post of posts.slice(0, 5)) {
          // Fetch top comments for trash talk
          const commentParams = new URLSearchParams({
            link_id: `t3_${post.id}`,
            limit: "15",
            sort: "desc",
            sort_type: "score",
          });

          try {
            const commentData = await arcticGet(`/comments/search?${commentParams}`);
            const comments = commentData?.data ?? [];
            for (const c of comments) {
              if (
                c.body &&
                c.body.length >= 20 &&
                c.body.length <= 500 &&
                c.author !== "AutoModerator" &&
                c.author !== "[deleted]" &&
                !c.body.startsWith("[removed]") &&
                (c.score ?? 0) >= 3
              ) {
                trashTalk.push(c.body.substring(0, 400));
              }
            }
          } catch {
            // Skip comment fetch errors
          }
        }
      }
    } catch (err) {
      console.error(`Arctic Shift error for r/${sub}:`, err);
    }
  }

  return trashTalk.slice(0, 50);
}

async function searchPerplexity(
  perplexityKey: string,
  schoolA: string,
  schoolB: string
): Promise<string> {
  const todayStr = new Date().toISOString().split("T")[0];
  const response = await fetch("https://api.perplexity.ai/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${perplexityKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "sonar",
      messages: [
        {
          role: "system",
          content: `You are a college sports rivalry researcher. Today is ${todayStr}. Return detailed, factual information.`,
        },
        {
          role: "user",
          content: `Research the ${schoolA} vs ${schoolB} SEC rivalry. I need:
1. All-time head-to-head record (football, basketball, baseball)
2. Recent game results (last 3 years with scores)
3. Notable coaching drama, firings, scandals at both schools
4. Recruiting wins/losses between the two
5. Fan culture differences - traditions, tailgating, chants, stadium quirks
6. State stereotypes and cultural differences
7. Memes, viral moments, embarrassing losses for both schools
8. Championship droughts, recent titles
9. NIL deals, transfer portal drama
10. Historic rivalry moments and traditions
11. Current season status and rankings

Be EXTREMELY specific. Include dates, scores, names, stats. No generic information.`,
        },
      ],
      search_recency_filter: "month",
      temperature: 0.2,
    }),
  });

  const result = await response.json();
  return result.choices?.[0]?.message?.content ?? "";
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { profile_id_a, profile_id_b, job_id } = await req.json();
    if (!profile_id_a || !profile_id_b) throw new Error("profile_id_a and profile_id_b required");

    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    const perplexityKey = Deno.env.get("PERPLEXITY_API_KEY");
    if (!openaiKey) throw new Error("OPENAI_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Fetch both profiles and their schools
    const [profileARes, profileBRes] = await Promise.all([
      supabase.from("profiles").select("*, schools(*)").eq("id", profile_id_a).single(),
      supabase.from("profiles").select("*, schools(*)").eq("id", profile_id_b).single(),
    ]);
    if (profileARes.error) throw profileARes.error;
    if (profileBRes.error) throw profileBRes.error;

    const profileA = profileARes.data;
    const profileB = profileBRes.data;
    const schoolA = (profileA as any).schools;
    const schoolB = (profileB as any).schools;
    const schoolNameA = schoolA?.name ?? "School A";
    const schoolNameB = schoolB?.name ?? "School B";

    console.log(`collect-rap-battle-ammo: ${profileA.name} (${schoolNameA}) vs ${profileB.name} (${schoolNameB})`);

    // Update job progress if job_id provided
    if (job_id) {
      await supabase.from("generation_jobs").update({ progress: 5 }).eq("id", job_id);
    }

    // Gather data from multiple sources in parallel
    const arcticStart = Date.now();
    const subreddits = [
      ...(schoolA?.subreddits ?? []),
      ...(schoolB?.subreddits ?? []),
      "CFB",
      "CollegeBasketball",
    ];

    const [redditTrashTalk, perplexityResearch, schoolInfoA, schoolInfoB] = await Promise.all([
      searchRedditTrashTalk(schoolNameA, schoolNameB, subreddits).catch((e) => {
        console.error("Reddit search failed:", e);
        return [] as string[];
      }),
      perplexityKey
        ? searchPerplexity(perplexityKey, schoolNameA, schoolNameB).catch((e) => {
            console.error("Perplexity search failed:", e);
            return "";
          })
        : Promise.resolve(""),
      Promise.resolve(schoolA?.info_json ?? {}),
      Promise.resolve(schoolB?.info_json ?? {}),
    ]);

    await logApiUsage(supabase, {
      job_id: job_id ?? undefined,
      edge_function: "collect-rap-battle-ammo",
      api_provider: "arctic_shift",
      duration_ms: Date.now() - arcticStart,
      estimated_cost_cents: 0,
      metadata: { trash_talk_count: redditTrashTalk.length },
    });

    if (job_id) {
      await supabase.from("generation_jobs").update({ progress: 20 }).eq("id", job_id);
    }

    // Use GPT-4o to synthesize everything into a structured burn sheet
    const gptStart = Date.now();
    const gptResponse = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openaiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o",
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `You are an expert comedy writer and college sports analyst. Your job is to create a "burn sheet" — a detailed ammunition list for a rap battle between two SEC school characters.

Return JSON with this EXACT schema:
{
  "character_a": {
    "name": "${profileA.name}",
    "school_name": "${schoolNameA}",
    "ammo_against_b": ["string — specific, factual burns against School B. Each should be a concrete incident, stat, or cultural observation. 15-25 items."]
  },
  "character_b": {
    "name": "${profileB.name}",
    "school_name": "${schoolNameB}",
    "ammo_against_a": ["string — specific, factual burns against School A. 15-25 items."]
  },
  "head_to_head": ["string — specific head-to-head facts, all-time records, recent results"],
  "rivalry_history": ["string — rivalry traditions, memorable moments, cultural context"],
  "sources": ["string — sources used"]
}

RULES:
- Every burn must reference something SPECIFIC and VERIFIABLE: a score, a date, a name, a scandal, a meme
- Organize burns into categories mentally: sports failures, fan culture, state stereotypes, coaching drama, memes/viral, recruiting
- The best burns combine sports facts with cultural humor
- Include state-level burns (not just school): food, weather, accent, economy, politics
- Mine the Reddit comments for authentic fan trash talk angles
- "Your team is bad" is WORTHLESS. "You lost to Georgia State at home in 2019 — a program that didn't exist 10 years prior" is GOLD`,
          },
          {
            role: "user",
            content: `Create a burn sheet for: ${profileA.name} (${schoolNameA}) vs ${profileB.name} (${schoolNameB})

CHARACTER A PERSONALITY:
${profileA.char_soul_md?.substring(0, 1000) ?? "No personality data"}

CHARACTER B PERSONALITY:
${profileB.char_soul_md?.substring(0, 1000) ?? "No personality data"}

SCHOOL A INFO:
${JSON.stringify(schoolInfoA).substring(0, 1000)}
Mascot: ${schoolA?.mascot ?? "unknown"}
Colors: ${schoolA?.primary_color ?? "unknown"}, ${schoolA?.secondary_color ?? "unknown"}
Rivals: ${JSON.stringify(schoolA?.rivals ?? [])}

SCHOOL B INFO:
${JSON.stringify(schoolInfoB).substring(0, 1000)}
Mascot: ${schoolB?.mascot ?? "unknown"}
Colors: ${schoolB?.primary_color ?? "unknown"}, ${schoolB?.secondary_color ?? "unknown"}
Rivals: ${JSON.stringify(schoolB?.rivals ?? [])}

PERPLEXITY RESEARCH (recent facts):
${perplexityResearch.substring(0, 3000)}

REDDIT TRASH TALK (authentic fan burns):
${redditTrashTalk.slice(0, 30).map((t, i) => `${i + 1}. ${t}`).join("\n")}`,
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
      edge_function: "collect-rap-battle-ammo",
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
    let burnSheet: any;
    try {
      burnSheet = JSON.parse(gptContent);
    } catch {
      console.error("Failed to parse burn sheet:", gptContent.substring(0, 500));
      burnSheet = {
        character_a: { name: profileA.name, school_name: schoolNameA, ammo_against_b: [] },
        character_b: { name: profileB.name, school_name: schoolNameB, ammo_against_a: [] },
        head_to_head: [],
        rivalry_history: [],
        sources: [],
      };
    }

    // Add profile IDs to the burn sheet
    burnSheet.character_a.profile_id = profile_id_a;
    burnSheet.character_b.profile_id = profile_id_b;

    console.log(
      `collect-rap-battle-ammo: A has ${burnSheet.character_a.ammo_against_b?.length ?? 0} burns, B has ${burnSheet.character_b.ammo_against_a?.length ?? 0} burns`
    );

    // Store ammo on the job if job_id provided
    if (job_id) {
      await supabase
        .from("generation_jobs")
        .update({
          rap_battle_ammo: burnSheet,
          progress: 30,
          status: "scene_review", // Signal frontend to show ammo for review
        })
        .eq("id", job_id);
    }

    return new Response(JSON.stringify({ burn_sheet: burnSheet }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("collect-rap-battle-ammo error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
