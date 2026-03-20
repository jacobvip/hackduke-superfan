import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const { request_id } = await req.json();
  const falKey = Deno.env.get("FAL_API-KEY") ?? Deno.env.get("FAL_API_KEY");

  // Check status
  const statusRes = await fetch(
    `https://queue.fal.run/fal-ai/demucs/requests/${request_id}/status`,
    { headers: { Authorization: `Key ${falKey}` } }
  );
  const statusData = await statusRes.json();

  if (statusData.status === "COMPLETED") {
    const resultRes = await fetch(
      `https://queue.fal.run/fal-ai/demucs/requests/${request_id}`,
      { headers: { Authorization: `Key ${falKey}` } }
    );
    const result = await resultRes.json();
    return new Response(JSON.stringify({ status: "complete", ...result }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ status: statusData.status }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
