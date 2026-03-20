import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  Swords,
  Music,
  Video,
  Play,
  Check,
  CheckCircle2,
  RefreshCw,
  Download,
  Loader2,
  Circle,
  XCircle,
  ArrowRight,
  RotateCcw,
  Mic,
} from "lucide-react";
import { useEffect, useCallback, useState } from "react";
import { toast } from "sonner";
import { useJobRealtime } from "@/lib/useJobRealtime";
import DoneVideoSection from "@/components/DoneVideoSection";
import type {
  GenerationJob,
  JobStatus,
  RapBattleBurnSheet,
  RapBattleLyrics,
  RapBattleScene,
} from "@/types/database";

const statusColors: Record<JobStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  queued: "bg-warning/20 text-warning",
  running: "bg-primary/20 text-primary",
  uploading: "bg-accent/20 text-accent",
  scene_review: "bg-amber-500/20 text-amber-600",
  voice_replacing: "bg-violet-500/20 text-violet-600",
  done: "bg-success/20 text-success",
  failed: "bg-destructive/20 text-destructive",
};

type RapStage = "loading" | "ammo_review" | "lyrics_review" | "audio_review" | "scene_review" | "done" | "failed" | "generating";

function detectStage(job: GenerationJob): RapStage {
  if (job.status === "failed") return "failed";
  if (job.status === "done") return "done";

  // Done stage: has output video
  if (job.output_video_url || job.stitched_video_url) return "done";

  const hasAmmo = !!job.rap_battle_ammo && Object.keys(job.rap_battle_ammo).length > 0;
  const hasLyrics = !!job.rap_lyrics && Object.keys(job.rap_lyrics).length > 0;
  const hasAudio = !!job.rap_audio_url;
  const sceneVideoUrls = job.scene_video_urls ?? {};
  const hasSceneVideos = Object.keys(sceneVideoUrls).length > 0;

  // Scene review with videos: reviewing individual scenes
  if (hasSceneVideos && job.status === "scene_review") return "scene_review";

  // Audio review: has audio, user needs to approve it
  if (hasAudio && job.status === "scene_review") return "audio_review";

  // Lyrics review: has lyrics but no audio yet
  if (hasLyrics && !hasAudio && job.status === "scene_review") return "lyrics_review";

  // Ammo review: has ammo but no lyrics yet
  if (hasAmmo && !hasLyrics && job.status === "scene_review") return "ammo_review";

  // Generating states
  if (["queued", "running", "uploading"].includes(job.status)) return "generating";

  // Fallback for scene_review without clear data
  if (job.status === "scene_review" && hasAmmo) return "ammo_review";

  return "generating";
}

