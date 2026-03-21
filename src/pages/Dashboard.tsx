import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Video, Plus, Play, Pencil } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { GenerationJob, JobStatus } from "@/types/database";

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

export default function Dashboard() {
  const [showDrafts, setShowDrafts] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [selectedCharacter, setSelectedCharacter] = useState<string>("all");

  const { data: jobs = [], isLoading } = useQuery({
    queryKey: ["generation_jobs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("generation_jobs")
        .select("*, profiles!generation_jobs_profile_id_fkey(*), schools!generation_jobs_school_id_fkey(*)")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []).map((j: any) => ({
        ...j,
        profile: j.profiles,
        school: j.schools,
      })) as GenerationJob[];
    },
  });

  const characters = useMemo(() => {
    const map = new Map<string, string>();
    for (const j of jobs) {
      if (j.profile?.id && j.profile?.name) map.set(j.profile.id, j.profile.name);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    let result = showDrafts
      ? jobs.filter((j) => j.status === "draft")
      : jobs.filter((j) => j.status !== "draft");
    if (selectedCharacter !== "all") {
      result = result.filter((j) => j.profile_id === selectedCharacter);
    }
    return result;
  }, [jobs, showDrafts, selectedCharacter]);

  // Figure out which step a draft is on based on its data
  const getDraftStep = (job: GenerationJob) => {
    if (job.script_json && (job.script_json as any[]).length > 0) return 5; // has script → go to approve
    if (job.topic) return 4; // has topic → generate script step
    return 2; // minimal data → stories step
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground mt-1">Manage your content generation jobs</p>
        </div>
        <Button asChild>
          <Link to="/create">
            <Plus className="mr-2 h-4 w-4" />
            Create Video
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">
              {showDrafts ? "Draft Jobs" : "Recent Jobs"}
            </CardTitle>
            <div className="flex items-center gap-4">
              <Select value={selectedCharacter} onValueChange={setSelectedCharacter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="All Characters" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Characters</SelectItem>
                  {characters.map(([id, name]) => (
                    <SelectItem key={id} value={id}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex items-center gap-2">
                <Label htmlFor="show-drafts" className="text-sm text-muted-foreground">Show Drafts</Label>
                <Switch id="show-drafts" checked={showDrafts} onCheckedChange={setShowDrafts} />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-muted-foreground py-8 text-center">Loading…</p>
          ) : filteredJobs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Video className="h-12 w-12 text-muted-foreground/40 mb-4" />
              <p className="text-muted-foreground">
                {showDrafts ? "No draft jobs." : "No completed jobs yet. Create your first video!"}
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Character</TableHead>
                  <TableHead>Topic</TableHead>
                  <TableHead>Pipeline</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredJobs.map((job) => (
                  <TableRow key={job.id}>
                    <TableCell className="font-medium">{job.profile?.name ?? "—"}</TableCell>
                    <TableCell className="max-w-[200px] truncate">{job.topic ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize">
                        {job.pipeline === "elevenlabs_ltx2" ? "EL + LTX2" : "Veo3"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge className={statusColors[job.status]}>{job.status}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {new Date(job.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {job.status === "done" && job.output_video_url && (
                          <Button size="sm" variant="ghost" onClick={() => setVideoUrl(job.output_video_url)}>
                            <Play className="h-4 w-4" />
                          </Button>
                        )}
                        {job.status === "draft" ? (
                          <Button size="sm" variant="ghost" asChild>
                            <Link to={`/create?profile=${job.profile_id}&job=${job.id}&step=${getDraftStep(job)}`}>
                              <Pencil className="mr-1 h-4 w-4" /> Resume
                            </Link>
                          </Button>
                        ) : (
                          <Button size="sm" variant="ghost" asChild>
                            <Link to={`/jobs/${job.id}`}>View</Link>
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!videoUrl} onOpenChange={(open) => !open && setVideoUrl(null)}>
        <DialogContent className="max-w-3xl p-0 overflow-hidden">
          <DialogTitle className="sr-only">Video Preview</DialogTitle>
          {videoUrl && (
            <video src={videoUrl} controls autoPlay className="w-full rounded-lg" />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
