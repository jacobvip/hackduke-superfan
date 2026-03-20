import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logApiUsage, calculateTokenCost } from "../_shared/logUsage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const ARCTIC_SHIFT_BASE = "https://arctic-shift.photon-reddit.com/api";
const EXA_BASE = "https://api.exa.ai/search";
const BLUESKY_BASE = "https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts";
const SOURCE_TIMEOUT_MS = 5000;

interface SchoolKeywords {
  hashtags: string[];
  search_terms: string[];
  beat_reporters: string[];
  espn_team_ids: Record<string, string>;
}

interface StoryIdea {
  title: string;
  summary: string;
  event_type: string;
  score: number;
  sources: string[];
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = SOURCE_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { ...options, signal: controller.signal });
    return resp;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchExaTweets(
  keywords: SchoolKeywords,
  exaKey: string
): Promise<string> {
  const queryParts = [
    ...keywords.search_terms,
    ...keywords.hashtags,
  ];
  const query = queryParts.join(" OR ");
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split("T")[0];

  const resp = await fetchWithTimeout(EXA_BASE, {
    method: "POST",
    headers: {
      "x-api-key": exaKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query,
      category: "tweet",
      type: "auto",
      livecrawl: "preferred",
      num_results: 15,
      startPublishedDate: sevenDaysAgo,
      contents: { highlights: { max_characters: 4000 } },
    }),
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Exa tweets ${resp.status}: ${text.substring(0, 200)}`);
  }

  const data = await resp.json();
  const results = data.results ?? [];
  const lines = results.map((r: any) => {
    const highlights = (r.highlights ?? []).join(" ").substring(0, 300);
    const author = r.author ?? r.url ?? "";
    const date = r.publishedDate ?? "";
    return `- @${author} (${date}): ${r.title ?? ""} ${highlights}`;
  });
  return lines.join("\n").substring(0, 4000);
}

async function fetchExaNews(
  schoolName: string,
  mascot: string,
  exaKey: string
): Promise<string> {
  const query = `"${schoolName}" athletics OR ${mascot} sports`;

  const resp = await fetchWithTimeout(EXA_BASE, {
    method: "POST",
    headers: {
      "x-api-key": exaKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query,
      category: "news",
      type: "auto",
      livecrawl: "preferred",
      num_results: 10,
      contents: { highlights: { max_characters: 4000 } },
    }),
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Exa news ${resp.status}: ${text.substring(0, 200)}`);
  }

  const data = await resp.json();
  const results = data.results ?? [];
  const lines = results.map((r: any) => {
    const highlights = (r.highlights ?? []).join(" ").substring(0, 400);
    return `- ${r.title ?? ""} (${r.publishedDate ?? ""}): ${highlights}`;
  });
  return lines.join("\n").substring(0, 4000);
}

async function fetchRedditInner(
  subreddits: string[],
  searchQuery: string,
  generalSubs: string[]
): Promise<string> {
  const afterEpoch = Math.floor(
    (Date.now() - 14 * 24 * 60 * 60 * 1000) / 1000
  );
  const allSubs = [...subreddits, ...generalSubs.slice(0, 2)];
  if (allSubs.length === 0) allSubs.push("CollegeBasketball", "CFB");

  // Fetch all subreddits in parallel
  const postResults = await Promise.allSettled(
    allSubs.map(async (sub) => {
      const isSchoolSub = subreddits.includes(sub);
      const query = isSchoolSub ? null : searchQuery;
      const params = new URLSearchParams({
        subreddit: sub,
        limit: "15",
        after: String(afterEpoch),
        sort: "desc",
        sort_type: "created_utc",
      });
      if (query) params.set("title", query);

      const resp = await fetchWithTimeout(
        `${ARCTIC_SHIFT_BASE}/posts/search?${params}`
      );
      if (!resp.ok) return [];
      const data = await resp.json();
      return data?.data ?? [];
    })
  );

  const allPosts = new Map<string, any>();
  for (const result of postResults) {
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
    .slice(0, 10);

  // Fetch top comments in parallel (max 5 posts to keep it fast)
  const topForComments = sorted.slice(0, 5);
  const commentResults = await Promise.allSettled(
    topForComments.map(async (post) => {
      const cParams = new URLSearchParams({
        link_id: `t3_${post.id}`,
        limit: "5",
        sort: "desc",
        sort_type: "created_utc",
      });
      const cResp = await fetchWithTimeout(
        `${ARCTIC_SHIFT_BASE}/comments/search?${cParams}`
      );
      if (!cResp.ok) return [];
      const cData = await cResp.json();
      return (cData?.data ?? [])
        .filter(
          (c: any) =>
            c.body?.length >= 15 &&
            c.author !== "AutoModerator" &&
            c.author !== "[deleted]"
        )
        .slice(0, 5)
        .map((c: any) => c.body.substring(0, 200));
    })
  );

  const lines: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const post = sorted[i];
    lines.push(
      `- [r/${post.subreddit}] "${post.title}" (score: ${post.score ?? 0}, comments: ${post.num_comments ?? 0})`
    );
    if (i < topForComments.length) {
      const cResult = commentResults[i];
      const comments = cResult.status === "fulfilled" ? cResult.value : [];
      for (const c of comments) {
        lines.push(`  > "${c}"`);
      }
    }
  }

  return lines.join("\n");
}

