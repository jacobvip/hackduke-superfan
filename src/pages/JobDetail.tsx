import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Download, Copy, CheckCircle2, Loader2, Circle, XCircle, Film, RotateCcw, ArrowRight, Code, Pencil } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { GenerationJob, JobStatus, SceneEvaluation } from "@/types/database";
import SceneScorecard from "@/components/SceneScorecard";
import { useEffect, useCallback, useState } from "react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import DoneVideoSection from "@/components/DoneVideoSection";
import { useJobRealtime } from "@/lib/useJobRealtime";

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

export default function JobDetail() {
  const { id } = useParams<{ id: string }>();
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [sceneFeedback, setSceneFeedback] = useState("");
  const [showPromptEditor, setShowPromptEditor] = useState(false);
  const [editablePrompt, setEditablePrompt] = useState("");

  const { data: job, isLoading, refetch } = useQuery({
    queryKey: ["job", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("generation_jobs")
        .select("*, profiles!generation_jobs_profile_id_fkey(*), schools!generation_jobs_school_id_fkey(*), stories(*)")
        .eq("id", id!)
        .single();
      if (error) throw error;
      return {
        ...data,
        profile: (data as any).profiles,
        school: (data as any).schools,
        story: (data as any).stories,
        kie_task_ids: (data as any).kie_task_ids ?? {},
      } as unknown as GenerationJob;
    },
    enabled: !!id,
  });

  useJobRealtime(id, refetch);

  // Auto-poll KIE status while running
  const pollVeoStatus = useCallback(async () => {
    if (!id || !job) return;
    if (!["running", "queued"].includes(job.status)) return;
    if (job.pipeline !== "veo3") return;

    try {
      await supabase.functions.invoke("poll-veo-status", {
        body: { job_id: id },
      });
      refetch();
    } catch (e) {
      console.error("Poll error:", e);
    }
  }, [id, job?.status, job?.pipeline, refetch]);

  useEffect(() => {
    if (!job || !["running"].includes(job.status) || job.pipeline !== "veo3") return;
    const interval = setInterval(pollVeoStatus, 10000);
    return () => clearInterval(interval);
  }, [job?.status, job?.pipeline, pollVeoStatus]);

  const handleAdvance = async () => {
    if (!id) return;
    setActionLoading("advance");
    try {
      const body: Record<string, string> = { job_id: id };
      if (sceneFeedback.trim()) body.user_feedback = sceneFeedback.trim();
      const { error } = await supabase.functions.invoke("advance-scene", { body });
      if (error) throw error;
      toast.success("Advancing to next scene…");
      setSceneFeedback("");
      refetch();
    } catch (e: any) {
      toast.error(`Failed: ${e.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  const handleRedo = async () => {
    if (!id) return;
    setActionLoading("redo");
    try {
      const body: Record<string, string> = { job_id: id };
      if (sceneFeedback.trim()) body.user_feedback = sceneFeedback.trim();
      const { error } = await supabase.functions.invoke("redo-scene", { body });
      if (error) throw error;
      toast.success("Redoing scene with feedback…");
      setSceneFeedback("");
      refetch();
    } catch (e: any) {
      toast.error(`Failed: ${e.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  const handleRedoWithPrompt = async () => {
    if (!id) return;
    setActionLoading("redo-prompt");
    try {
      const body: Record<string, string> = { job_id: id, prompt_override: editablePrompt };
      const { error } = await supabase.functions.invoke("redo-scene", { body });
      if (error) throw error;
      toast.success("Retrying with edited prompt…");
      refetch();
    } catch (e: any) {
      toast.error(`Failed: ${e.message}`);
    } finally {
      setActionLoading(null);
      setShowPromptEditor(false);
      setEditablePrompt("");
    }
  };

  if (isLoading) return <p className="text-muted-foreground py-12 text-center">Loading…</p>;
  if (!job) return <p className="text-destructive py-12 text-center">Job not found</p>;

  const scriptScenes = (job.script_json as any[]) ?? [];
  const kieTaskIds = job.kie_task_ids ?? {};
  const completedScenes = Object.keys(kieTaskIds).length;
  const sceneVideoUrls = job.scene_video_urls ?? {};
  const isLastScene = completedScenes >= scriptScenes.length;

  // Read prompts directly from DB — what you see is what was sent to KIE.AI
  const scenePrompts = (job.scene_prompts as Record<string, string>) ?? {};
  const currentScenePrompt = scenePrompts[String(completedScenes)] ?? "";

  // Read scene evaluations (populated by evaluate-scene edge function)
  const sceneEvaluations = (job.scene_evaluations as Record<string, SceneEvaluation>) ?? {};
  const currentEvaluation = sceneEvaluations[String(completedScenes)] ?? null;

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
      case "done": return <CheckCircle2 className="h-4 w-4 text-success" />;
      case "review": return <Circle className="h-4 w-4 text-amber-500 fill-amber-500" />;
      case "generating": return <Loader2 className="h-4 w-4 text-primary animate-spin" />;
      case "failed": return <XCircle className="h-4 w-4 text-destructive" />;
      default: return <Circle className="h-4 w-4 text-muted-foreground" />;
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Job Detail</h1>
          <p className="text-muted-foreground mt-1 font-mono text-xs">{job.id}</p>
        </div>
        <Badge className={`${statusColors[job.status]} text-sm px-3 py-1`}>{job.status}</Badge>
      </div>

      {/* Running / Queued progress */}
      {["queued", "running", "uploading"].includes(job.status) && (
        <Card>
          <CardContent className="pt-6 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span>
                {job.pipeline === "veo3" && scriptScenes.length > 0
                  ? `Scene ${Math.min(completedScenes, scriptScenes.length)} of ${scriptScenes.length}`
                  : "Progress"}
              </span>
              <span>{job.progress}%</span>
            </div>
            <Progress value={job.progress} />
            {job.pipeline === "veo3" && scriptScenes.length > 0 && (
              <div className="flex gap-2 justify-center">
                {scriptScenes.map((_: any, i: number) => (
                  <div key={i} className="flex items-center gap-1 text-xs">
                    {sceneStatusIcon(getSceneStatus(i + 1))}
                    <span>S{i + 1}</span>
                  </div>
                ))}
              </div>
            )}
            <p className="text-xs text-muted-foreground text-center">
              {job.pipeline === "veo3" ? "Checking KIE.AI every 10s…" : "Waiting for update…"}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Scene Review UI */}
      {job.status === "scene_review" && (
        <Card className="border-amber-500/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Circle className="h-5 w-5 text-amber-500 fill-amber-500" />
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
                <p className="text-xs text-muted-foreground">
                  {scriptScenes[completedScenes - 1]?.dialogue}
                </p>
              </div>
            )}

            {/* Scene Evaluation Scorecard */}
            <SceneScorecard
              evaluation={currentEvaluation}
              sceneNumber={completedScenes}
            />

            {/* Feedback input */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Scene Feedback (optional)</label>
              <Textarea
                placeholder='Describe what needs to change, e.g. "character said &#39;and&#39; at the start" or "setting changed unexpectedly"'
                value={sceneFeedback}
                onChange={(e) => setSceneFeedback(e.target.value)}
                className="min-h-[80px] text-sm"
              />
              {sceneFeedback.trim() && (
                <p className="text-xs text-muted-foreground">
                  ✓ Feedback will be included in the {isLastScene ? "finish" : "next"} prompt
                </p>
              )}
            </div>

            {/* Action buttons */}
            <div className="flex gap-3 flex-wrap">
              <Button
                variant="outline"
                onClick={handleRedo}
                disabled={!!actionLoading}
              >
                {actionLoading === "redo" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <RotateCcw className="mr-2 h-4 w-4" />
                )}
                Redo This Scene
              </Button>
              {!showPromptEditor ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditablePrompt(scenePrompts[String(completedScenes)] ?? "");
                    setShowPromptEditor(true);
                  }}
                  disabled={!!actionLoading}
                >
                  <Pencil className="mr-2 h-4 w-4" />
                  Edit Prompt & Retry
                </Button>
              ) : (
                <Button
                  onClick={handleRedoWithPrompt}
                  disabled={!!actionLoading || !editablePrompt.trim()}
                >
                  {actionLoading === "redo-prompt" ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <RotateCcw className="mr-2 h-4 w-4" />
                  )}
                  Retry with Edited Prompt
                </Button>
              )}
              <Button
                onClick={handleAdvance}
                disabled={!!actionLoading}
              >
                {actionLoading === "advance" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight className="mr-2 h-4 w-4" />
                )}
                {isLastScene ? "Approve & Finish" : "Approve & Next Scene"}
              </Button>
            </div>
            {showPromptEditor && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium">Edit Prompt Directly</label>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowPromptEditor(false)}
                    className="text-xs text-muted-foreground"
                  >
                    Cancel
                  </Button>
                </div>
                <Textarea
                  value={editablePrompt}
                  onChange={(e) => setEditablePrompt(e.target.value)}
                  className="min-h-[300px] text-xs font-mono"
                />
                <p className="text-xs text-muted-foreground">
                  This prompt will be sent directly to KIE.AI — no AI rewriting will be applied.
                </p>
              </div>
            )}

            {/* Debug: Prompt Preview */}
            <div className="space-y-2 pt-2 border-t border-dashed border-muted-foreground/30">
              <Collapsible>
                <CollapsibleTrigger className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors">
                  <Code className="h-3 w-3" />
                  <span>🐛 Debug: View API Prompts</span>
                </CollapsibleTrigger>
                <CollapsibleContent className="pt-2 space-y-3">
                  {currentScenePrompt ? (
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">
                        Scene {completedScenes} — exact prompt sent to KIE.AI:
                      </p>
                      <pre className="text-xs bg-muted rounded-lg p-3 whitespace-pre-wrap overflow-auto max-h-64 border">
                        {currentScenePrompt}
                      </pre>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">
                      Prompt not available — this job was generated before prompt logging was added.
                    </p>
                  )}
                  {!isLastScene && (
                    <p className="text-xs text-muted-foreground italic">
                      Next scene prompt will be available here after generation completes.
                    </p>
                  )}
                  {isLastScene && (
                    <p className="text-xs text-muted-foreground italic">
                      This is the last scene — "Approve & Finish" will mark the job done.
                    </p>
                  )}
                </CollapsibleContent>
              </Collapsible>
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

            {/* Previously approved scenes (reverse order, below current) */}
            {completedScenes > 1 && (
              <div className="space-y-3 pt-4 border-t">
                <p className="text-sm font-medium text-muted-foreground">Previously Approved</p>
                {Array.from({ length: completedScenes - 1 }, (_, i) => completedScenes - 1 - i).map((sceneNum) => {
                  const url = sceneVideoUrls[String(sceneNum)];
                  const scene = scriptScenes[sceneNum - 1];
                  if (!url) return null;
                  return (
                    <div key={sceneNum} className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">
                        Scene {sceneNum}{scene ? `: ${scene.name}` : ""}
                      </p>
                      <video src={url} controls className="w-full rounded-lg bg-muted" />
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {job.status === "voice_replacing" && (
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-violet-500" />
            <div>
              <p className="font-medium">Replacing Voice</p>
              <p className="text-sm text-muted-foreground">
                Applying consistent voice via ElevenLabs. This may take a minute...
              </p>
            </div>
          </div>
        </Card>
      )}

      {(job.status === "done" || job.status === "voice_replacing") && (
        <DoneVideoSection job={job} scriptScenes={scriptScenes} refetch={refetch} />
      )}

      {job.status === "failed" && (
        <Card className="border-destructive">
          <CardContent className="pt-6 space-y-4">
            <div>
              <p className="text-destructive font-medium">Error</p>
              <p className="text-sm mt-1">{job.error_message || "Unknown error"}</p>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Scene Feedback for Redo (optional)</label>
              <Textarea
                placeholder='Describe what went wrong, e.g. "character setting changed" or "dialogue was cut off"'
                value={sceneFeedback}
                onChange={(e) => setSceneFeedback(e.target.value)}
                className="min-h-[80px] text-sm"
              />
            </div>
            <div className="flex gap-3 flex-wrap">
              <Button variant="outline" onClick={handleRedo} disabled={!!actionLoading}>
                {actionLoading === "redo" ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <RotateCcw className="mr-2 h-4 w-4" />
                )}
                Retry with Feedback
              </Button>
              {job.stitched_video_url && (
                <Button
                  variant="outline"
                  onClick={async () => {
                    const { error } = await supabase
                      .from("generation_jobs")
                      .update({ status: "voice_replacing", error_message: null } as any)
                      .eq("id", job.id);
                    if (error) {
                      toast.error("Failed to retry");
                      return;
                    }
                    await supabase.functions.invoke("replace-voice", {
                      body: { job_id: job.id },
                    });
                    toast.success("Retrying voice replacement...");
                  }}
                >
                  Retry Voice Replacement
                </Button>
              )}
              {!showPromptEditor ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    const storedPrompt = scenePrompts[String(completedScenes)] ?? "";
                    setEditablePrompt(storedPrompt);
                    setShowPromptEditor(true);
                  }}
                  disabled={!!actionLoading}
                >
                  <Pencil className="mr-2 h-4 w-4" />
                  Edit Prompt & Retry
                </Button>
              ) : (
                <Button
                  onClick={handleRedoWithPrompt}
                  disabled={!!actionLoading || !editablePrompt.trim()}
                >
                  {actionLoading === "redo-prompt" ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <RotateCcw className="mr-2 h-4 w-4" />
                  )}
                  Retry with Edited Prompt
                </Button>
              )}
            </div>
            {showPromptEditor && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium">Edit Prompt Directly</label>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowPromptEditor(false)}
                    className="text-xs text-muted-foreground"
                  >
                    Cancel
                  </Button>
                </div>
                <Textarea
                  value={editablePrompt}
                  onChange={(e) => setEditablePrompt(e.target.value)}
                  className="min-h-[300px] text-xs font-mono"
                />
                <p className="text-xs text-muted-foreground">
                  This prompt will be sent directly to KIE.AI — no AI rewriting will be applied.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Metadata</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p><strong>Character:</strong> {job.profile?.name ?? "—"}</p>
          <p><strong>Topic:</strong> {job.topic ?? "—"}</p>
          <p><strong>Pipeline:</strong> {job.pipeline === "elevenlabs_ltx2" ? "ElevenLabs + LTX2" : "Veo3"}</p>
          <p><strong>School:</strong> {job.school?.name ?? "—"}</p>
          <p><strong>Created:</strong> {new Date(job.created_at).toLocaleString()}</p>
          {job.started_at && <p><strong>Started:</strong> {new Date(job.started_at).toLocaleString()}</p>}
          {job.finished_at && <p><strong>Finished:</strong> {new Date(job.finished_at).toLocaleString()}</p>}
        </CardContent>
      </Card>

      {scriptScenes.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Script ({scriptScenes.length} scenes)</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {scriptScenes.map((scene: any, i: number) => (
              <div key={i} className="rounded-lg bg-muted p-3 text-sm space-y-1">
                <div className="flex items-center gap-2">
                  {sceneStatusIcon(getSceneStatus(i + 1))}
                  <p className="font-medium">Scene {scene.sceneNumber}: {scene.name}</p>
                </div>
                <p className="text-muted-foreground">{scene.dialogue}</p>
                <div className="flex gap-2 text-xs">
                  <Badge variant="outline">{scene.emotion}</Badge>
                  <Badge variant="outline">{scene.action}</Badge>
                  <span>{scene.duration}s</span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2">
        <Button variant="outline" asChild>
          <Link to={`/create?profile=${job.profile_id}`}>
            <Copy className="mr-2 h-4 w-4" />
            Create Another Like This
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/">Back to Dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
