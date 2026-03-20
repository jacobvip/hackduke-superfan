import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ARCTIC_SHIFT_BASE = "https://arctic-shift.photon-reddit.com/api";
const MAX_COMMENTS = 25;
const MAX_RAW_COMMENTS = 15;

interface CommentObj {
  body: string;
  score: number;
  author: string;
}

interface ParsedRedditUrl {
  postId: string;
  subreddit: string | null;
  permalink: string | null;
}

function parseRedditUrl(url: string): ParsedRedditUrl | null {
  // Handle: reddit.com/r/sub/comments/ID/..., redd.it/ID, bare ID
  const fullMatch = url.match(/reddit\.com\/r\/(\w+)\/comments\/(\w+)/);
  if (fullMatch) {
    const sub = fullMatch[1];
    const id = fullMatch[2];
    // Extract permalink (everything from /r/ onward, strip trailing slash)
    const permalinkMatch = url.match(/(\/r\/\w+\/comments\/\w+[^\s?#]*)/);
    return { postId: id, subreddit: sub, permalink: permalinkMatch?.[1]?.replace(/\/$/, "") ?? `/r/${sub}/comments/${id}` };
  }
  const shortMatch = url.match(/redd\.it\/(\w+)/);
  if (shortMatch) return { postId: shortMatch[1], subreddit: null, permalink: null };
  // Bare alphanumeric ID fallback (6-10 chars)
  const bareMatch = url.match(/^(\w{6,10})$/);
  if (bareMatch) return { postId: bareMatch[1], subreddit: null, permalink: null };
  return null;
}

async function arcticGet(path: string): Promise<any> {
  const url = `${ARCTIC_SHIFT_BASE}${path}`;
  const resp = await fetch(url, { headers: { Accept: "application/json" } });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Arctic Shift ${resp.status}: ${text.substring(0, 200)}`);
  }
  return resp.json();
}

async function fetchPost(postId: string, subreddit: string | null): Promise<any> {
  // Strategy 1: If we have the subreddit, search Arctic Shift by subreddit and find by ID
  if (subreddit) {
    try {
      const params = new URLSearchParams({
        subreddit,
        limit: "100",
        sort: "desc",
        sort_type: "created_utc",
      });
      const data = await arcticGet(`/posts/search?${params}`);
      const posts = data?.data ?? [];
      const match = posts.find((p: any) => p.id === postId);
      if (match) return match;
    } catch (e: any) {
      console.error("reddit-post: Arctic Shift subreddit search failed:", e.message);
    }
  }

  // Strategy 2: Try Reddit's public JSON API as fallback
  // (may fail from cloud IPs due to Reddit rate limiting)
  try {
    const redditPath = subreddit ? `/r/${subreddit}/comments/${postId}` : `/comments/${postId}`;
    const resp = await fetch(`https://www.reddit.com${redditPath}.json?limit=1`, {
      headers: { "User-Agent": "superfan-vid-studio/1.0", Accept: "application/json" },
    });
    if (resp.ok) {
      const data = await resp.json();
      const postData = data?.[0]?.data?.children?.[0]?.data;
      if (postData) return postData;
    } else if (resp.status === 404) {
      return null;
    }
    // Non-404 failure falls through to error
  } catch (e: any) {
    console.error("reddit-post: Reddit JSON API failed:", e.message);
  }

  // Both strategies failed
  throw new Error("Could not fetch post from any source");
}

