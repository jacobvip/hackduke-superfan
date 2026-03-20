import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { school_name } = await req.json();
    if (!school_name) throw new Error("school_name is required");

    const perplexityKey = Deno.env.get("PERPLEXITY_API_KEY");
    if (!perplexityKey) throw new Error("PERPLEXITY_API_KEY not configured");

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
            content: "Return JSON only. No markdown. Schema: {name, mascot, primary_color (hex), secondary_color (hex), rivals (array of strings), conference, location, fun_facts (array)}",
          },
          {
            role: "user",
            content: `Get sports program info for: ${school_name}. Include mascot, school colors, top rivals, conference, and location.`,
          },
        ],
        temperature: 0.1,
      }),
    });

    const result = await response.json();
    const content = result.choices?.[0]?.message?.content ?? "{}";
    
    let info: Record<string, unknown>;
    try {
      info = JSON.parse(content);
    } catch {
      info = { raw: content };
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: existing } = await supabase
      .from("schools")
      .select("id")
      .eq("name", school_name)
      .maybeSingle();

    let school;
    if (existing) {
      const { data, error } = await supabase
        .from("schools")
        .update({
          mascot: (info as any).mascot ?? null,
          primary_color: (info as any).primary_color ?? null,
          secondary_color: (info as any).secondary_color ?? null,
          rivals: (info as any).rivals ?? [],
          info_json: info,
        })
        .eq("id", existing.id)
        .select()
        .single();
      if (error) throw error;
      school = data;
    } else {
      const { data, error } = await supabase
        .from("schools")
        .insert({
          name: school_name,
          mascot: (info as any).mascot ?? null,
          primary_color: (info as any).primary_color ?? null,
          secondary_color: (info as any).secondary_color ?? null,
          rivals: (info as any).rivals ?? [],
          info_json: info,
        })
        .select()
        .single();
      if (error) throw error;
      school = data;
    }

    return new Response(JSON.stringify(school), {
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
