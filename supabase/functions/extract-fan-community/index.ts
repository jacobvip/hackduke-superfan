import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const ARCTIC_SHIFT_BASE = "https://arctic-shift.photon-reddit.com/api";

async function fetchWithTimeout(
  url: string,
  timeoutMs = 5000
): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const { school_id } = await req.json();
    if (!school_id) throw new Error("school_id is required");

    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiKey) throw new Error("OPENAI_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Fetch school data
    const { data: school, error: schoolErr } = await supabase
      .from("schools")
      .select("name, mascot, subreddits, keywords")
      .eq("id", school_id)
      .single();
    if (schoolErr) throw schoolErr;

    const subreddits: string[] = Array.isArray(school.subreddits)
      ? school.subreddits
      : [];
    if (subreddits.length === 0) {
      return new Response(
        JSON.stringify({
          personality_traits: [],
          catchphrases: [],
          content_pillars: [],
          source_subreddits: [],
          posts_analyzed: 0,
          error: "no_data",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const schoolName = school.name ?? "";
    const mascot = school.mascot ?? "";

    console.log(
      `extract-fan-community: school="${schoolName}", subs=[${subreddits.join(",")}]`
    );

    const afterEpoch = Math.floor(
      (Date.now() - 14 * 24 * 60 * 60 * 1000) / 1000
    );

    // Fetch posts from each subreddit (max 3 subs, 20 posts each)
    const subsToFetch = subreddits.slice(0, 3);
    const postResults = await Promise.allSettled(
      subsToFetch.map(async (sub) => {
        const params = new URLSearchParams({
          subreddit: sub,
          limit: "20",
          after: String(afterEpoch),
          sort: "desc",
          sort_type: "score",
        });
        const resp = await fetchWithTimeout(
          `${ARCTIC_SHIFT_BASE}/posts/search?${params}`
        );
        if (!resp.ok) return [];
        const data = await resp.json();
        return data?.data ?? [];
      })
    );

    // Deduplicate and sort by engagement
    const allPosts = new Map<string, any>();
    for (const result of postResults) {
      if (result.status === "fulfilled") {
        for (const p of result.value) allPosts.set(p.id, p);
      }
    }

    const sorted = [...allPosts.values()]
      .sort(
        (a, b) =>
          (b.score ?? 0) +
          (b.num_comments ?? 0) -
          ((a.score ?? 0) + (a.num_comments ?? 0))
      )
      .slice(0, 20);

    if (sorted.length === 0) {
      return new Response(
        JSON.stringify({
          personality_traits: [],
          catchphrases: [],
          content_pillars: [],
          source_subreddits: subsToFetch,
          posts_analyzed: 0,
          error: "no_data",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Fetch top comments for top 10 posts
    const topForComments = sorted.slice(0, 10);
    const commentResults = await Promise.allSettled(
      topForComments.map(async (post) => {
        const cParams = new URLSearchParams({
          link_id: `t3_${post.id}`,
          limit: "10",
          sort: "desc",
          sort_type: "score",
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
          .slice(0, 10)
          .map((c: any) => c.body.substring(0, 300));
      })
    );

    // Build text corpus for GPT
    const lines: string[] = [];
    for (let i = 0; i < sorted.length; i++) {
      const post = sorted[i];
      lines.push(
        `POST ${i + 1}: [${post.score ?? 0} pts, ${post.num_comments ?? 0} comments] ${post.title}`
      );
      if (post.selftext) {
        lines.push(post.selftext.substring(0, 300));
      }
      if (i < topForComments.length) {
        const comments = commentResults[i];
        if (comments.status === "fulfilled" && comments.value.length > 0) {
          lines.push("TOP COMMENTS:");
          for (const c of comments.value) {
            lines.push(`  > ${c}`);
          }
        }
      }
      lines.push("");
    }

    const corpus = lines.join("\n");

    // Call GPT-4o to extract suggestions
    const gptRes = await fetch("https://api.openai.com/v1/chat/completions", {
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
            content: `You are analyzing Reddit posts and comments from the ${schoolName} ${mascot} fan community to help create an AI sports fan character. Extract suggestions that capture the authentic voice and passion of this fanbase.`,
          },
          {
            role: "user",
            content: `Here are recent posts and comments from ${schoolName} fan subreddits:\n\n${corpus}\n\nBased on this data, extract:\n\n1. **personality_traits**: 8-12 distinct personality traits that would fit a superfan character for this school. These should capture the unique flavor of this fanbase (e.g., "eternal optimist despite 30 years of heartbreak", "stat obsessed", "trash talk specialist who always brings receipts"). Be specific to this school's culture, not generic.\n\n2. **catchphrases**: 8-12 real phrases, slang, sayings, or expressions that fans of this school actually use. These MUST come from actual comments or be widely known fan expressions — do NOT invent catchphrases. Include game-day chants, trash talk, and memes if present.\n\n3. **content_pillars**: 5-8 topics this fanbase is currently passionate about. Be specific (e.g., "the coaching carousel and coordinator hires" not just "coaching"). Reference actual events or storylines from the posts.\n\nReturn as JSON with keys: personality_traits, catchphrases, content_pillars (all string arrays).`,
          },
        ],
      }),
    });

    if (!gptRes.ok) {
      const errBody = await gptRes.text();
      throw new Error(`OpenAI error ${gptRes.status}: ${errBody}`);
    }

    const gptData = await gptRes.json();
    const parsed = JSON.parse(gptData.choices[0].message.content);

    const result = {
      personality_traits: Array.isArray(parsed.personality_traits)
        ? parsed.personality_traits
        : [],
      catchphrases: Array.isArray(parsed.catchphrases)
        ? parsed.catchphrases
        : [],
      content_pillars: Array.isArray(parsed.content_pillars)
        ? parsed.content_pillars
        : [],
      source_subreddits: subsToFetch,
      posts_analyzed: sorted.length,
    };

    console.log(
      `extract-fan-community: ${result.personality_traits.length} traits, ${result.catchphrases.length} phrases, ${result.content_pillars.length} pillars`
    );

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("extract-fan-community error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
