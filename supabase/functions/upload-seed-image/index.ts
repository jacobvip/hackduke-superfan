import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { decode } from "https://deno.land/std@0.168.0/encoding/base64.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const body = await req.json();

  // Support base64 mode (single): { base64, storagePath, contentType }
  // Support batch URL mode: { items: [{imageUrl, storagePath}, ...] }
  // Support single URL mode: { imageUrl, storagePath }

  if (body.base64 && body.storagePath) {
    try {
      const bytes = decode(body.base64);
      const contentType = body.contentType || "image/jpeg";

      // Remove existing file first
      await supabase.storage.from("characters").remove([body.storagePath]);

      const { error } = await supabase.storage
        .from("characters")
        .upload(body.storagePath, bytes, { contentType, upsert: true });

      if (error) {
        return new Response(JSON.stringify({ success: false, error: error.message }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true, path: body.storagePath }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } catch (e) {
      return new Response(JSON.stringify({ success: false, error: String(e) }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }

  // Legacy batch/single URL mode
  const items: { imageUrl: string; storagePath: string }[] = body.items
    ? body.items
    : [{ imageUrl: body.imageUrl, storagePath: body.storagePath }];

  const results: { path: string; success: boolean; error?: string }[] = [];

  for (const { imageUrl, storagePath } of items) {
    try {
      const response = await fetch(imageUrl);
      if (!response.ok) {
        results.push({ path: storagePath, success: false, error: `Fetch failed: ${response.statusText}` });
        continue;
      }

      const ct = response.headers.get("content-type") || "";
      if (!ct.startsWith("image")) {
        results.push({ path: storagePath, success: false, error: `Not an image: ${ct}` });
        continue;
      }

      const blob = await response.blob();
      await supabase.storage.from("characters").remove([storagePath]);
      const { error } = await supabase.storage
        .from("characters")
        .upload(storagePath, blob, { contentType: blob.type, upsert: true });

      if (error) {
        results.push({ path: storagePath, success: false, error: error.message });
      } else {
        results.push({ path: storagePath, success: true });
      }
    } catch (e) {
      results.push({ path: storagePath, success: false, error: String(e) });
    }
  }

  return new Response(JSON.stringify({ results }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
