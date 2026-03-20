import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Loader2, Check, RefreshCw } from "lucide-react";
import { toast } from "sonner";

export interface BaseImagesData {
  profileId: string | null;
  images: string[];
  previewImagePath: string | null;
}

interface StepBaseImagesProps {
  data: BaseImagesData;
  onUpdate: (partial: Partial<BaseImagesData>) => void;
  characterName: string;
  onCameraLook: string;
}

function getPublicUrl(storagePath: string): string {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  return `${supabaseUrl}/storage/v1/object/public/characters/${storagePath}`;
}

export default function StepBaseImages({
  data,
  onUpdate,
  characterName,
  onCameraLook,
}: StepBaseImagesProps) {
  const [generating, setGenerating] = useState(false);
  const [initialGenDone, setInitialGenDone] = useState(false);
  const [generatingCount, setGeneratingCount] = useState(0);

  // Auto-generate 3 images when the step first loads and we have a profile ID
  useEffect(() => {
    if (data.profileId && !initialGenDone && data.images.length === 0) {
      generateBatch(3);
      setInitialGenDone(true);
    }
  }, [data.profileId]);

  const buildPrompt = () => {
    const lookDesc = onCameraLook.trim()
      ? onCameraLook
      : "a distinctive sports fan character";
    return `Full-body portrait of ${characterName}. ${lookDesc}. Standing in a neutral pose against a clean, minimal white/light gray background. Photorealistic, full body visible head to toe, no text or watermarks, no distracting background elements.`;
  };

  const generateOne = async (): Promise<string | null> => {
    if (!data.profileId) return null;
    try {
      const { data: result, error } = await supabase.functions.invoke(
        "generate-base-image",
        {
          body: {
            profile_id: data.profileId,
            prompt: buildPrompt(),
            aspect_ratio: "9:16",
          },
        }
      );
      if (error) throw error;
      if (result?.error) throw new Error(result.error);
      return result.storagePath;
    } catch (e: any) {
      console.error("Image generation error:", e);
      return null;
    }
  };

  const generateBatch = async (count: number) => {
    setGenerating(true);
    setGeneratingCount(count);
    const newImages: string[] = [];
    // Generate sequentially to avoid rate limits
    for (let i = 0; i < count; i++) {
      setGeneratingCount(count - i);
      const path = await generateOne();
      if (path) {
        newImages.push(path);
        // Update images as each one completes so user sees progress
        const updatedImages = [...data.images, ...newImages];
        onUpdate({
          images: updatedImages,
          previewImagePath: data.previewImagePath || updatedImages[0],
        });
      }
    }
    if (newImages.length === 0) {
      toast.error("Failed to generate images. You can try again or skip this step.");
    }
    setGenerating(false);
    setGeneratingCount(0);
  };

  const selectPreview = (path: string) => {
    onUpdate({ previewImagePath: path });
  };

  if (!data.profileId) {
    return (
      <div className="py-8 text-center">
        <p className="text-muted-foreground">
          Saving character profile before generating images...
        </p>
        <Loader2 className="h-6 w-6 animate-spin mx-auto mt-3" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label>Base Images</Label>
        <Button
          variant="outline"
          size="sm"
          onClick={() => generateBatch(1)}
          disabled={generating}
        >
          {generating ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin mr-1" />
              Generating ({generatingCount} left)...
            </>
          ) : (
            <>
              <RefreshCw className="h-3 w-3 mr-1" />
              Generate More
            </>
          )}
        </Button>
      </div>

      {data.images.length === 0 && generating && (
        <div className="flex flex-col items-center justify-center py-12 gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">
            Generating {generatingCount} character portrait{generatingCount > 1 ? "s" : ""}...
          </p>
          <p className="text-xs text-muted-foreground">
            This may take a moment per image
          </p>
        </div>
      )}

      {data.images.length > 0 && (
        <>
          <p className="text-xs text-muted-foreground">
            Click an image to set it as the preview. {generating && `Generating ${generatingCount} more...`}
          </p>
          <div className="grid grid-cols-3 gap-3">
            {data.images.map((path) => (
              <div
                key={path}
                className={`relative rounded-lg overflow-hidden border-2 cursor-pointer transition-all ${
                  data.previewImagePath === path
                    ? "border-primary ring-2 ring-primary/20"
                    : "border-border hover:border-muted-foreground"
                }`}
                onClick={() => selectPreview(path)}
              >
                <img
                  src={getPublicUrl(path)}
                  alt="Character portrait"
                  className="w-full aspect-[9/16] object-cover"
                />
                {data.previewImagePath === path && (
                  <div className="absolute top-2 right-2 bg-primary text-primary-foreground rounded-full p-1">
                    <Check className="h-3 w-3" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      <p className="text-xs text-muted-foreground">
        These full-body portraits establish your character's visual identity and
        will be used as reference for scene generation.
      </p>
    </div>
  );
}