// Wrap with outer 5-second timeout so Reddit doesn't hold up the whole request
async function fetchReddit(
  subreddits: string[],
  searchQuery: string,
  generalSubs: string[]
): Promise<string> {
  return Promise.race([
    fetchRedditInner(subreddits, searchQuery, generalSubs),
    new Promise<string>((_, reject) =>
      setTimeout(() => reject(new Error("Reddit fetch timed out")), SOURCE_TIMEOUT_MS)
    ),
  ]);
}

async function fetchEspn(
  espnTeamIds: Record<string, string>
): Promise<string> {
  const sports = [
    { key: "football", path: "football/college-football" },
    { key: "mens-basketball", path: "basketball/mens-college-basketball" },
    { key: "baseball", path: "baseball/college-baseball" },
  ];

  const sportsToFetch = sports.filter((s) => espnTeamIds[s.key]);

  const results = await Promise.allSettled(
    sportsToFetch.map(async (sport) => {
      const teamId = espnTeamIds[sport.key];
      const url = `https://site.api.espn.com/apis/site/v2/sports/${sport.path}/teams/${teamId}/schedule`;
      const resp = await fetchWithTimeout(url);
      if (!resp.ok) return [];
      const data = await resp.json();

      const events = data?.events ?? [];
      return events.slice(-8).map((event: any) => {
        const name = event.name ?? "";
        const date = event.date ?? "";
        const status = event.competitions?.[0]?.status?.type?.description ?? "";
        const score = event.competitions?.[0]?.competitors
          ?.map((c: any) => `${c.team?.abbreviation ?? "?"} ${c.score ?? "?"}`)
          .join(" vs ") ?? "";
        return `- [${sport.key}] ${name} (${date}) — ${status} ${score}`;
      });
    })
  );

  const lines: string[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") lines.push(...result.value);
  }
  return lines.join("\n");
}

