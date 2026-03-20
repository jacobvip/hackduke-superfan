import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
  Plus,
  Play,
  Trash2,
  CheckCircle2,
  XCircle,
  Loader2,
  FlaskConical,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import type {
  TestScenario,
  TestRun,
  GenerationJob,
  SceneEvaluation,
} from "@/types/database";

/* ---------- helpers ---------- */

function statusBadge(status: string) {
  const map: Record<string, string> = {
    running: "bg-primary/20 text-primary",
    done: "bg-success/20 text-success",
    failed: "bg-destructive/20 text-destructive",
  };
  return (
    <Badge className={map[status] ?? "bg-muted text-muted-foreground"}>
      {status}
    </Badge>
  );
}

function countPassed(evals: Record<string, SceneEvaluation>): {
  passed: number;
  total: number;
} {
  const entries = Object.values(evals ?? {});
  return {
    passed: entries.filter((e) => e.overall === "pass").length,
    total: entries.length,
  };
}

function criteriaScore(e: SceneEvaluation): { passed: number; total: number } {
  const vals = Object.values(e.criteria ?? {});
  return {
    passed: vals.filter((c) => c.result === "pass").length,
    total: vals.length,
  };
}

/* ---------- page ---------- */

export default function TestSuite() {
  const queryClient = useQueryClient();

  /* ---- data queries ---- */

  const { data: scenarios, refetch: refetchScenarios } = useQuery({
    queryKey: ["test-scenarios"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("test_scenarios")
        .select("*, profiles(*), schools(*)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((d: any) => ({
        ...d,
        profile: d.profiles,
        school: d.schools,
      })) as TestScenario[];
    },
  });

  const { data: profiles } = useQuery({
    queryKey: ["profiles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, name, slug")
        .is("deleted_at", null)
        .order("name");
      if (error) throw error;
      return data as { id: string; name: string; slug: string | null }[];
    },
  });

  const { data: schools } = useQuery({
    queryKey: ["schools"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("schools")
        .select("id, name")
        .order("name");
      if (error) throw error;
      return data as { id: string; name: string }[];
    },
  });

  const {
    data: testRuns,
    refetch: refetchRuns,
    isLoading: runsLoading,
  } = useQuery({
    queryKey: ["test-runs"],
    refetchInterval: (query) => {
      // Poll every 5s while any run is still "running"
      const runs = query.state.data;
      const hasRunning = runs?.some((r) => r.status === "running");
      return hasRunning ? 5000 : false;
    },
    queryFn: async () => {
      const { data: runs, error } = await supabase
        .from("test_runs")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;

      for (const run of runs ?? []) {
        const jobIds = (run.job_ids as string[]) ?? [];
        if (jobIds.length) {
          const { data: jobs } = await supabase
            .from("generation_jobs")
            .select(
              "id, status, scene_evaluations, script_json, profile_id, test_run_id"
            )
            .in("id", jobIds);
          (run as any).jobs = jobs ?? [];
        } else {
          (run as any).jobs = [];
        }
      }
      return runs as (TestRun & { jobs: GenerationJob[] })[];
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <FlaskConical className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Test Suite</h1>
      </div>

      <Tabs defaultValue="scenarios">
        <TabsList>
          <TabsTrigger value="scenarios">Scenarios</TabsTrigger>
          <TabsTrigger value="runs">Runs</TabsTrigger>
        </TabsList>

        {/* ===== SCENARIOS TAB ===== */}
        <TabsContent value="scenarios" className="space-y-4">
          <ScenariosTab
            scenarios={scenarios ?? []}
            profiles={profiles ?? []}
            schools={schools ?? []}
            refetch={refetchScenarios}
          />
        </TabsContent>

        {/* ===== RUNS TAB ===== */}
        <TabsContent value="runs" className="space-y-4">
          <RunsTab
            testRuns={testRuns ?? []}
            scenarios={scenarios ?? []}
            refetchRuns={refetchRuns}
            runsLoading={runsLoading}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ================================================================
   SCENARIOS TAB
   ================================================================ */

function ScenariosTab({
  scenarios,
  profiles,
  schools,
  refetch,
}: {
  scenarios: TestScenario[];
  profiles: { id: string; name: string; slug: string | null }[];
  schools: { id: string; name: string }[];
  refetch: () => void;
}) {
  const [createOpen, setCreateOpen] = useState(false);

  const handleDelete = async (id: string) => {
    const { error } = await supabase
      .from("test_scenarios")
      .delete()
      .eq("id", id);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Scenario deleted");
      refetch();
    }
  };

  return (
    <>
      <div className="flex justify-end">
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Create Scenario
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Create Test Scenario</DialogTitle>
            </DialogHeader>
            <CreateScenarioForm
              profiles={profiles}
              schools={schools}
              onCreated={() => {
                setCreateOpen(false);
                refetch();
              }}
            />
          </DialogContent>
        </Dialog>
      </div>

      {scenarios.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No test scenarios yet. Create one to get started.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {scenarios.map((s) => (
            <Card key={s.id}>
              <CardContent className="flex items-center justify-between py-4">
                <div className="space-y-1">
                  <p className="font-medium">{s.name}</p>
                  <div className="flex gap-2 text-sm text-muted-foreground">
                    <span>{s.profile?.name ?? "Unknown character"}</span>
                    {s.school?.name && (
                      <>
                        <span>/</span>
                        <span>{s.school.name}</span>
                      </>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground truncate max-w-xl">
                    {s.story_headline}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleDelete(s.id)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

/* ---- create scenario form ---- */

function CreateScenarioForm({
  profiles,
  schools,
  onCreated,
}: {
  profiles: { id: string; name: string; slug: string | null }[];
  schools: { id: string; name: string }[];
  onCreated: () => void;
}) {
  const [form, setForm] = useState({
    name: "",
    profile_id: "",
    school_id: "",
    story_headline: "",
    story_body: "",
    topic: "",
  });
  const [saving, setSaving] = useState(false);

  const set = (key: string, val: string) =>
    setForm((f) => ({ ...f, [key]: val }));

  const handleSubmit = async () => {
    if (!form.name || !form.profile_id || !form.story_headline || !form.story_body) {
      toast.error("Name, character, headline, and story body are required");
      return;
    }
    setSaving(true);
    const payload: Record<string, string> = {
      name: form.name,
      profile_id: form.profile_id,
      story_headline: form.story_headline,
      story_body: form.story_body,
    };
    if (form.school_id) payload.school_id = form.school_id;
    if (form.topic) payload.topic = form.topic;

    const { error } = await supabase.from("test_scenarios").insert(payload);
    setSaving(false);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Scenario created");
      onCreated();
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="text-sm font-medium">Name</label>
        <Input
          placeholder="e.g. Rivalry trash talk"
          value={form.name}
          onChange={(e) => set("name", e.target.value)}
        />
      </div>
      <div>
        <label className="text-sm font-medium">Character</label>
        <Select value={form.profile_id} onValueChange={(v) => set("profile_id", v)}>
          <SelectTrigger>
            <SelectValue placeholder="Select character" />
          </SelectTrigger>
          <SelectContent>
            {profiles.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <label className="text-sm font-medium">School (optional)</label>
        <Select value={form.school_id} onValueChange={(v) => set("school_id", v)}>
          <SelectTrigger>
            <SelectValue placeholder="Select school" />
          </SelectTrigger>
          <SelectContent>
            {schools.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <label className="text-sm font-medium">Story Headline</label>
        <Input
          placeholder="Headline text"
          value={form.story_headline}
          onChange={(e) => set("story_headline", e.target.value)}
        />
      </div>
      <div>
        <label className="text-sm font-medium">Story Body</label>
        <Textarea
          placeholder="Full story content..."
          value={form.story_body}
          onChange={(e) => set("story_body", e.target.value)}
          rows={4}
        />
      </div>
      <div>
        <label className="text-sm font-medium">Topic (optional)</label>
        <Input
          placeholder="e.g. rivalry, game day"
          value={form.topic}
          onChange={(e) => set("topic", e.target.value)}
        />
      </div>
      <Button onClick={handleSubmit} disabled={saving} className="w-full">
        {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Create Scenario
      </Button>
    </div>
  );
}

/* ================================================================
   RUNS TAB
   ================================================================ */

function RunsTab({
  testRuns,
  scenarios,
  refetchRuns,
  runsLoading,
}: {
  testRuns: (TestRun & { jobs: GenerationJob[] })[];
  scenarios: TestScenario[];
  refetchRuns: () => void;
  runsLoading: boolean;
}) {
  const [runDialogOpen, setRunDialogOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [runName, setRunName] = useState("");
  const [starting, setStarting] = useState(false);
  const [expandedRuns, setExpandedRuns] = useState<Set<string>>(new Set());

  const toggleExpand = (id: string) => {
    setExpandedRuns((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleScenario = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleRunSuite = async () => {
    if (!selectedIds.length || !runName.trim()) {
      toast.error("Select at least one scenario and enter a name");
      return;
    }
    setStarting(true);
    const { error } = await supabase.functions.invoke("run-test-suite", {
      body: { scenario_ids: selectedIds, name: runName.trim() },
    });
    setStarting(false);
    if (error) {
      toast.error(`Failed to start test run: ${error.message}`);
      return;
    }
    toast.success("Test suite started!");
    setRunDialogOpen(false);
    setSelectedIds([]);
    setRunName("");
    refetchRuns();
  };

  return (
    <>
      <div className="flex justify-end">
        <Dialog open={runDialogOpen} onOpenChange={setRunDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Play className="mr-2 h-4 w-4" />
              Run Test Suite
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Run Test Suite</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium">Run Name</label>
                <Input
                  placeholder="e.g. Nightly regression"
                  value={runName}
                  onChange={(e) => setRunName(e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Select Scenarios</label>
                <div className="mt-2 max-h-60 space-y-2 overflow-y-auto rounded border p-3">
                  {scenarios.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No scenarios. Create one first.
                    </p>
                  ) : (
                    scenarios.map((s) => (
                      <label
                        key={s.id}
                        className="flex items-center gap-2 text-sm cursor-pointer"
                      >
                        <Checkbox
                          checked={selectedIds.includes(s.id)}
                          onCheckedChange={() => toggleScenario(s.id)}
                        />
                        <span>{s.name}</span>
                        <span className="text-muted-foreground">
                          ({s.profile?.name ?? "?"})
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>
              <Button
                onClick={handleRunSuite}
                disabled={starting}
                className="w-full"
              >
                {starting && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Start Run
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {runsLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : testRuns.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No test runs yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {testRuns.map((run) => (
            <RunCard
              key={run.id}
              run={run}
              scenarios={scenarios}
              expanded={expandedRuns.has(run.id)}
              onToggle={() => toggleExpand(run.id)}
            />
          ))}
        </div>
      )}
    </>
  );
}

/* ---- single run card ---- */

function RunCard({
  run,
  scenarios,
  expanded,
  onToggle,
}: {
  run: TestRun & { jobs: GenerationJob[] };
  scenarios: TestScenario[];
  expanded: boolean;
  onToggle: () => void;
}) {
  const scenarioMap = new Map(scenarios.map((s) => [s.id, s]));

  // Compute overall stats
  let totalScenes = 0;
  let passedScenes = 0;
  for (const job of run.jobs) {
    const evals = job.scene_evaluations ?? {};
    const { passed, total } = countPassed(evals);
    totalScenes += total;
    passedScenes += passed;
  }

  return (
    <Card>
      <CardContent className="py-4 space-y-3">
        <div
          className="flex items-center justify-between cursor-pointer"
          onClick={onToggle}
        >
          <div className="flex items-center gap-3">
            {expanded ? (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            )}
            <div>
              <p className="font-medium">{run.name}</p>
              <div className="flex gap-2 text-sm text-muted-foreground">
                <span>
                  {new Date(run.created_at).toLocaleDateString()}{" "}
                  {new Date(run.created_at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                <span>
                  {run.scenario_ids?.length ?? 0} scenario
                  {(run.scenario_ids?.length ?? 0) !== 1 ? "s" : ""}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {totalScenes > 0 && (
              <span className="text-sm text-muted-foreground">
                {passedScenes}/{totalScenes} scenes passed
              </span>
            )}
            {statusBadge(run.status)}
          </div>
        </div>

        {expanded && run.jobs.length > 0 && (
          <ResultsGrid run={run} scenarioMap={scenarioMap} />
        )}
        {expanded && run.jobs.length === 0 && (
          <p className="text-sm text-muted-foreground pl-7">
            {run.status === "running"
              ? "Jobs are being generated..."
              : "No jobs found for this run."}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/* ---- results grid ---- */

function ResultsGrid({
  run,
  scenarioMap,
}: {
  run: TestRun & { jobs: GenerationJob[] };
  scenarioMap: Map<string, TestScenario>;
}) {
  // Determine max scene count across jobs
  const maxScenes = Math.max(
    ...run.jobs.map((j) => {
      const evals = j.scene_evaluations ?? {};
      return Object.keys(evals).length || (j.script_json?.length ?? 0);
    }),
    1
  );

  // Build a mapping: scenario index -> job
  // job_ids[i] corresponds to scenario_ids[i] (maintained by run-test-suite)
  const jobById = new Map(run.jobs.map((j) => [j.id, j]));
  const jobByIndex = new Map<number, GenerationJob>();
  const scenarioIds = run.scenario_ids ?? [];
  const jobIds = (run as any).job_ids ?? [];
  for (let i = 0; i < scenarioIds.length; i++) {
    const job = jobIds[i] ? jobById.get(jobIds[i]) : undefined;
    if (job) jobByIndex.set(i, job);
  }

  return (
    <div className="overflow-x-auto pl-7">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="border-b">
            <th className="text-left py-2 pr-4 font-medium">Scenario</th>
            {Array.from({ length: maxScenes }, (_, i) => (
              <th key={i} className="text-center py-2 px-2 font-medium">
                Scene {i + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {scenarioIds.map((sid, idx) => {
            const scenario = scenarioMap.get(sid);
            const job = jobByIndex.get(idx);
            const evals = job?.scene_evaluations ?? {};

            return (
              <tr key={sid} className="border-b last:border-0">
                <td className="py-2 pr-4 max-w-[200px] truncate">
                  {scenario?.name ?? "Unknown"}
                </td>
                {Array.from({ length: maxScenes }, (_, sceneIdx) => {
                  const sceneKey = String(sceneIdx + 1);
                  const evalData = evals[sceneKey];

                  if (!job) {
                    return (
                      <td key={sceneIdx} className="text-center py-2 px-2">
                        <span className="text-muted-foreground">-</span>
                      </td>
                    );
                  }

                  if (!evalData) {
                    // Scene exists but not yet evaluated
                    if (job.status === "running" || job.status === "queued") {
                      return (
                        <td key={sceneIdx} className="text-center py-2 px-2">
                          <Loader2 className="h-4 w-4 animate-spin mx-auto text-muted-foreground" />
                        </td>
                      );
                    }
                    return (
                      <td key={sceneIdx} className="text-center py-2 px-2">
                        <span className="text-muted-foreground">-</span>
                      </td>
                    );
                  }

                  const { passed, total } = criteriaScore(evalData);
                  const isPass = evalData.overall === "pass";

                  return (
                    <td key={sceneIdx} className="text-center py-2 px-2">
                      <Link
                        to={`/jobs/${job.id}`}
                        className="inline-flex items-center gap-1 hover:underline"
                      >
                        {isPass ? (
                          <CheckCircle2 className="h-4 w-4 text-green-500" />
                        ) : (
                          <XCircle className="h-4 w-4 text-red-500" />
                        )}
                        <span
                          className={
                            isPass ? "text-green-600" : "text-red-600"
                          }
                        >
                          {passed}/{total}
                        </span>
                      </Link>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
