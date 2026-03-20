import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BATCH_SIZE = 50;
const EMBED_MODEL = "text-embedding-3-small";

/**
 * Build embed_text using contextual embedding approach:
 * post title + parent body + own body.
 * This captures full semantic context per Anthropic's contextual retrieval findings.
 */
function buildEmbedText(row: any): string {
  const parts: string[] = [];
  if (row.title) parts.push(row.title);
  if (row.parent_body) parts.push(row.parent_body);
  parts.push(row.body);
  return parts.join("\n\n");
}

/**
 * Simple keyword-based sentiment classification (v1).
 * Good enough for MVP — can upgrade to LLM classification later.
 */
function classifySentiment(text: string): string {
  const lower = text.toLowerCase();

  const hypeWords = [
    "let's go", "lfg", "hype", "amazing", "incredible", "dominant",
    "unstoppable", "goat", "beast", "elite", "fire", "clutch",
    "dynasty", "championship", "undefeated", "wow",
  ];
  const trashTalkWords = [
    "overrated", "trash", "garbage", "choke", "fraud", "pretender",
    "poverty", "joke", "pathetic", "embarrassing", "washed", "poverty program",
    "sucks", "worst", "mid", "mediocre",
  ];
  const negativeWords = [
    "disappointed", "frustrating", "terrible", "awful", "disaster",
    "nightmare", "painful", "heartbreaking", "devastating", "collapse",
    "blown", "choked", "fired", "rebuild", "lost",
  ];
  const positiveWords = [
    "great", "good", "nice", "solid", "impressive", "proud",
    "respect", "well played", "deserved", "earned", "happy",
    "excited", "love", "win",
  ];

  let scores = { hype: 0, trash_talk: 0, negative: 0, positive: 0, neutral: 0 };

  for (const w of hypeWords) if (lower.includes(w)) scores.hype++;
  for (const w of trashTalkWords) if (lower.includes(w)) scores.trash_talk++;
  for (const w of negativeWords) if (lower.includes(w)) scores.negative++;
  for (const w of positiveWords) if (lower.includes(w)) scores.positive++;

  const max = Math.max(...Object.values(scores));
  if (max === 0) return "neutral";

  const entries = Object.entries(scores);
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0][0];
}

/**
 * Extract school/team mentions from text.
 * Matches against known school names and common nicknames.
 */
async function extractMentions(
  text: string,
  supabase: any
): Promise<string[]> {
  // Cache schools list (fetched once per invocation)
  if (!extractMentions._cache) {
    const { data } = await supabase
      .from("schools")
      .select("id, name, mascot, subreddits");
    extractMentions._cache = data ?? [];
  }

  const lower = text.toLowerCase();
  const mentions: string[] = [];

  for (const school of extractMentions._cache) {
    const name = school.name?.toLowerCase();
    const mascot = school.mascot?.toLowerCase();

    if (name && lower.includes(name)) {
      mentions.push(school.name);
      continue;
    }
    if (mascot && lower.includes(mascot)) {
      mentions.push(school.name);
      continue;
    }

    // Check subreddit names as aliases
    const subs: string[] = school.subreddits ?? [];
    for (const sub of subs) {
      if (lower.includes(sub.toLowerCase())) {
        mentions.push(school.name);
        break;
      }
    }
  }

  return [...new Set(mentions)]; // deduplicate
}
// Static cache for school data — cached per isolate lifetime.
// New schools added to DB won't appear until isolate is cold-started.
// Acceptable for MVP; revisit if school additions become frequent.
extractMentions._cache = null as any[] | null;

/**
 * Batch embed texts via OpenAI API.
 */
async function batchEmbed(
  texts: string[],
  apiKey: string
): Promise<number[][]> {
  const resp = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: EMBED_MODEL,
      input: texts,
    }),
  });

  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`OpenAI embeddings ${resp.status}: ${err}`);
  }

  const data = await resp.json();
  // Sort by index to ensure order matches input
  const sorted = data.data.sort((a: any, b: any) => a.index - b.index);
  return sorted.map((d: any) => d.embedding);
}

serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  try {
    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiKey) throw new Error("OPENAI_API_KEY not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Fetch unprocessed rows (no embedding yet)
    const { data: rows, error: fetchErr } = await supabase
      .from("sports_intel")
      .select("*")
      .is("embedding", null)
      .order("scraped_at", { ascending: true })
      .limit(BATCH_SIZE);

    if (fetchErr) throw new Error(`DB fetch error: ${fetchErr.message}`);

    if (!rows || rows.length === 0) {
      return new Response(
        JSON.stringify({ message: "No unprocessed rows", processed: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`Processing ${rows.length} unembedded rows...`);

    // Build embed texts
    const embedTexts = rows.map(buildEmbedText);

    // Batch embed
    const embeddings = await batchEmbed(embedTexts, openaiKey);

    // Enrich and update each row
    let processed = 0;
    let errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const embedText = embedTexts[i];
      const embedding = embeddings[i];

      try {
        const sentiment = classifySentiment(embedText);
        const mentions = await extractMentions(embedText, supabase);

        const { error: updateErr } = await supabase
          .from("sports_intel")
          .update({
            embed_text: embedText,
            embedding: embedding,       // pass number[] directly — PostgREST casts to vector
            sentiment,
            mentions: mentions,         // pass string[] directly — PostgREST casts to jsonb
          })
          .eq("id", row.id);

        if (updateErr) {
          errors.push(`Update ${row.id}: ${updateErr.message}`);
        } else {
          processed++;
        }
      } catch (err) {
        errors.push(`Row ${row.id}: ${err}`);
      }
    }

    // If there are more unprocessed rows, trigger another invocation
    const { count } = await supabase
      .from("sports_intel")
      .select("id", { count: "exact", head: true })
      .is("embedding", null);

    const remaining = count ?? 0;

    return new Response(
      JSON.stringify({
        message: `Processed ${processed}/${rows.length} rows`,
        processed,
        remaining,
        errors: errors.length > 0 ? errors : undefined,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error("process-intel error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