async function fetchComments(postId: string): Promise<CommentObj[]> {
  const params = new URLSearchParams({
    link_id: `t3_${postId}`,
    limit: String(MAX_COMMENTS),
    sort: "desc",
    sort_type: "score",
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
    .slice(0, MAX_COMMENTS)
    .map((c: any) => ({
      body: c.body.substring(0, 500),
      score: c.score ?? 0,
      author: c.author ?? "[deleted]",
    }));
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { post_url, profile_id, school_id } = await req.json();
    if (!profile_id) throw Object.assign(new Error("profile_id is required"), { status: 400 });
    if (!post_url) throw Object.assign(new Error("Valid Reddit URL required"), { status: 400 });

    const parsed = parseRedditUrl(post_url.trim());
    if (!parsed) throw Object.assign(new Error("Could not parse post ID from URL"), { status: 400 });
    const { postId, subreddit: parsedSub, permalink: parsedPermalink } = parsed;

    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiKey) throw new Error("OPENAI_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Fetch post via Reddit public JSON API
    console.log(`reddit-post: fetching post ${postId}`);
    let post: any;
    let comments: CommentObj[];
    try {
      post = await fetchPost(postId, parsedSub);
    } catch (e: any) {
      console.error("reddit-post: all fetch strategies failed:", e.message);
      throw Object.assign(new Error("Reddit data source unavailable"), { status: 502 });
    }
    if (!post) throw Object.assign(new Error("Reddit post not found"), { status: 404 });

    // Fetch comments
    try {
      comments = await fetchComments(postId);
    } catch (e: any) {
      console.error("reddit-post: comment fetch failed, continuing with empty comments");
      comments = [];
    }
    console.log(`reddit-post: fetched ${comments.length} comments for post ${postId}`);

    // Build thread for GPT
    const thread = {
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
      top_comments: comments.map((c) => c.body),
    };

    // GPT-4o analysis
    const todayStr = new Date().toISOString().split("T")[0];
    const gptResponse = await fetch("https://api.openai.com/v1/chat/completions", {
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

You receive a single Reddit thread (post + top fan comments) about a sports topic. Your job is to extract a compelling storyline for a fan-focused video character.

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
    "top_fan_quotes": ["string — 3-5 best authentic fan comments from the thread"],
    "key_facts": ["string — 3-6 specific facts: scores, stats, records, names"],
    "scene_plan_hint": "string — suggestion for how a superfan character would react on camera",
    "source_threads": ["string — reddit permalink"],
    "score": 1-10
  }]
}

RULES:
- Return exactly 1 story for this thread.
- Score based on: recency (today=10, 7d ago=4), fan engagement (upvotes+comments), emotional intensity, video-worthiness.
- top_fan_quotes must be REAL quotes from the provided comments, not invented.
- scene_plan_hint should be specific: "character slams desk", "character does victory dance", etc.`,
          },
          {
            role: "user",
            content: `Analyze this Reddit thread and extract the storyline:\n\n${JSON.stringify(thread)}`,
          },
        ],
      }),
    });

    let analyzedStory: any;

    if (!gptResponse.ok) {
      console.error(`reddit-post: GPT-4o failed (${gptResponse.status}), using fallback`);
      // Fallback: store post without rich analysis (includes all fields create-script-plan may reference)
      analyzedStory = {
        title: post.title ?? "Untitled",
        summary: (post.selftext || "").substring(0, 500),
        event_type: "other",
        narrative_angle: "",
        emotional_tone: "hype",
        fan_sentiment: { positive: 0.5, negative: 0.2, neutral: 0.3 },
        top_fan_quotes: [],
        key_facts: [],
        scene_plan_hint: "character reacts to the news on camera",
        source_threads: [thread.permalink],
        score: 5,
      };
    } else {
      const gptResult = await gptResponse.json();
      const gptContent = gptResult.choices?.[0]?.message?.content ?? "{}";
      try {
        const parsed = JSON.parse(gptContent);
        const stories = parsed.stories ?? [];
        analyzedStory = stories[0] ?? null;
      } catch {
        console.error("reddit-post: GPT JSON parse failed, using fallback");
        analyzedStory = null;
      }

      if (!analyzedStory) {
        analyzedStory = {
          title: post.title ?? "Untitled",
          summary: (post.selftext || "").substring(0, 500),
          event_type: "other",
          narrative_angle: "",
          emotional_tone: "hype",
          fan_sentiment: { positive: 0.5, negative: 0.2, neutral: 0.3 },
          top_fan_quotes: [],
          key_facts: [],
          scene_plan_hint: "character reacts to the news on camera",
          source_threads: [thread.permalink],
          score: 5,
        };
      }
    }

    // Attach raw_comments (sorted by score, top N)
    analyzedStory.raw_comments = comments
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_RAW_COMMENTS);

    // Deduplicate: check for existing story with same URL + profile
    const redditUrl = `https://www.reddit.com${thread.permalink}`;
    const { data: existing } = await supabase
      .from("stories")
      .select("id")
      .eq("profile_id", profile_id)
      .eq("url", redditUrl)
      .limit(1);

    let savedStory: any;

    if (existing && existing.length > 0) {
      // Update existing
      const { data: updated, error: updateErr } = await supabase
        .from("stories")
        .update({
          title: analyzedStory.title ?? post.title ?? "Untitled",
          category: analyzedStory.event_type ?? null,
          score: analyzedStory.score ?? 0,
          raw: analyzedStory,
        })
        .eq("id", existing[0].id)
        .select()
        .single();
      if (updateErr) throw updateErr;
      savedStory = updated;
    } else {
      // Insert new
      const { data: inserted, error: insertErr } = await supabase
        .from("stories")
        .insert({
          school_id: school_id ?? null,
          profile_id,
          title: analyzedStory.title ?? post.title ?? "Untitled",
          url: redditUrl,
          source: "reddit",
          category: analyzedStory.event_type ?? null,
          score: analyzedStory.score ?? 0,
          raw: analyzedStory,
        })
        .select()
        .single();
      if (insertErr) throw insertErr;
      savedStory = inserted;
    }

    console.log(`reddit-post: stored story ${savedStory.id}`);

    return new Response(JSON.stringify({ story: savedStory }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const err = error as any;
    const status = err.status ?? 500;
    const msg = err.message ?? "Unknown error";
    console.error("reddit-post error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
