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
    const { profile_id, school_name, sport } = await req.json();
    if (!school_name && !profile_id) throw new Error("school_name or profile_id required");

    const perplexityKey = Deno.env.get("PERPLEXITY_API_KEY");
    if (!perplexityKey) throw new Error("PERPLEXITY_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    let workflowMd = "";
    let resolvedSchoolName = school_name;

    if (profile_id) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("workflow_md, school_id, schools(name)")
        .eq("id", profile_id)
        .single();
      if (profile) {
        workflowMd = profile.workflow_md ?? "";
        if (!resolvedSchoolName && (profile as any).schools?.name) {
          resolvedSchoolName = (profile as any).schools.name;
        }
      }
    }

    const sportFilter = sport ? ` Focus on ${sport}.` : "";
    const workflowContext = workflowMd ? `\n\nWorkflow context:\n${workflowMd.substring(0, 1000)}` : "";
    const todayStr = new Date().toISOString().split('T')[0];

    const perplexityStart = Date.now();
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
            content: `You are a sports news curator. Today is ${todayStr}. Return JSON only.

CRITICAL RULES:
- Only include stories published within the LAST 7 DAYS. Absolutely NO stories older than 2 weeks.
- Recency is the DOMINANT scoring factor:
  - Published today or yesterday: score 8-10
  - Published 2-4 days ago: score 6-8
  - Published 5-7 days ago: score 4-6
  - Older than 7 days: DO NOT INCLUDE
- If you cannot find recent stories, return an empty array rather than old stories.
- For each story, provide RICH detail — not just a one-line summary.

Schema: {stories: [{
  title: string,
  url: string,
  source: string,
  category: string,
  published_date: "YYYY-MM-DD",
  score: number (1-10),
  summary: string (2-4 sentences covering the key narrative),
  key_facts: string[] (3-6 specific facts: scores, stats, records, rankings, standings),
  key_people: string[] (player names, coaches, officials mentioned),
  quotes: string[] (notable direct quotes from the article, if any),
  significance: string (why this matters for fans — rivalry context, playoff implications, streaks, etc.)
}]}
Max 10 stories.`,
          },
          {
            role: "user",
            content: `Find the latest sports news from the past 7 days about ${resolvedSchoolName}.${sportFilter}${workflowContext}

Remember: today is ${todayStr}. Do NOT return any story older than 7 days. Include the published_date for each story.`,
          },
        ],
        search_recency_filter: "week",
        temperature: 0.2,
      }),
    });

    const result = await response.json();
    await logApiUsage(supabase, {
      job_id: undefined,
      edge_function: "perplexity-fetch-stories",
      api_provider: "perplexity",
      model: "sonar",
      prompt_tokens: result.usage?.prompt_tokens ?? undefined,
      completion_tokens: result.usage?.completion_tokens ?? undefined,
      duration_ms: Date.now() - perplexityStart,
      estimated_cost_cents: calculateTokenCost(
        "perplexity",
        "sonar",
        result.usage?.prompt_tokens ?? 0,
        result.usage?.completion_tokens ?? 0
      ),
      metadata: { school: resolvedSchoolName },
    });
    console.log("Perplexity raw status:", response.status);
    const content = result.choices?.[0]?.message?.content ?? "{}";
    console.log("Perplexity content (first 500):", content.substring(0, 500));
    
    let parsed: { stories?: any[] };
    try {
      // Extract JSON from between markdown code fences, or parse raw
      let cleaned = content;
      const fenceMatch = content.match(/```(?:json)?\s*\n([\s\S]*?)\n```/i);
      if (fenceMatch) {
        cleaned = fenceMatch[1].trim();
      } else {
        // Try stripping leading/trailing fences loosely
        cleaned = content.replace(/^```(?:json)?\s*\n?/i, "").replace(/\n?```[\s\S]*$/i, "").trim();
      }
      parsed = JSON.parse(cleaned);
    } catch (e) {
      console.error("JSON parse failed:", e, "content:", content.substring(0, 200));
      parsed = { stories: [] };
    }

    // Server-side filtering: reject old stories and hallucinated URLs
    const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const placeholderUrlPattern = /\/(?:id\/)?(?:1234|0000|9999)\d{3,}/;
    const filteredStories = (parsed.stories ?? []).filter((s: any) => {
      // Date filter
      if (s.published_date) {
        const pubDate = new Date(s.published_date);
        if (pubDate < fourteenDaysAgo) {
          console.log("Rejected stale story:", s.title);
          return false;
        }
      }
      // URL hallucination filter
      if (s.url && placeholderUrlPattern.test(s.url)) {
        console.log("Rejected hallucinated URL:", s.url, "for story:", s.title);
        return false;
      }
      return true;
    });

    // Delete stale stories for this profile before inserting new ones
    if (profile_id) {
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      await supabase
        .from("stories")
        .delete()
        .eq("profile_id", profile_id)
        .lt("created_at", oneDayAgo);
    }

    const storyRows = filteredStories.map((s: any) => ({
      school_id: null,
      profile_id: profile_id ?? null,
      title: s.title ?? "Untitled",
      url: s.url ?? null,
      source: s.source ?? null,
      category: s.category ?? null,
      score: s.score ?? 0,
      raw: s,
    }));

    if (storyRows.length > 0) {
      await supabase.from("stories").insert(storyRows);
    }

    // Re-fetch from DB to get IDs
    const { data: savedStories } = await supabase
      .from("stories")
      .select("*")
      .eq("profile_id", profile_id ?? "")
      .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
      .order("score", { ascending: false })
      .limit(10);

    return new Response(JSON.stringify({ stories: savedStories ?? storyRows }), {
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
