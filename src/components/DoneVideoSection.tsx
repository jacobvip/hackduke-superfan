import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Film, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { GenerationJob } from "@/types/database";

interface Props {
  job: GenerationJob;
  scriptScenes: any[];
  refetch: () => void;
}

export default function DoneVideoSection({ job, scriptScenes, refetch }: Props) {
  const [stitching, setStitching] = useState(false);
  const [stitchStatus, setStitchStatus] = useState("");

  const sceneVideoUrls = job.scene_video_urls ?? {};
  const sortedScenes = Object.keys(sceneVideoUrls).map(Number).sort((a, b) => a - b);
  const hasSceneVideos = sortedScenes.length > 1;
  const stitchedUrl = job.stitched_video_url ?? undefined;

  const handleStitch = async () => {
    if (sortedScenes.length < 2) return;
    setStitching(true);
    setStitchStatus("Stitching video on server… this may take up to 60 seconds");

    try {
      const { data, error } = await supabase.functions.invoke("stitch-scenes", {
        body: { job_id: job.id },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast.success("Video stitched and uploaded!");
      refetch();
    } catch (e: any) {
      console.error("Stitch error:", e);
      toast.error(`Stitch failed: ${e.message}`);
    } finally {
      setStitching(false);
      setStitchStatus("");
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {hasSceneVideos ? `Output Video (${sortedScenes.length} scenes)` : "Output Video"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Stitched full video */}
        {stitchedUrl && (
          <div className="space-y-2">
            <p className="text-sm font-medium">Full Stitched Video</p>
            <video src={stitchedUrl} controls className="w-full rounded-lg bg-muted" />
            <Button asChild size="sm">
              <a href={stitchedUrl} download>
                <Download className="mr-2 h-4 w-4" />
                Download Full MP4
              </a>
            </Button>
          </div>
        )}

        {/* Stitch button */}
        {hasSceneVideos && !stitchedUrl && (
          <div className="space-y-2">
            {stitching ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                {stitchStatus}
              </div>
            ) : (
              <Button onClick={handleStitch}>
                <Film className="mr-2 h-4 w-4" />
                Stitch All Scenes into One Video
              </Button>
            )}
          </div>
        )}

        {/* Individual scenes */}
        {hasSceneVideos && (
          <div className="space-y-3">
            <p className="text-sm font-medium text-muted-foreground">Individual Scenes</p>
            {sortedScenes.map((sceneNum) => {
              const scene = scriptScenes[sceneNum - 1];
              return (
                <div key={sceneNum} className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">
                    Scene {sceneNum}{scene ? `: ${scene.name}` : ""}
                  </p>
                  <video src={sceneVideoUrls[String(sceneNum)]} controls className="w-full rounded-lg bg-muted" />
                </div>
              );
            })}
          </div>
        )}

        {/* Single video fallback */}
        {!hasSceneVideos && !stitchedUrl && job.output_video_url && (
          <video src={job.output_video_url} controls className="w-full rounded-lg bg-muted" />
        )}

        {!hasSceneVideos && !stitchedUrl && !job.output_video_url && (
          <p className="text-sm text-muted-foreground">No video URL available. Try re-polling.</p>
        )}
      </CardContent>
    </Card>
  );
}
