import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const AI_GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { profile_id, prompt, aspect_ratio } = await req.json();
    if (!profile_id || !prompt) throw new Error("profile_id and prompt are required");

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Fetch the profile with existing images
    const { data: profile, error: profileErr } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", profile_id)
      .single();
    if (profileErr) throw profileErr;

    const existingImages: string[] = (profile.initial_images as string[]) ?? [];
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;

    // Build image URLs for existing base images (up to 4 to stay within limits)
    const imageUrls = existingImages.slice(0, 4).map(
      (path: string) => `${supabaseUrl}/storage/v1/object/public/characters/${path}`
    );

    // Build the context-wrapped prompt
    const ratio = aspect_ratio === "9:16" ? "9:16 (portrait / vertical)" : "16:9 (landscape / horizontal)";

    const contextPrompt = `You are generating a new base image for an established character. The character's visual identity MUST remain exactly the same — same face, same body type, same age, same skin tone, same facial features. Only the setting, props, clothing details, and pose should change based on the user's description.

Character name: ${profile.name}
Character slug: ${profile.slug ?? "unknown"}

USER REQUEST: ${prompt}

CRITICAL RULES:
- The character's face, body type, and core visual identity must be IDENTICAL to the reference images provided.
- Generate a photorealistic image, NOT a cartoon or illustration.
- Output aspect ratio: ${ratio}
- The image should look like a professional photograph, cinematic quality.
- Match the lighting and quality of the reference images.
- No text, watermarks, or overlays in the image.
- on a clean background appropriate for the described setting.`;

    // Build message content with reference images
    const content: any[] = [{ type: "text", text: contextPrompt }];
    for (const url of imageUrls) {
      content.push({
        type: "image_url",
        image_url: { url },
      });
    }

    console.log(`Generating base image for ${profile.name}, aspect: ${ratio}, refs: ${imageUrls.length}`);

    const aiRes = await fetch(AI_GATEWAY, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-image",
        messages: [{ role: "user", content }],
        modalities: ["image", "text"],
      }),
    });

    if (!aiRes.ok) {
      if (aiRes.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded. Please try again in a moment." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (aiRes.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted. Please add funds in your Lovable workspace settings." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const errText = await aiRes.text();
      throw new Error(`AI gateway error (${aiRes.status}): ${errText}`);
    }

    const aiData = await aiRes.json();
    const imageData = aiData.choices?.[0]?.message?.images?.[0]?.image_url?.url;

    if (!imageData) {
      throw new Error("AI did not return an image. Try a different prompt.");
    }

    // Convert base64 to blob and upload to storage
    const base64 = imageData.replace(/^data:image\/\w+;base64,/, "");
    const binaryString = atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    const storagePath = `${profile_id}/base-images/${Date.now()}-gen-${Math.random().toString(36).slice(2, 6)}.png`;

    const { error: uploadErr } = await supabase.storage
      .from("characters")
      .upload(storagePath, bytes, { contentType: "image/png", upsert: true });
    if (uploadErr) throw uploadErr;

    // Update profile's initial_images
    const updatedImages = [...existingImages, storagePath];
    const { error: updateErr } = await supabase
      .from("profiles")
      .update({ initial_images: updatedImages })
      .eq("id", profile_id);
    if (updateErr) throw updateErr;

    console.log(`Generated and stored image: ${storagePath}`);

    return new Response(JSON.stringify({ storagePath }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("generate-base-image error:", error);
    const msg = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