async function fetchBluesky(keywords: SchoolKeywords): Promise<string> {
  const query = keywords.search_terms.slice(0, 2).join(" ");

  const params = new URLSearchParams({ q: query, limit: "15" });
  const resp = await fetchWithTimeout(
    `${BLUESKY_BASE}?${params}`
  );

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Bluesky ${resp.status}: ${text.substring(0, 200)}`);
  }

  const data = await resp.json();
  const posts = data?.posts ?? [];
  const lines = posts.map((p: any) => {
    const text = (p.record?.text ?? "").substring(0, 200);
    const author = p.author?.handle ?? "";
    const date = p.record?.createdAt ?? "";
    return `- @${author} (${date}): ${text}`;
  });

  return lines.join("\n");
}

serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const { profile_id } = body;

    if (!profile_id) {
      throw new Error("profile_id required");
    }

    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiKey) throw new Error("OPENAI_API_KEY not configured");

    const exaKey = Deno.env.get("EXA_API_KEY");
    if (!exaKey) throw new Error("EXA_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Step 1: Resolve school context
    const { data: profile } = await supabase
      .from("profiles")
      .select("school_id, schools(id, name, mascot, rivals, conference, subreddits, keywords)")
      .eq("id", profile_id)
      .single();

    if (!profile) throw new Error("Profile not found");

    const school = (profile as any).schools;
    if (!school) throw new Error("No school linked to this profile");

    const schoolId: string = school.id;
    const schoolName: string = school.name ?? "";
    const mascot: string = school.mascot ?? "";
    const subreddits: string[] = Array.isArray(school.subreddits) ? school.subreddits : [];
    const keywords: SchoolKeywords = school.keywords ?? {
      hashtags: [],
      search_terms: [],
      beat_reporters: [],
      espn_team_ids: {},
    };

    // Build search query for Reddit (strip "University of" etc.)
    const searchQuery = schoolName
      .replace(/^(University of |The )/i, "")
      .replace(/ at .*$/i, "")
      .trim();

    // Get general subs from scrape_sources
    const { data: generalSources } = await supabase
      .from("scrape_sources")
      .select("subreddit")
      .eq("enabled", true)
      .in("category", ["general", "conference"]);
    const generalSubs = (generalSources ?? []).map((s: any) => s.subreddit);

    console.log(`story-ideas: school="${schoolName}", mascot="${mascot}", subs=[${subreddits.join(",")}]`);

    // Step 2: Parallel source fetches
    const sourceStart = Date.now();
    const sourceResults = await Promise.allSettled([
      fetchExaTweets(keywords, exaKey),
      fetchExaNews(schoolName, mascot, exaKey),
      fetchReddit(subreddits, searchQuery, generalSubs),
      fetchEspn(keywords.espn_team_ids ?? {}),
      fetchBluesky(keywords),
    ]);
    const sourceElapsed = Date.now() - sourceStart;

    const sourceNames = ["tweets", "news", "reddit", "espn", "bluesky"];
    const sourceData: Record<string, string> = {};
    let successCount = 0;

    for (let i = 0; i < sourceResults.length; i++) {
      const result = sourceResults[i];
      if (result.status === "fulfilled" && result.value) {
        sourceData[sourceNames[i]] = result.value;
        successCount++;
        console.log(`story-ideas: ${sourceNames[i]} returned ${result.value.length} chars`);
      } else {
        const reason = result.status === "rejected" ? result.reason : "empty";
        console.error(`story-ideas: ${sourceNames[i]} failed:`, reason);
        sourceData[sourceNames[i]] = "(no data available)";
      }
    }

    // Log Exa calls (tweets + news)
    await logApiUsage(supabase, {
      job_id: null,
      edge_function: "story-ideas",
      api_provider: "exa",
      duration_ms: sourceElapsed,
      estimated_cost_cents: 0,
      metadata: { queries: ["tweets", "news"], school: schoolName },
    });
    // Log Arctic Shift (Reddit)
    await logApiUsage(supabase, {
      job_id: null,
      edge_function: "story-ideas",
      api_provider: "arctic_shift",
      duration_ms: sourceElapsed,
      estimated_cost_cents: 0,
      metadata: { subreddits, school: schoolName },
    });
    // Log ESPN
    await logApiUsage(supabase, {
      job_id: null,
      edge_function: "story-ideas",
      api_provider: "espn",
      duration_ms: sourceElapsed,
      estimated_cost_cents: 0,
      metadata: { espn_team_ids: keywords.espn_team_ids ?? {} },
    });
    // Log Bluesky
    await logApiUsage(supabase, {
      job_id: null,
      edge_function: "story-ideas",
      api_provider: "bluesky",
      duration_ms: sourceElapsed,
      estimated_cost_cents: 0,
      metadata: { query: keywords.search_terms.slice(0, 2).join(" ") },
    });

    if (successCount < 3) {
      return new Response(
        JSON.stringify({
          error: `Only ${successCount} of 5 sources returned data. Try "Find Stories on Reddit" as a fallback.`,
        }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Step 3: GPT-4o synthesis
    const todayStr = new Date().toISOString().split("T")[0];
    const gptPrompt = `You are a college sports analyst for ${schoolName} (${mascot}). Today is ${todayStr}.

Here is current data from multiple sources about ${schoolName} athletics:

[TWEETS]
${sourceData.tweets}

[NEWS ARTICLES]
${sourceData.news}

[REDDIT THREADS & COMMENTS]
${sourceData.reddit}

[ESPN SCORES & SCHEDULE]
${sourceData.espn}

[BLUESKY POSTS]
${sourceData.bluesky}

Analyze all sources and return exactly 5 story ideas as JSON.

Each story must have:
- title: A punchy headline written how a fan would describe it (e.g., "Kentucky Upset by Unranked South Carolina 78-73")
- summary: 2-3 sentences blending what happened, why it matters, and how fans are reacting. Include specific fan quotes or beat reporter takes when available. The summary should make it obvious why this is a good video topic.
- event_type: one of game_result | recruiting | transfer_portal | coaching | rivalry | rankings | injury | milestone | other
- score: 1-10 importance ranking
- sources: array of which sources contributed (e.g., ["tweets", "reddit", "espn"])

Stories can be about recent events OR ongoing narratives (recruiting class, coach on hot seat, rivalry preview, upcoming big game, etc.).

Merge related signals across sources — a tweet about the same game as a Reddit thread is one story, not two.

Rank by what a diehard ${mascot} fan would care about most right now.

Return format: { "stories": [...] }`;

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
          temperature: 0.7,
          response_format: { type: "json_object" },
          messages: [
            { role: "user", content: gptPrompt },
          ],
        }),
      }
    );

    if (!gptResponse.ok) {
      const errText = await gptResponse.text();
      throw new Error(`OpenAI API ${gptResponse.status}: ${errText}`);
    }

    const gptResult = await gptResponse.json();
    await logApiUsage(supabase, {
      job_id: null,
      edge_function: "story-ideas",
      api_provider: "openai",
      model: "gpt-4o",
      prompt_tokens: gptResult.usage?.prompt_tokens ?? undefined,
      completion_tokens: gptResult.usage?.completion_tokens ?? undefined,
      duration_ms: Date.now() - gptStart,
      estimated_cost_cents: calculateTokenCost(
        "openai",
        "gpt-4o",
        gptResult.usage?.prompt_tokens ?? 0,
        gptResult.usage?.completion_tokens ?? 0
      ),
      metadata: { school: schoolName },
    });
    const gptContent = gptResult.choices?.[0]?.message?.content ?? "{}";

    let parsed: { stories?: StoryIdea[] };
    try {
      parsed = JSON.parse(gptContent);
    } catch {
      console.error("GPT JSON parse failed:", gptContent.substring(0, 300));
      parsed = { stories: [] };
    }

    const stories = (parsed.stories ?? []).slice(0, 5);
    console.log(`story-ideas: GPT returned ${stories.length} stories`);

    // Step 4: Write to database
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    await supabase
      .from("stories")
      .delete()
      .eq("profile_id", profile_id)
      .eq("source", "multi")
      .lt("created_at", oneDayAgo);

    const storyRows = stories.map((s) => ({
      school_id: schoolId,
      profile_id,
      title: s.title ?? "Untitled",
      url: null,
      source: "multi",
      category: s.event_type ?? null,
      score: s.score ?? 0,
      raw: s,
    }));

    if (storyRows.length > 0) {
      const { error: insertErr } = await supabase
        .from("stories")
        .insert(storyRows);
      if (insertErr) {
        console.error("stories insert error:", insertErr.message);
      }
    }

    // Re-fetch from DB to get IDs
    const { data: savedStories } = await supabase
      .from("stories")
      .select("*")
      .eq("profile_id", profile_id)
      .eq("source", "multi")
      .gte("created_at", oneDayAgo)
      .order("score", { ascending: false })
      .limit(5);

    return new Response(
      JSON.stringify({ stories: savedStories ?? storyRows }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("story-ideas error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
