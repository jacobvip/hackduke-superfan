import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { logApiUsage, calculateTokenCost } from "../_shared/logUsage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// --- Constants ---
const MAX_POSTS_PER_SUB = 15;
const MAX_COMMENTS_PER_POST = 10;
const MIN_SCORE_FOR_COMMENTS = 5;
const MAX_POST_AGE_DAYS = 14;
const MAX_THREADS_FOR_ANALYSIS = 15;
const ARCTIC_SHIFT_BASE = "https://arctic-shift.photon-reddit.com/api";

// --- Types ---
interface CommentObj {
  body: string;
  score: number;
  author: string;
}

interface AggregatedThread {
  title: string;
  selftext: string;
  subreddit: string;
  score: number;
  num_comments: number;
  flair: string | null;
  permalink: string;
  posted_at: string;
  top_comments: CommentObj[];
}

// --- Arctic Shift helpers ---
// Arctic Shift is a free Reddit archive API — no auth, no IP blocking, no CORS issues.

async function arcticGet(path: string): Promise<any> {
  const url = `${ARCTIC_SHIFT_BASE}${path}`;
  const resp = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Arctic Shift ${resp.status}: ${text.substring(0, 200)}`);
  }
  return resp.json();
}

async function searchPosts(
  subreddit: string,
  query: string | null,
  afterEpoch: number,
  limit: number
): Promise<any[]> {
  const params = new URLSearchParams({
    subreddit,
    limit: String(limit),
    after: String(afterEpoch),
    sort: "desc",
    sort_type: "created_utc",
  });
  if (query) params.set("title", query);

  const data = await arcticGet(`/posts/search?${params}`);
  return data?.data ?? [];
}

async function fetchComments(
  postId: string,
  limit: number
): Promise<CommentObj[]> {
  const params = new URLSearchParams({
    link_id: `t3_${postId}`,
    limit: String(limit),
    sort: "desc",
    sort_type: "created_utc",
  });

  const data = await arcticGet(`/comments/search?${params}`);
  const comments = data?.data ?? [];

  return comments
    .filter(
      (c: any) =>
        c.body &&
        c.body.length >= 15 &&
        c.author !== "AutoModerator" &&
        c.author !== "[deleted]" &&
        !c.body.startsWith("[removed]")
    )
    .slice(0, limit)
    .map((c: any) => ({ body: c.body.substring(0, 500), score: c.score ?? 0, author: c.author ?? "[deleted]" }));
}

/**
 * reddit-stories edge function
 *
 * Single-call: client sends { profile_id, school_name }.
 * Function scrapes Reddit via Arctic Shift API, analyzes with GPT-4o, stores in stories table.
 */
serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const { profile_id, school_name } = body;

    if (!profile_id && !school_name) {
      throw new Error("profile_id or school_name required");
    }

    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiKey) throw new Error("OPENAI_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // --- Step 1: Resolve school + subreddits ---
    let resolvedSchoolName = school_name;
    let schoolId: string | null = null;
    let schoolSubreddits: string[] = [];

    if (profile_id) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("workflow_md, school_id, schools(id, name, subreddits)")
        .eq("id", profile_id)
        .single();
      if (profile) {
        const school = (profile as any).schools;
        if (school) {
          schoolId = school.id;
          if (!resolvedSchoolName) resolvedSchoolName = school.name;
          schoolSubreddits = Array.isArray(school.subreddits)
            ? school.subreddits
            : [];
        }
      }
    }

    if (!resolvedSchoolName && !schoolSubreddits.length) {
      throw new Error("Could not resolve school name or subreddits");
    }

    // Simplify school name for Reddit search (strip "University of" etc.)
    const searchQuery = (resolvedSchoolName ?? "")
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

    const allSubs = [...schoolSubreddits, ...generalSubs.slice(0, 3)];
    if (allSubs.length === 0) {
      allSubs.push("CollegeBasketball", "CFB");
    }

    console.log(
      `reddit-stories: school="${resolvedSchoolName}", search="${searchQuery}", subs=[${allSubs.join(",")}]`
    );

    // --- Step 2: Scrape via Arctic Shift ---
    const afterEpoch = Math.floor(
      (Date.now() - MAX_POST_AGE_DAYS * 24 * 60 * 60 * 1000) / 1000
    );
    const allPosts = new Map<string, any>();
    const arcticStart = Date.now();

    for (const sub of allSubs) {
      try {
        // For school-specific subs, get all recent posts
        // For general subs, search by school name
        const isSchoolSub = schoolSubreddits.includes(sub);
        const query = isSchoolSub ? null : searchQuery;

        const posts = await searchPosts(sub, query, afterEpoch, MAX_POSTS_PER_SUB);
        for (const p of posts) {
          allPosts.set(p.id, p);
        }

        // Also search school-specific subs by name for better coverage
        if (isSchoolSub && searchQuery) {
          const searchPosts2 = await searchPosts(sub, searchQuery, afterEpoch, MAX_POSTS_PER_SUB);
          for (const p of searchPosts2) {
            allPosts.set(p.id, p);
          }
        }
      } catch (err) {
        console.error(`reddit-stories: failed fetching r/${sub}:`, err);
      }
    }

    // Sort by engagement (score + num_comments) and take top threads
    const sorted = [...allPosts.values()].sort(
      (a, b) =>
        (b.score ?? 0) + (b.num_comments ?? 0) -
        ((a.score ?? 0) + (a.num_comments ?? 0))
    );
    const topPosts = sorted.slice(0, MAX_THREADS_FOR_ANALYSIS);

    console.log(
      `reddit-stories: ${allPosts.size} total posts, top ${topPosts.length} for analysis`
    );

    if (topPosts.length === 0) {
      return new Response(
        JSON.stringify({
          stories: [],
          message:
            "No recent Reddit posts found for this school. Try a custom topic instead.",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- Step 3: Fetch comments for high-engagement posts ---
    const threads: AggregatedThread[] = [];
    for (const post of topPosts) {
      let topComments: CommentObj[] = [];
      if (
        (post.score ?? 0) >= MIN_SCORE_FOR_COMMENTS ||
        (post.num_comments ?? 0) >= 5
      ) {
        try {
          topComments = await fetchComments(post.id, MAX_COMMENTS_PER_POST);
        } catch (err) {
          console.error(
            `reddit-stories: comments failed for ${post.id}:`,
            err
          );
        }
      }

      threads.push({
        title: post.title ?? "",
        selftext: (post.selftext || "").substring(0, 500),
        subreddit: post.subreddit ?? "",
        score: post.score ?? 0,
        num_comments: post.num_comments ?? 0,
        flair: post.link_flair_text ?? null,
        permalink: post.permalink ?? `/r/${post.subreddit}/comments/${post.id}`,
        posted_at: post.created_utc
          ? new Date(post.created_utc * 1000).toISOString()
          : new Date().toISOString(),
        top_comments: topComments,
      });
    }

    await logApiUsage(supabase, {
      job_id: null,
      edge_function: "reddit-stories",
      api_provider: "arctic_shift",
      duration_ms: Date.now() - arcticStart,
      estimated_cost_cents: 0,
      metadata: { subreddits: allSubs, post_count: allPosts.size, school: resolvedSchoolName },
    });

    // --- Step 4: GPT-4o analysis ---
    console.log(
      `reddit-stories: analyzing ${threads.length} threads with GPT-4o`
    );
    const todayStr = new Date().toISOString().split("T")[0];
    const threadsForGpt = threads.map(t => ({
      ...t,
      top_comments: t.top_comments.map(c => c.body),
    }));
    const threadsSummary = JSON.stringify(threadsForGpt);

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
          temperature: 0.3,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: `You are a college sports story analyst. Today is ${todayStr}.

You receive aggregated Reddit threads (posts + top fan comments) about a school's sports program. Your job is to identify the most compelling storylines for a fan-focused video character.

Return JSON with this schema:
{
  "stories": [{
    "title": "string — compelling headline",
    "summary": "string — 2-3 sentence narrative summary",
    "event_type": "string — game_result | recruiting | transfer_portal | coaching | rivalry | scandal | rankings | injury | milestone | other",
    "narrative_angle": "string — the emotional hook for a fan character video",
    "emotional_tone": "string — hype | frustration | pride | anxiety | celebration | trash_talk | heartbreak | vindication",
    "fan_sentiment": {
      "positive": 0.0-1.0,
      "negative": 0.0-1.0,
      "neutral": 0.0-1.0
    },
    "top_fan_quotes": ["string — 3-5 best authentic fan comments from the threads"],
    "key_facts": ["string — 3-6 specific facts: scores, stats, records, names"],
    "scene_plan_hint": "string — suggestion for how a superfan character would react on camera",
    "source_threads": ["string — reddit permalinks used"],
    "score": 1-10
  }]
}

RULES:
- Return 3-8 stories, ranked by score (best first).
- Score based on: recency (today=10, 7d ago=4), fan engagement (upvotes+comments), emotional intensity, video-worthiness.
- Merge related threads into single stories (e.g., multiple post-game reaction threads = 1 story).
- top_fan_quotes must be REAL quotes from the provided comments, not invented.
- If there isn't enough data for a story, omit it — quality over quantity.
- scene_plan_hint should be specific: "character slams desk", "character does victory dance", etc.`,
            },
            {
              role: "user",
              content: `Analyze these Reddit threads about ${resolvedSchoolName} and extract the top storylines:\n\n${threadsSummary}`,
            },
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
      edge_function: "reddit-stories",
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
      metadata: { school: resolvedSchoolName, thread_count: threads.length },
    });
    const gptContent = gptResult.choices?.[0]?.message?.content ?? "{}";

    let parsed: { stories?: any[] };
    try {
      parsed = JSON.parse(gptContent);
    } catch (e) {
      console.error(
        "GPT JSON parse failed:",
        e,
        gptContent.substring(0, 300)
      );
      parsed = { stories: [] };
    }

    const analyzedStories = parsed.stories ?? [];
    console.log(
      `reddit-stories: GPT returned ${analyzedStories.length} stories`
    );

    // Attach raw comment objects (with score/author) to each story for richer script gen
    for (const story of analyzedStories) {
      const sourcePermalinks = story.source_threads ?? [];
      const matchedComments: CommentObj[] = [];
      for (const thread of threads) {
        if (sourcePermalinks.some((p: string) => thread.permalink.includes(p) || p.includes(thread.permalink))) {
          matchedComments.push(...thread.top_comments);
        }
      }
      const commentsPool = matchedComments.length > 0 ? matchedComments : threads.flatMap(t => t.top_comments);
      story.raw_comments = commentsPool
        .sort((a, b) => b.score - a.score)
        .slice(0, 15);
    }

    // --- Step 5: Store in stories table ---
    if (profile_id) {
      const oneDayAgo = new Date(
        Date.now() - 24 * 60 * 60 * 1000
      ).toISOString();
      await supabase
        .from("stories")
        .delete()
        .eq("profile_id", profile_id)
        .lt("created_at", oneDayAgo);
    }

    const storyRows = analyzedStories.map((s: any) => ({
      school_id: schoolId,
      profile_id: profile_id ?? null,
      title: s.title ?? "Untitled",
      url: s.source_threads?.[0]
        ? `https://www.reddit.com${s.source_threads[0]}`
        : null,
      source: "reddit",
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
      .eq("profile_id", profile_id ?? "")
      .gte(
        "created_at",
        new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
      )
      .order("score", { ascending: false })
      .limit(10);

    return new Response(
      JSON.stringify({ stories: savedStories ?? storyRows }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("reddit-stories error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
