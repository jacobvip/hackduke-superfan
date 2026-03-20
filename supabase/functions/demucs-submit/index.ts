import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const body = await req.json();
  const { audio_url, stems } = body;
  const falKey = Deno.env.get("FAL_API-KEY") ?? Deno.env.get("FAL_API_KEY");

  const res = await fetch("https://queue.fal.run/fal-ai/demucs", {
    method: "POST",
    headers: { Authorization: `Key ${falKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      audio_url,
      model: "htdemucs",
      stems: stems ?? ["vocals", "drums", "bass", "other"],
      output_format: "mp3",
    }),
  });
  const data = await res.json();
  return new Response(JSON.stringify({
    request_id: data.request_id,
    status_url: data.status_url,
  }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
});