export default function RapBattleDetail() {
  const { jobId } = useParams<{ jobId: string }>();
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [sceneFeedback, setSceneFeedback] = useState("");

  const {
    data: job,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["rap-battle-job", jobId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("generation_jobs")
        .select("*, profiles!generation_jobs_profile_id_fkey(*), schools!generation_jobs_school_id_fkey(*)")
        .eq("id", jobId!)
        .single();
      if (error) throw error;
      return {
        ...data,
        profile: (data as any).profiles,
        school: (data as any).schools,
        kie_task_ids: (data as any).kie_task_ids ?? {},
      } as unknown as GenerationJob;
    },
    enabled: !!jobId,
  });

  useJobRealtime(jobId, refetch);

  // Auto-refetch while job is running (LTX scenes are synchronous, just need data refresh)
  useEffect(() => {
    if (!job || !["running", "queued", "uploading"].includes(job.status)) return;
    const interval = setInterval(() => refetch(), 8000);
    return () => clearInterval(interval);
  }, [job?.status, refetch]);

  const invokeAction = async (action: string, extraBody: Record<string, unknown> = {}) => {
    if (!jobId) return;
    setActionLoading(action);
    try {
      const { data, error } = await supabase.functions.invoke("enqueue-rap-battle", {
        body: { action, job_id: jobId, ...extraBody },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(
        action === "approve_ammo"
          ? "Generating lyrics..."
          : action === "approve_lyrics"
          ? "Generating audio..."
          : action === "approve_audio"
          ? "Generating video scenes..."
          : action === "approve_scene"
          ? "Scene approved!"
          : action === "redo_scene"
          ? "Redoing scene..."
          : "Action submitted"
      );
      setSceneFeedback("");
      refetch();
    } catch (e: any) {
      toast.error(e.message || `Failed: ${action}`);
    } finally {
      setActionLoading(null);
    }
  };

  if (isLoading) return <p className="text-muted-foreground py-12 text-center">Loading...</p>;
  if (!job) return <p className="text-destructive py-12 text-center">Job not found</p>;

  const stage = detectStage(job);
  const ammo = job.rap_battle_ammo as RapBattleBurnSheet | null;
  const lyrics = job.rap_lyrics as RapBattleLyrics | null;
  const scriptScenes = (job.script_json as RapBattleScene[]) ?? [];
  const sceneVideoUrls = job.scene_video_urls ?? {};
  const kieTaskIds = job.kie_task_ids ?? {};
  const completedScenes = Object.keys(kieTaskIds).length;

  const stageLabels: Record<RapStage, string> = {
    loading: "Loading...",
    generating: "Generating...",
    ammo_review: "Review Burn Sheet",
    lyrics_review: "Review Lyrics",
    audio_review: "Preview Audio",
    scene_review: "Review Scenes",
    done: "Battle Complete",
    failed: "Failed",
  };

  const stageIndex =
    stage === "ammo_review"
      ? 0
      : stage === "lyrics_review"
      ? 1
      : stage === "audio_review"
      ? 2
      : stage === "scene_review"
      ? 3
      : stage === "done"
      ? 4
      : -1;

  const stageSteps = ["Ammo", "Lyrics", "Audio", "Video", "Done"];

  const getSceneStatus = (sceneNum: number) => {
    const taskId = kieTaskIds[String(sceneNum)];
    if (!taskId) return "pending";
    if (job.status === "failed") return sceneNum === completedScenes ? "failed" : "done";
    if (job.status === "done") return "done";
    if (job.status === "scene_review" && sceneNum === completedScenes) return "review";
    if (sceneNum === completedScenes) return "generating";
    if (sceneVideoUrls[String(sceneNum)]) return "done";
    return "done";
  };

  const sceneStatusIcon = (status: string) => {
    switch (status) {
      case "done":
        return <CheckCircle2 className="h-4 w-4 text-success" />;
      case "review":
        return <Circle className="h-4 w-4 text-amber-500 fill-amber-500" />;
      case "generating":
        return <Loader2 className="h-4 w-4 text-primary animate-spin" />;
      case "failed":
        return <XCircle className="h-4 w-4 text-destructive" />;
      default:
        return <Circle className="h-4 w-4 text-muted-foreground" />;
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
            <Swords className="h-7 w-7 text-primary" />
            <h1 className="text-3xl font-bold tracking-tight">Rap Battle</h1>
          </div>
          <p className="text-muted-foreground mt-1 font-mono text-xs">{job.id}</p>
        </div>
        <Badge className={`${statusColors[job.status]} text-sm px-3 py-1`}>{job.status}</Badge>
      </div>

      {/* Stage progress bar */}
      {stageIndex >= 0 && (
        <div className="space-y-2">
          <div className="flex justify-between text-xs text-muted-foreground">
            {stageSteps.map((s, i) => (
              <span
                key={s}
                className={i <= stageIndex ? "text-primary font-medium" : ""}
              >
                {s}
              </span>
            ))}
          </div>
          <div className="flex gap-1">
            {stageSteps.map((_, i) => (
              <div
                key={i}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  i <= stageIndex ? "bg-primary" : "bg-muted"
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* Generating state */}
      {stage === "generating" && (
        <Card>
          <CardContent className="pt-6 space-y-3">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              <div>
                <p className="font-medium">Generating...</p>
                <p className="text-sm text-muted-foreground">
                  {!ammo
                    ? "Collecting ammo and building the burn sheet..."
                    : !lyrics
                    ? "Writing rap lyrics..."
                    : !job.rap_audio_url
                    ? "Generating audio track..."
                    : "Processing video scenes..."}
                </p>
              </div>
            </div>
            <Progress value={job.progress} />
          </CardContent>
        </Card>
      )}

      {/* Stage 2: Ammo / Burn Sheet Review */}
      {stage === "ammo_review" && ammo && (
        <Card className="border-amber-500/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Swords className="h-5 w-5 text-amber-500" />
              Burn Sheet
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Character A's ammo */}
            <div className="space-y-3">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <Badge variant="default">{ammo.character_a.name}</Badge>
                <span className="text-muted-foreground text-xs">ammo against {ammo.character_b.name}</span>
              </h3>
              <ul className="space-y-1.5">
                {ammo.character_a.ammo_against_b.map((item, i) => (
                  <li key={i} className="text-sm flex items-start gap-2">
                    <span className="text-primary mt-0.5 shrink-0">--</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Separator />

            {/* Character B's ammo */}
            <div className="space-y-3">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <Badge variant="secondary">{ammo.character_b.name}</Badge>
                <span className="text-muted-foreground text-xs">ammo against {ammo.character_a.name}</span>
              </h3>
              <ul className="space-y-1.5">
                {ammo.character_b.ammo_against_a.map((item, i) => (
                  <li key={i} className="text-sm flex items-start gap-2">
                    <span className="text-primary mt-0.5 shrink-0">--</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Separator />

            {/* Head to Head */}
            {ammo.head_to_head.length > 0 && (
              <div className="space-y-3">
                <h3 className="font-semibold text-sm">Head to Head</h3>
                <ul className="space-y-1.5">
                  {ammo.head_to_head.map((item, i) => (
                    <li key={i} className="text-sm flex items-start gap-2">
                      <Swords className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Rivalry History */}
            {ammo.rivalry_history.length > 0 && (
              <div className="space-y-3">
                <h3 className="font-semibold text-sm">Rivalry History</h3>
                <ul className="space-y-1.5">
                  {ammo.rivalry_history.map((item, i) => (
                    <li key={i} className="text-sm text-muted-foreground">{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Sources */}
            {ammo.sources.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-semibold text-sm text-muted-foreground">Sources</h3>
                <div className="flex flex-wrap gap-1.5">
                  {ammo.sources.map((src, i) => (
                    <Badge key={i} variant="outline" className="text-xs">
                      {src}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <Button
              onClick={() => invokeAction("approve_ammo")}
              disabled={!!actionLoading}
              className="w-full"
              size="lg"
            >
              {actionLoading === "approve_ammo" ? (
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              ) : (
                <Music className="mr-2 h-5 w-5" />
              )}
              Approve Ammo & Generate Lyrics
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Stage 3: Lyrics Review */}
      {stage === "lyrics_review" && lyrics && (
        <Card className="border-amber-500/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Music className="h-5 w-5 text-amber-500" />
              Rap Lyrics
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Intro */}
            {lyrics.intro && (
              <div className="space-y-2">
                <Badge variant="outline">Intro</Badge>
                <p className="text-sm whitespace-pre-wrap bg-muted rounded-lg p-3">{lyrics.intro}</p>
              </div>
            )}

            {/* Verses */}
            {lyrics.verses.map((verse, i) => {
              const charName =
                verse.character === "a"
                  ? ammo?.character_a.name ?? "Character A"
                  : ammo?.character_b.name ?? "Character B";
              return (
                <div key={i} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Badge variant={verse.character === "a" ? "default" : "secondary"}>
                      {charName}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      Verse {i + 1} -- {Math.round(verse.duration_ms / 1000)}s
                    </span>
                  </div>
                  <pre className="text-sm whitespace-pre-wrap bg-muted rounded-lg p-3 font-sans leading-relaxed">
                    {verse.bars}
                  </pre>
                  {verse.flow_notes && (
                    <p className="text-xs text-muted-foreground italic">Flow: {verse.flow_notes}</p>
                  )}
                </div>
              );
            })}

            {/* Outro */}
            {lyrics.outro && (
              <div className="space-y-2">
                <Badge variant="outline">Outro</Badge>
                <p className="text-sm whitespace-pre-wrap bg-muted rounded-lg p-3">{lyrics.outro}</p>
              </div>
            )}

            {/* Music prompt */}
            {lyrics.music_prompt && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-muted-foreground">Music Prompt</h3>
                <p className="text-xs text-muted-foreground bg-muted/50 rounded-lg p-3 italic">
                  {lyrics.music_prompt}
                </p>
              </div>
            )}

            {/* Duration */}
            <p className="text-xs text-muted-foreground text-center">
              Total duration: ~{Math.round((lyrics.total_duration_ms ?? 0) / 1000)}s
            </p>

            <Button
              onClick={() => invokeAction("approve_lyrics")}
              disabled={!!actionLoading}
              className="w-full"
              size="lg"
            >
              {actionLoading === "approve_lyrics" ? (
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              ) : (
                <Mic className="mr-2 h-5 w-5" />
              )}
              Approve Lyrics & Generate Audio
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Stage 4: Audio Preview */}
      {stage === "audio_review" && job.rap_audio_url && (
        <Card className="border-amber-500/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Music className="h-5 w-5 text-amber-500" />
              Audio Preview
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="bg-muted rounded-lg p-6 flex flex-col items-center gap-4">
              <Play className="h-12 w-12 text-primary" />
              <audio src={job.rap_audio_url} controls className="w-full" />
              <p className="text-xs text-muted-foreground">
                Listen to the full rap battle audio before generating video
              </p>
            </div>

            {/* Show lyrics summary if available */}
            {lyrics && (
              <div className="text-sm text-muted-foreground space-y-1">
                <p>
                  {lyrics.verses.length} verses -- ~{Math.round((lyrics.total_duration_ms ?? 0) / 1000)}s total
                </p>
              </div>
            )}

            <Button
              onClick={() => invokeAction("approve_audio")}
              disabled={!!actionLoading}
              className="w-full"
              size="lg"
            >
              {actionLoading === "approve_audio" ? (
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              ) : (
                <Video className="mr-2 h-5 w-5" />
              )}
              Approve Audio & Generate Video
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Stage 5: Scene Review */}
      {stage === "scene_review" && (
        <Card className="border-amber-500/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Video className="h-5 w-5 text-amber-500" />
              Review Scene {completedScenes} of {scriptScenes.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Current scene video */}
            {sceneVideoUrls[String(completedScenes)] && (
              <div className="space-y-2">
                <p className="text-sm font-medium">
                  Scene {completedScenes}: {scriptScenes[completedScenes - 1]?.name ?? ""}
                </p>
                <video
                  src={sceneVideoUrls[String(completedScenes)]}
                  controls
                  autoPlay
                  className="w-full rounded-lg bg-muted"
                />
                {scriptScenes[completedScenes - 1]?.lyrics && (
                  <p className="text-xs text-muted-foreground whitespace-pre-wrap">
                    {scriptScenes[completedScenes - 1].lyrics}
                  </p>
                )}
              </div>
            )}

            {/* Feedback */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Scene Feedback (optional)</label>
              <Textarea
                placeholder="Describe what needs to change..."
                value={sceneFeedback}
                onChange={(e) => setSceneFeedback(e.target.value)}
                className="min-h-[80px] text-sm"
              />
            </div>

            {/* Action buttons */}
            <div className="flex gap-3 flex-wrap">
              <Button
                variant="outline"
                onClick={() =>
                  invokeAction("redo_scene", {
                    scene_number: completedScenes,
                    ...(sceneFeedback.trim() ? { user_feedback: sceneFeedback.trim() } : {}),
                  })
                }
                disabled={!!actionLoading}
              >
                {actionLoading === "redo_scene" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <RotateCcw className="mr-2 h-4 w-4" />
                )}
                Redo Scene
              </Button>
              <Button
                onClick={() =>
                  invokeAction("approve_scene", {
                    ...(sceneFeedback.trim() ? { user_feedback: sceneFeedback.trim() } : {}),
                  })
                }
                disabled={!!actionLoading}
              >
                {actionLoading === "approve_scene" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight className="mr-2 h-4 w-4" />
                )}
                {completedScenes >= scriptScenes.length ? "Approve & Finish" : "Approve & Next Scene"}
              </Button>
            </div>

            {/* Scene progress dots */}
            <div className="flex gap-2 justify-center pt-2">
              {scriptScenes.map((_: any, i: number) => (
                <div key={i} className="flex items-center gap-1 text-xs">
                  {sceneStatusIcon(getSceneStatus(i + 1))}
                  <span>S{i + 1}</span>
                </div>
              ))}
            </div>

            {/* Previously approved scenes */}
            {completedScenes > 1 && (
              <div className="space-y-3 pt-4 border-t">
                <p className="text-sm font-medium text-muted-foreground">Previously Approved</p>
                {Array.from({ length: completedScenes - 1 }, (_, i) => completedScenes - 1 - i).map(
                  (sceneNum) => {
                    const url = sceneVideoUrls[String(sceneNum)];
                    const scene = scriptScenes[sceneNum - 1];
                    if (!url) return null;
                    return (
                      <div key={sceneNum} className="space-y-1">
                        <p className="text-xs font-medium text-muted-foreground">
                          Scene {sceneNum}
                          {scene ? `: ${scene.name}` : ""}
                        </p>
                        <video src={url} controls className="w-full rounded-lg bg-muted" />
                      </div>
                    );
                  }
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Stage 6: Done */}
      {stage === "done" && (
        <>
          <Card className="border-success/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-success">
                <CheckCircle2 className="h-5 w-5" />
                Battle Complete
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Final video */}
              {(job.output_video_url || job.stitched_video_url) && (
                <div className="space-y-3">
                  <video
                    src={job.stitched_video_url || job.output_video_url || ""}
                    controls
                    className="w-full rounded-lg bg-muted"
                  />
                  <Button asChild size="sm">
                    <a href={job.stitched_video_url || job.output_video_url || ""} download>
                      <Download className="mr-2 h-4 w-4" />
                      Download Video
                    </a>
                  </Button>
                </div>
              )}

              {/* Audio track */}
              {job.rap_audio_url && (
                <div className="space-y-2 pt-2">
                  <p className="text-sm font-medium text-muted-foreground">Audio Track</p>
                  <audio src={job.rap_audio_url} controls className="w-full" />
                </div>
              )}
            </CardContent>
          </Card>

          {/* DoneVideoSection for scene-level videos + stitch */}
          <DoneVideoSection job={job} scriptScenes={scriptScenes} refetch={refetch} />
        </>
      )}

      {/* Failed */}
      {stage === "failed" && (
        <Card className="border-destructive">
          <CardContent className="pt-6 space-y-4">
            <div>
              <p className="text-destructive font-medium">Error</p>
              <p className="text-sm mt-1">{job.error_message || "Unknown error"}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Metadata card */}
      <Card>
        <CardHeader>
          <CardTitle>Metadata</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            <strong>Character A:</strong> {ammo?.character_a.name ?? job.profile?.name ?? "--"}
          </p>
          <p>
            <strong>Character B:</strong> {ammo?.character_b.name ?? "--"}
          </p>
          <p>
            <strong>Format:</strong> Rap Battle
          </p>
          <p>
            <strong>Pipeline:</strong> {job.pipeline}
          </p>
          <p>
            <strong>Created:</strong> {new Date(job.created_at).toLocaleString()}
          </p>
          {job.started_at && (
            <p>
              <strong>Started:</strong> {new Date(job.started_at).toLocaleString()}
            </p>
          )}
          {job.finished_at && (
            <p>
              <strong>Finished:</strong> {new Date(job.finished_at).toLocaleString()}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Nav */}
      <div className="flex gap-2">
        <Button variant="outline" asChild>
          <Link to="/rap-battle">New Rap Battle</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/">Back to Dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
