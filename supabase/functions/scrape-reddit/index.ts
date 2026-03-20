import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const REDDIT_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const MAX_POSTS = 25;
const MIN_SCORE_FOR_COMMENTS = 10;
const MIN_COMMENTS_FOR_FETCH = 5;
const MAX_COMMENTS_PER_POST = 10;
const MIN_BODY_LENGTH = 20;
const MAX_POST_AGE_DAYS = 7;
const MAX_PARENT_BODY_LENGTH = 300;

interface RedditPost {
  id: string;
  title: string;
  selftext: string;
  author: string;
  subreddit: string;
  score: number;
  num_comments: number;
  link_flair_text: string | null;
  permalink: string;
  created_utc: number;
  name: string; // "t3_xxxxx"
}

interface RedditComment {
  id: string;
  body: string;
  author: string;
  subreddit: string;
  score: number;
  permalink: string;
  created_utc: number;
  name: string; // "t1_xxxxx"
  parent_id: string;
  depth: number;
  link_id: string; // "t3_xxxxx" — the root post
  replies?: { data?: { children?: any[] } };
}

/**
 * Fetch JSON from Reddit's public API.
 * Reddit blocks non-browser user agents, so we mimic a browser.
 */
async function redditGet(path: string): Promise<any> {
  const url = `https://www.reddit.com/${path}.json?raw_json=1`;
  const resp = await fetch(url, {
    headers: {
      "User-Agent": REDDIT_USER_AGENT,
      Accept: "application/json",
    },
  });
  if (!resp.ok) {
    throw new Error(`Reddit API ${resp.status}: ${path}`);
  }
  return resp.json();
}

/**
 * Fetch hot/new/top posts from a subreddit.
 */
async function fetchPosts(
  subreddit: string,
  sort: string,
  limit: number
): Promise<RedditPost[]> {
  const data = await redditGet(`r/${subreddit}/${sort}?limit=${limit}`);
  const children = data?.data?.children ?? [];
  return children
    .filter((c: any) => c.kind === "t3")
    .map((c: any) => c.data as RedditPost);
}

/**
 * Fetch top comments for a post, flattened.
 */
async function fetchComments(
  subreddit: string,
  postId: string,
  limit: number
): Promise<RedditComment[]> {
  const data = await redditGet(
    `r/${subreddit}/comments/${postId}?sort=top&limit=${limit}&depth=3`
  );
  // data is [postListing, commentListing]
  const commentListing = data?.[1]?.data?.children ?? [];
  const comments: RedditComment[] = [];

  function extractComments(children: any[], depth: number) {
    for (const child of children) {
      if (child.kind !== "t1") continue;
      const c = child.data as RedditComment;
      c.depth = depth;
      comments.push(c);
      // Recurse into replies (up to depth 3)
      if (c.replies?.data?.children && depth < 3) {
        extractComments(c.replies.data.children, depth + 1);
      }
    }
  }

  extractComments(commentListing, 1);
  return comments;
}

/**
 * Convert a RedditPost into an intel row for upsert.
 */
function postToRow(post: RedditPost, sourceId: string) {
  return {
    source_id: sourceId,
    reddit_id: post.name, // "t3_xxxxx"
    content_type: "post" as const,
    title: post.title,
    body: post.selftext || post.title, // link posts have no selftext
    author: post.author,
    subreddit: post.subreddit,
    permalink: post.permalink,
    flair: post.link_flair_text,
    score: post.score,
    num_comments: post.num_comments,
    thread_id: post.name,
    parent_reddit_id: null,
    parent_body: null,
    depth: 0,
    posted_at: new Date(post.created_utc * 1000).toISOString(),
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  };
}

/**
 * Convert a RedditComment into an intel row for upsert.
 * parentBodyMap provides denormalized parent text.
 */
function commentToRow(
  comment: RedditComment,
  sourceId: string,
  postTitle: string,
  parentBodyMap: Map<string, string>
) {
  const parentBody = parentBodyMap.get(comment.parent_id) ?? null;
  const truncatedParent = parentBody
    ? parentBody.substring(0, MAX_PARENT_BODY_LENGTH)
    : null;

  return {
    source_id: sourceId,
    reddit_id: comment.name, // "t1_xxxxx"
    content_type: "comment" as const,
    title: postTitle, // carry post title for embedding context
    body: comment.body,
    author: comment.author,
    subreddit: comment.subreddit,
    permalink: comment.permalink,
    flair: null,
    score: comment.score,
    num_comments: null,
    thread_id: comment.link_id, // root post "t3_xxxxx"
    parent_reddit_id: comment.parent_id,
    parent_body: truncatedParent,
    depth: comment.depth,
    posted_at: new Date(comment.created_utc * 1000).toISOString(),
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const { subreddit: targetSub, source_id: targetSourceId, mode, rows: ingestRows, training_mode: trainingMode } = body;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // === Ingest mode: accept pre-scraped rows from local scripts ===
    // Used when Reddit blocks cloud function IPs (403).
    // Local Python script scrapes Reddit, then POSTs rows here for storage.
    if (mode === "ingest" && Array.isArray(ingestRows)) {
      let inserted = 0;
      const errors: string[] = [];

      // Resolve source_ids by subreddit name
      const subreddits = [...new Set(ingestRows.map((r: any) => r.subreddit))];
      const { data: sourceData } = await supabase
        .from("scrape_sources")
        .select("id, subreddit")
        .in("subreddit", subreddits);
      const sourceMap = new Map((sourceData ?? []).map((s: any) => [s.subreddit, s.id]));

      const trainingExpiry = "2099-01-01T00:00:00Z";
      const defaultExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      const enrichedRows = ingestRows.map((row: any) => ({
        ...row,
        source_id: row.source_id || sourceMap.get(row.subreddit) || null,
        expires_at: trainingMode ? trainingExpiry : (row.expires_at || defaultExpiry),
        scraped_at: row.scraped_at || new Date().toISOString(),
      }));

      for (let i = 0; i < enrichedRows.length; i += 50) {
        const batch = enrichedRows.slice(i, i + 50);
        const { error: upsertErr } = await supabase
          .from("sports_intel")
          .upsert(batch, { onConflict: "reddit_id", ignoreDuplicates: false });
        if (upsertErr) {
          errors.push(`Batch ${i}: ${upsertErr.message}`);
        } else {
          inserted += batch.length;
        }
      }

      // Trigger process-intel to embed new rows
      try {
        await supabase.functions.invoke("process-intel");
      } catch (_) { /* best effort */ }

      return new Response(
        JSON.stringify({ message: `Ingested ${inserted}/${ingestRows.length} rows`, inserted, errors: errors.length > 0 ? errors : undefined }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // === Read training data mode: paginated read with parent self-join ===
    // Used by distillation pipeline to extract training pairs.
    if (mode === "read_training_data") {
      const contentType = body.content_type || "comment";
      const minScore = body.min_score ?? 5;
      const filterSub = body.subreddit || null;
      const filterThread = body.thread_id || null;
      const limit = Math.min(body.limit ?? 1000, 5000);
      const offset = body.offset ?? 0;

      const wantCount = body.include_count ?? false;
      let query = supabase
        .from("sports_intel")
        .select(
          "reddit_id, content_type, title, body, author, subreddit, flair, score, num_comments, thread_id, parent_reddit_id, parent_body, depth, mentions, sentiment, posted_at",
          wantCount ? { count: "exact" } : undefined
        )
        .eq("content_type", contentType)
        .gte("score", minScore)
        .order("score", { ascending: false })
        .range(offset, offset + limit - 1);

      if (filterSub) query = query.eq("subreddit", filterSub);
      if (filterThread) query = query.eq("thread_id", filterThread);

      const { data: rows, error: readErr, count } = await query;

      if (readErr) {
        return new Response(
          JSON.stringify({ error: readErr.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Self-join: fetch parent rows for comments with t1_ parents
      const parentIds = (rows ?? [])
        .filter((r: any) => r.parent_reddit_id?.startsWith("t1_"))
        .map((r: any) => r.parent_reddit_id);

      const parentMap: Record<string, any> = {};
      if (parentIds.length > 0) {
        const uniqueParentIds = [...new Set(parentIds)] as string[];
        for (let i = 0; i < uniqueParentIds.length; i += 200) {
          const chunk = uniqueParentIds.slice(i, i + 200);
          const { data: parents } = await supabase
            .from("sports_intel")
            .select("reddit_id, body, title")
            .in("reddit_id", chunk);
          for (const p of parents ?? []) {
            parentMap[p.reddit_id] = p;
          }
        }
      }

      // Fetch post titles/bodies for thread context
      const threadIds = [...new Set((rows ?? []).map((r: any) => r.thread_id))] as string[];
      const postMap: Record<string, any> = {};
      for (let i = 0; i < threadIds.length; i += 200) {
        const chunk = threadIds.slice(i, i + 200);
        const { data: posts } = await supabase
          .from("sports_intel")
          .select("reddit_id, title, body")
          .in("reddit_id", chunk);
        for (const p of posts ?? []) {
          postMap[p.reddit_id] = p;
        }
      }

      return new Response(
        JSON.stringify({ rows: rows ?? [], parents: parentMap, posts: postMap, total: count ?? (rows ?? []).length, offset, limit }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // === Standard scrape mode: fetch from Reddit directly ===
    // Note: This may fail with 403 from cloud function IPs.
    // Use ingest mode with local scripts as fallback.

    // Determine which sources to scrape
    let sources: any[];
    if (targetSub || targetSourceId) {
      // Scrape a specific source
      let query = supabase.from("scrape_sources").select("*").eq("enabled", true);
      if (targetSourceId) query = query.eq("id", targetSourceId);
      else query = query.eq("subreddit", targetSub);
      const { data, error } = await query;
      if (error) throw new Error(`DB error: ${error.message}`);
      sources = data ?? [];
    } else {
      // Scrape all sources that are due (last_scraped_at + interval < now)
      const { data, error } = await supabase
        .from("scrape_sources")
        .select("*")
        .eq("enabled", true);
      if (error) throw new Error(`DB error: ${error.message}`);

      const now = Date.now();
      sources = (data ?? []).filter((s: any) => {
        if (!s.last_scraped_at) return true; // never scraped
        const elapsed = now - new Date(s.last_scraped_at).getTime();
        return elapsed >= s.scrape_interval_minutes * 60 * 1000;
      });
    }

    if (sources.length === 0) {
      return new Response(
        JSON.stringify({ message: "No sources due for scraping", scraped: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const cutoffDate = Date.now() - MAX_POST_AGE_DAYS * 24 * 60 * 60 * 1000;
    let totalInserted = 0;
    const results: { subreddit: string; posts: number; comments: number; errors: string[] }[] = [];

    for (const source of sources) {
      const errors: string[] = [];
      let postCount = 0;
      let commentCount = 0;

      try {
        console.log(`Scraping r/${source.subreddit} (${source.sort})...`);
        const posts = await fetchPosts(source.subreddit, source.sort, MAX_POSTS);

        // Filter out old posts
        const recentPosts = posts.filter(
          (p) => p.created_utc * 1000 > cutoffDate
        );

        const rows: any[] = [];

        for (const post of recentPosts) {
          // Skip very short posts
          if ((post.selftext || post.title).length < MIN_BODY_LENGTH) continue;

          rows.push(postToRow(post, source.id));
          postCount++;

          // Fetch comments for high-engagement posts
          if (
            post.score >= MIN_SCORE_FOR_COMMENTS ||
            post.num_comments >= MIN_COMMENTS_FOR_FETCH
          ) {
            try {
              const comments = await fetchComments(
                source.subreddit,
                post.id,
                MAX_COMMENTS_PER_POST
              );

              // Build parent body map for denormalization
              const parentBodyMap = new Map<string, string>();
              // Post body is parent for top-level comments
              parentBodyMap.set(post.name, post.selftext || post.title);
              for (const c of comments) {
                parentBodyMap.set(c.name, c.body);
              }

              for (const comment of comments) {
                if (!comment.body || comment.body.length < MIN_BODY_LENGTH)
                  continue;
                if (comment.author === "AutoModerator" || comment.author === "[deleted]")
                  continue;
                rows.push(
                  commentToRow(comment, source.id, post.title, parentBodyMap)
                );
                commentCount++;
              }
            } catch (err) {
              errors.push(`Comments for ${post.id}: ${err}`);
            }
          }
        }

        // Upsert in batches of 50
        for (let i = 0; i < rows.length; i += 50) {
          const batch = rows.slice(i, i + 50);
          const { error: upsertErr } = await supabase
            .from("sports_intel")
            .upsert(batch, { onConflict: "reddit_id", ignoreDuplicates: false });
          if (upsertErr) {
            errors.push(`Upsert batch ${i}: ${upsertErr.message}`);
          } else {
            totalInserted += batch.length;
          }
        }

        // Only update last_scraped_at if at least some data was upserted
        if (postCount > 0 || commentCount > 0) {
          await supabase
            .from("scrape_sources")
            .update({ last_scraped_at: new Date().toISOString() })
            .eq("id", source.id);
        }
      } catch (err) {
        errors.push(`Source ${source.subreddit}: ${err}`);
      }

      results.push({
        subreddit: source.subreddit,
        posts: postCount,
        comments: commentCount,
        errors,
      });
    }

    // Trigger process-intel to embed new rows
    try {
      await supabase.functions.invoke("process-intel");
    } catch (err) {
      console.error("Failed to trigger process-intel:", err);
    }

    return new Response(
      JSON.stringify({
        message: `Scraped ${sources.length} sources`,
        total_inserted: totalInserted,
        results,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("scrape-reddit error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
