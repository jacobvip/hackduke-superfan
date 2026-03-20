import { useState, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Loader2, Search, Check, Trash2, AlertTriangle, Code, Link, Sparkles } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import type { Profile, Story, ScriptScene, Pipeline, WordAction, EvergreenIdea } from "@/types/database";
import SceneTimeline from "@/components/SceneTimeline";
import { useFeedback } from "@/contexts/FeedbackContext";

const STEPS = ["Select Character", "School + Info", "Stories", "Traits & Catchphrases", "Generate Script", "Approve & Generate"];

export default function CreateVideo() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const { setPageLabel } = useFeedback();

  useEffect(() => {
    setPageLabel(`Create Video - Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`);
    return () => setPageLabel(null);
  }, [step, setPageLabel]);

  // Step 1
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(searchParams.get("profile"));
  const [selectedProfile, setSelectedProfile] = useState<Profile | null>(null);
  const [selectedImagePath, setSelectedImagePath] = useState<string | null>(null);

  // Step 2
  const [schoolOverride, setSchoolOverride] = useState("");

  // Step 3
  const [stories, setStories] = useState<Story[]>([]);
  const [selectedStoryId, setSelectedStoryId] = useState<string | null>(null);
  const [customTopic, setCustomTopic] = useState("");
  const [fetchingStories, setFetchingStories] = useState(false);
  const [redditLinkOpen, setRedditLinkOpen] = useState(false);
  const [redditLinkUrl, setRedditLinkUrl] = useState("");
  const [fetchingRedditPost, setFetchingRedditPost] = useState(false);
  const [evergreenIdeas, setEvergreenIdeas] = useState<EvergreenIdea[]>([]);
  const [fetchingEvergreen, setFetchingEvergreen] = useState(false);

  // Step 4
  const [selectedTraits, setSelectedTraits] = useState<string[]>([]);
  const [selectedCatchphrases, setSelectedCatchphrases] = useState<string[]>([]);

  // Step 5
  const [scriptScenes, setScriptScenes] = useState<ScriptScene[]>([]);
  const [jobId, setJobId] = useState<string | null>(null);
  const [generatingScript, setGeneratingScript] = useState(false);

  // Step 6
  const [pipeline, setPipeline] = useState<Pipeline>("veo3");
  const [aspectRatio, setAspectRatio] = useState<"16:9" | "9:16">("16:9");
  const [approved, setApproved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [imageDimensions, setImageDimensions] = useState<Record<string, "16:9" | "9:16">>({});

  const { data: profiles = [] } = useQuery({
    queryKey: ["profiles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*, schools(*)")
        .is("deleted_at", null)
        .order("name");
      if (error) throw error;
      return (data ?? []).map((p: any) => ({ ...p, school: p.schools })) as Profile[];
    },
  });

  // Detect image dimensions when profile changes
  useEffect(() => {
    if (!selectedProfile || !selectedProfile.initial_images?.length) {
      setImageDimensions({});
      return;
    }
    const dims: Record<string, "16:9" | "9:16"> = {};
    let loaded = 0;
    const total = selectedProfile.initial_images.length;
    selectedProfile.initial_images.forEach((path) => {
      const img = new window.Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        console.log(`[img-dim] ${path}: ${w}x${h}`);
        if (w === 0 || h === 0) {
          dims[path] = "16:9"; // fallback if dimensions unreadable
        } else {
          dims[path] = w >= h ? "16:9" : "9:16";
        }
        loaded++;
        if (loaded === total) setImageDimensions({ ...dims });
      };
      img.onerror = () => {
        console.warn(`[img-dim] Failed to load: ${path}`);
        dims[path] = "16:9";
        loaded++;
        if (loaded === total) setImageDimensions({ ...dims });
      };
      img.src = supabase.storage.from("characters").getPublicUrl(path).data.publicUrl;
    });
  }, [selectedProfile]);

  useEffect(() => {
    if (selectedProfileId) {
      const p = profiles.find((x) => x.id === selectedProfileId);
      if (p) {
        setSelectedProfile(p);
        setSelectedTraits([...p.personality_traits]);
        setSelectedCatchphrases([...p.catchphrases]);
        setSelectedImagePath(p.preview_image_path ?? p.initial_images[0] ?? null);
      }
    }
  }, [selectedProfileId, profiles]);

  const fetchStories = async () => {
    if (!selectedProfile) return;
    setFetchingStories(true);
    try {
      toast.info("Searching Reddit for stories...");
      const { data, error } = await supabase.functions.invoke("reddit-stories", {
        body: {
          profile_id: selectedProfile.id,
          school_name: selectedProfile.school?.name ?? schoolOverride,
        },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      setStories(data.stories ?? []);
      const count = (data.stories ?? []).length;
      if (count > 0) {
        toast.success(`Found ${count} stories from Reddit`);
      } else {
        toast.warning(data.message || "No stories found. Try a custom topic instead.");
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to fetch stories");
    } finally {
      setFetchingStories(false);
    }
  };

  const fetchStoryIdeas = async () => {
    if (!selectedProfile) return;
    setFetchingStories(true);
    try {
      toast.info("Searching tweets, news, Reddit, ESPN, and Bluesky...");
      const { data, error } = await supabase.functions.invoke("story-ideas", {
        body: { profile_id: selectedProfile.id },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      setStories(data.stories ?? []);
      const count = (data.stories ?? []).length;
      if (count > 0) {
        toast.success(`Found ${count} story ideas from multiple sources`);
      } else {
        toast.warning("No stories found. Try Reddit search or a custom topic.");
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to fetch story ideas");
    } finally {
      setFetchingStories(false);
    }
  };

  const fetchRedditPost = async () => {
    if (!selectedProfile || !redditLinkUrl.trim()) return;
    if (!/reddit\.com|redd\.it/i.test(redditLinkUrl)) {
      toast.error("Please enter a valid Reddit URL");
      return;
    }
    setFetchingRedditPost(true);
    try {
      toast.info("Scraping Reddit post...");
      const { data, error } = await supabase.functions.invoke("reddit-post", {
        body: {
          post_url: redditLinkUrl.trim(),
          profile_id: selectedProfile.id,
          school_id: selectedProfile.school_id,
        },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      const story = data.story;
      if (story) {
        setStories((prev) => [story, ...prev]);
        setSelectedStoryId(story.id);
        setCustomTopic(story.title);
        toast.success("Story created from Reddit post");
        setRedditLinkOpen(false);
        setRedditLinkUrl("");
      } else {
        toast.warning("Could not extract a story from that post.");
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to fetch Reddit post");
    } finally {
      setFetchingRedditPost(false);
    }
  };

  const fetchEvergreenIdeas = async () => {
    if (!selectedProfile) return;
    setFetchingEvergreen(true);
    try {
      toast.info("Generating evergreen content ideas...");
      // First check for existing unused ideas
      const { data: existingIdeas } = await supabase
        .from("evergreen_ideas")
        .select("*")
        .eq("profile_id", selectedProfile.id)
        .eq("used", false)
        .order("created_at", { ascending: false })
        .limit(10);

      if (existingIdeas && existingIdeas.length >= 3) {
        setEvergreenIdeas(existingIdeas);
        toast.success(`Found ${existingIdeas.length} evergreen ideas`);
      } else {
        // Generate new ideas
        const { data, error } = await supabase.functions.invoke("generate-evergreen-ideas", {
          body: { profile_id: selectedProfile.id, count: 5 },
        });
        if (error) throw error;
        if (data.error) throw new Error(data.error);
        setEvergreenIdeas(data.ideas ?? []);
        const count = (data.ideas ?? []).length;
        if (count > 0) {
          toast.success(`Generated ${count} evergreen content ideas`);
        } else {
          toast.warning("Could not generate ideas. Try again or use a different content source.");
        }
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to generate evergreen ideas");
    } finally {
      setFetchingEvergreen(false);
    }
  };

  const selectEvergreenIdea = async (idea: EvergreenIdea) => {
    // Convert evergreen idea into a story-like selection
    setCustomTopic(idea.title);
    setSelectedStoryId(null); // Evergreen ideas don't have a story_id

    // Mark idea as used
    await supabase
      .from("evergreen_ideas")
      .update({ used: true, used_at: new Date().toISOString() })
      .eq("id", idea.id);

    // Also insert into stories table so create-script-plan can use the raw data
    const { data: storyData } = await supabase
      .from("stories")
      .insert({
        school_id: idea.school_id,
        profile_id: idea.profile_id,
        title: idea.title,
        url: null,
        source: "evergreen",
        category: idea.emotional_tone,
        score: idea.score,
        raw: {
          summary: idea.summary,
          emotional_tone: idea.emotional_tone,
          event_type: "evergreen",
          key_facts: (idea.raw as any)?.key_facts ?? [],
          scene_plan_hint: (idea.raw as any)?.scene_plan_hint ?? "",
          formula_name: (idea.raw as any)?.formula_name ?? "",
          narrative_angle: idea.summary,
        },
      })
      .select()
      .single();

    if (storyData) {
      setStories((prev) => [storyData, ...prev]);
      setSelectedStoryId(storyData.id);
    }

    toast.success(`Selected: ${idea.title}`);
  };

  const generateScript = async () => {
    if (!selectedProfile) return;
    setGeneratingScript(true);
    try {
      const { data, error } = await supabase.functions.invoke("create-script-plan", {
        body: {
          profile_id: selectedProfile.id,
          school_id: selectedProfile.school_id,
          story_id: selectedStoryId,
          topic: customTopic || stories.find((s) => s.id === selectedStoryId)?.title || "General content",
          traits: selectedTraits,
          catchphrases: selectedCatchphrases,
        },
      });
      if (error) throw error;
      setScriptScenes(data.script_json ?? []);
      setJobId(data.job_id);
      toast.success("Script generated");
    } catch (e: any) {
      toast.error(e.message || "Failed to generate script");
    } finally {
      setGeneratingScript(false);
    }
  };

  const updateScene = (index: number, field: keyof ScriptScene, value: unknown) => {
    const updated = [...scriptScenes];
    (updated[index] as any)[field] = value;
    setScriptScenes(updated);
  };

  const deleteScene = (index: number) => {
    const updated = scriptScenes.filter((_, i) => i !== index).map((s, i) => ({ ...s, sceneNumber: i + 1 }));
    setScriptScenes(updated);
    toast.success(`Scene deleted. ${updated.length} scenes remaining.`);
  };

  const handleApproveAndGenerate = async () => {
    if (!jobId) return;
    setSubmitting(true);
    try {
      const { error } = await supabase.functions.invoke("enqueue-generation", {
        body: {
          job_id: jobId,
          pipeline,
          script_json: scriptScenes,
          aspect_ratio: aspectRatio,
          traits: selectedTraits,
          catchphrases: selectedCatchphrases,
          selected_image_path: selectedImagePath,
        },
      });
      if (error) throw error;
      toast.success("Job queued!");
      navigate(`/jobs/${jobId}`);
    } catch (e: any) {
      toast.error(e.message || "Failed to enqueue");
    } finally {
      setSubmitting(false);
    }
  };

  const totalDuration = scriptScenes.reduce((sum, s) => sum + (s.duration || 0), 0);

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Create Video</h1>
        <p className="text-muted-foreground mt-1">Step {step + 1} of {STEPS.length}: {STEPS[step]}</p>
      </div>

      <div className="flex gap-1">
        {STEPS.map((_, i) => (
          <div key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= step ? "bg-primary" : "bg-muted"}`} />
        ))}
      </div>

      <Card>
        <CardContent className="pt-6 space-y-4">
          {step === 0 && (
            <>
              <Label className="text-base font-semibold">Select a Character</Label>
              <div className="grid gap-3 sm:grid-cols-2">
                {profiles.map((p) => (
                  <Card
                    key={p.id}
                    className={`cursor-pointer transition-all p-4 ${selectedProfileId === p.id ? "ring-2 ring-primary" : "hover:border-primary/50"}`}
                    onClick={() => setSelectedProfileId(p.id)}
                  >
                    <div className="flex items-center gap-3">
                      {(p.preview_image_path || p.initial_images?.[0]) && (
                        <img
                          src={supabase.storage.from("characters").getPublicUrl(p.preview_image_path || p.initial_images[0]).data.publicUrl}
                          alt={p.name}
                          className="h-10 w-10 rounded-md object-cover"
                        />
                      )}
                      {selectedProfileId === p.id && <Check className="h-4 w-4 text-primary" />}
                      <div>
                        <p className="font-medium">{p.name}</p>
                        {p.school && <p className="text-xs text-muted-foreground">{p.school.name}</p>}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
              {profiles.length === 0 && (
                <p className="text-muted-foreground text-center py-4">No characters yet. Create one first.</p>
              )}

              {selectedProfile && selectedProfile.initial_images.length > 0 && (
                <div className="space-y-2 pt-2">
                  <Label className="text-sm font-medium">Choose base image for this video</Label>
                  <div className="grid grid-cols-4 gap-2">
                    {selectedProfile.initial_images.map((path, i) => {
                      const ratio = imageDimensions[path];
                      return (
                        <div key={i} className="relative">
                          <img
                            src={supabase.storage.from("characters").getPublicUrl(path).data.publicUrl}
                            alt={`Option ${i + 1}`}
                            className={`rounded-lg object-cover aspect-square w-full cursor-pointer border-2 transition-colors ${selectedImagePath === path ? "border-primary ring-2 ring-primary/30" : "border-transparent hover:border-primary/50"}`}
                            onClick={() => {
                              setSelectedImagePath(path);
                              if (ratio) setAspectRatio(ratio);
                            }}
                          />
                          {ratio && (
                            <Badge variant="secondary" className="absolute top-1 right-1 text-[10px] px-1.5 py-0">
                              {ratio}
                            </Badge>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {step === 1 && selectedProfile && (
            <>
              <div className="space-y-2">
                <Label>Linked School</Label>
                <p className="text-sm">{selectedProfile.school?.name ?? "No school linked"}</p>
              </div>
              <div className="space-y-2">
                <Label>Override School Name (optional)</Label>
                <Input value={schoolOverride} onChange={(e) => setSchoolOverride(e.target.value)} placeholder="Leave empty to use linked school" />
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="flex gap-2">
                <Button onClick={fetchStoryIdeas} disabled={fetchingStories}>
                  {fetchingStories ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                  Video Ideas
                </Button>
                <Button variant="outline" onClick={fetchStories} disabled={fetchingStories}>
                  {fetchingStories ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                  Find Stories on Reddit
                </Button>
                <Button variant="outline" onClick={() => setRedditLinkOpen(true)}>
                  <Link className="mr-2 h-4 w-4" />
                  Paste Reddit Link
                </Button>
                <Button variant="secondary" onClick={fetchEvergreenIdeas} disabled={fetchingEvergreen}>
                  {fetchingEvergreen ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                  Evergreen Ideas
                </Button>
              </div>
              {stories.length > 0 && (
                <div className="space-y-2">
                  {stories.map((story) => {
                    const raw = story.raw as any;
                    const eventType = raw?.event_type;
                    const emotionalTone = raw?.emotional_tone;

                    const eventBadge: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
                      game_result: { label: "Game Result", variant: "default" },
                      recruiting: { label: "Recruiting", variant: "secondary" },
                      transfer_portal: { label: "Transfer Portal", variant: "secondary" },
                      coaching: { label: "Coaching", variant: "outline" },
                      rivalry: { label: "Rivalry", variant: "destructive" },
                      rankings: { label: "Rankings", variant: "default" },
                      injury: { label: "Injury", variant: "outline" },
                      milestone: { label: "Milestone", variant: "default" },
                      other: { label: "Other", variant: "outline" },
                      // Legacy reddit-stories types
                      recent_result: { label: "Recent Result", variant: "default" },
                      upcoming_event: { label: "Upcoming", variant: "secondary" },
                      breaking_news: { label: "Breaking", variant: "destructive" },
                      rumor: { label: "Rumor", variant: "outline" },
                    };

                    const badge = eventType ? eventBadge[eventType] : null;

                    return (
                      <Card
                        key={story.id}
                        className={`cursor-pointer p-3 transition-all ${selectedStoryId === story.id ? "ring-2 ring-primary" : "hover:border-primary/50"}`}
                        onClick={() => { setSelectedStoryId(story.id); setCustomTopic(story.title); }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm">{story.title}</p>
                            {raw?.summary && (
                              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{raw.summary}</p>
                            )}
                            <div className="flex items-center gap-2 mt-1.5">
                              {badge && <Badge variant={badge.variant} className="text-xs">{badge.label}</Badge>}
                              {emotionalTone && <span className="text-xs text-muted-foreground capitalize">{emotionalTone}</span>}
                              {story.source === "reddit" && <span className="text-xs text-muted-foreground">via Reddit</span>}
                              {story.source === "multi" && <span className="text-xs text-muted-foreground">via Multiple Sources</span>}
                            </div>
                          </div>
                          <Badge variant="outline" className="shrink-0">Score: {story.score}</Badge>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
              {evergreenIdeas.length > 0 && (
                <div className="space-y-2">
                  <Label className="text-sm font-semibold flex items-center gap-2">
                    <Sparkles className="h-4 w-4" />
                    Evergreen Content Ideas
                  </Label>
                  {evergreenIdeas.map((idea) => {
                    const raw = idea.raw as any;
                    const formulaName = raw?.formula_name;
                    return (
                      <Card
                        key={idea.id}
                        className="cursor-pointer p-3 transition-all hover:border-primary/50"
                        onClick={() => selectEvergreenIdea(idea)}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm">{idea.title}</p>
                            <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{idea.summary}</p>
                            <div className="flex items-center gap-2 mt-1.5">
                              {formulaName && (
                                <Badge variant="secondary" className="text-xs">
                                  <Sparkles className="mr-1 h-3 w-3" />
                                  {formulaName}
                                </Badge>
                              )}
                              <span className="text-xs text-muted-foreground capitalize">{idea.emotional_tone}</span>
                              <span className="text-xs text-muted-foreground">Evergreen</span>
                            </div>
                          </div>
                          <Badge variant="outline" className="shrink-0">Score: {idea.score}</Badge>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
              <div className="space-y-2">
                <Label>Or enter a custom topic</Label>
                <Input value={customTopic} onChange={(e) => setCustomTopic(e.target.value)} placeholder="Custom topic…" />
              </div>
              <Dialog open={redditLinkOpen} onOpenChange={setRedditLinkOpen}>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Paste Reddit Link</DialogTitle>
                    <DialogDescription>
                      Paste a Reddit post URL to generate a story from that thread
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4">
                    <Input
                      value={redditLinkUrl}
                      onChange={(e) => setRedditLinkUrl(e.target.value)}
                      placeholder="https://www.reddit.com/r/.../comments/..."
                      disabled={fetchingRedditPost}
                    />
                    <Button
                      onClick={fetchRedditPost}
                      disabled={fetchingRedditPost || !redditLinkUrl.trim()}
                      className="w-full"
                    >
                      {fetchingRedditPost ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Scraping post...
                        </>
                      ) : (
                        "Fetch"
                      )}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </>
          )}

          {step === 3 && selectedProfile && (
            <>
              <Label className="text-base font-semibold">Traits & Catchphrases</Label>
              <p className="text-sm text-muted-foreground">Select which traits and catchphrases to include in this video's script.</p>
              
              <div className="space-y-2">
                <Label className="text-sm">Personality Traits</Label>
                {selectedProfile.personality_traits.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {selectedProfile.personality_traits.map((trait) => {
                      const active = selectedTraits.includes(trait);
                      return (
                        <button
                          key={trait}
                          type="button"
                          onClick={() =>
                            setSelectedTraits((prev) =>
                              active ? prev.filter((t) => t !== trait) : [...prev, trait]
                            )
                          }
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? "bg-primary text-primary-foreground border-transparent"
                              : "bg-muted text-muted-foreground border-border opacity-60"
                          }`}
                        >
                          {active && <Check className="mr-1 h-3 w-3" />}
                          {trait}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground italic">No traits defined for this character.</p>
                )}
              </div>

              <div className="space-y-2">
                <Label className="text-sm">Catchphrases</Label>
                {selectedProfile.catchphrases.length > 0 ? (
                  <div className="space-y-1">
                    {selectedProfile.catchphrases.map((phrase, i) => {
                      const active = selectedCatchphrases.includes(phrase);
                      return (
                        <label
                          key={i}
                          className={`flex items-center gap-3 text-sm rounded-md px-3 py-2 cursor-pointer transition-colors ${
                            active ? "bg-muted" : "bg-muted/40 opacity-60"
                          }`}
                        >
                          <Checkbox
                            checked={active}
                            onCheckedChange={() =>
                              setSelectedCatchphrases((prev) =>
                                active ? prev.filter((c) => c !== phrase) : [...prev, phrase]
                              )
                            }
                          />
                          "{phrase}"
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground italic">No catchphrases defined for this character.</p>
                )}
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <div className="flex items-center justify-between">
                <Label className="text-base font-semibold">Script</Label>
                <Button onClick={generateScript} disabled={generatingScript}>
                  {generatingScript ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  {scriptScenes.length > 0 ? "Regenerate" : "Generate Script"}
                </Button>
              </div>
              {scriptScenes.length > 0 && (
                <>
                  <p className="text-sm text-muted-foreground">Total duration: ~{totalDuration}s • {scriptScenes.length} scenes</p>
                  {scriptScenes.map((scene, i) => (
                    <Card key={i} className="p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-sm">Scene {scene.sceneNumber}: {scene.name}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">{scene.duration}s</span>
                          {scriptScenes.length > 1 && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                              onClick={() => deleteScene(i)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Scene type toggle */}
                      <div className="space-y-2">
                        <Label className="text-xs">Scene Type</Label>
                        {i === 0 ? (
                          <p className="text-xs text-muted-foreground">Fresh start (first scene)</p>
                        ) : (
                          <Select
                            value={scene.sceneType || "extend"}
                            onValueChange={(val) => updateScene(i, "sceneType", val)}
                          >
                            <SelectTrigger className="text-sm h-9">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="extend">Extend previous scene</SelectItem>
                              <SelectItem value="fresh_start">Fresh start (new character/image)</SelectItem>
                            </SelectContent>
                          </Select>
                        )}
                      </div>

                      {/* Profile & image pickers for fresh_start scenes (not scene 1) */}
                      {i > 0 && scene.sceneType === "fresh_start" && (
                        <div className="space-y-3 p-3 bg-muted/50 rounded-md">
                          <div className="space-y-1">
                            <Label className="text-xs">Character Profile</Label>
                            <Select
                              value={scene.profileId || ""}
                              onValueChange={(val) => updateScene(i, "profileId", val)}
                            >
                              <SelectTrigger className="text-sm h-9">
                                <SelectValue placeholder="Select character..." />
                              </SelectTrigger>
                              <SelectContent>
                                {profiles.map((p) => (
                                  <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Image picker from selected profile */}
                          {scene.profileId && (() => {
                            const freshProfile = profiles.find((p) => p.id === scene.profileId);
                            const images = freshProfile?.initial_images ?? [];
                            if (images.length === 0) return null;
                            return (
                              <div className="space-y-1">
                                <Label className="text-xs">Base Image</Label>
                                <div className="grid grid-cols-3 gap-2">
                                  {images.map((img, imgIdx) => (
                                    <button
                                      key={imgIdx}
                                      type="button"
                                      className={`rounded-md overflow-hidden border-2 ${
                                        scene.imagePath === img ? "border-primary" : "border-transparent"
                                      }`}
                                      onClick={() => updateScene(i, "imagePath", img)}
                                    >
                                      <img
                                        src={supabase.storage.from("characters").getPublicUrl(img).data.publicUrl}
                                        alt={`Option ${imgIdx + 1}`}
                                        className="w-full aspect-square object-cover"
                                      />
                                    </button>
                                  ))}
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      )}

                      <div className="space-y-2">
                        <Label className="text-xs">Dialogue</Label>
                        <Textarea
                          value={scene.dialogue}
                          onChange={(e) => updateScene(i, "dialogue", e.target.value)}
                          rows={3}
                          className="text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Emotion</Label>
                        <Input value={scene.emotion} onChange={(e) => updateScene(i, "emotion", e.target.value)} className="text-sm" />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs">Timeline — click a word to add an action</Label>
                        <SceneTimeline
                          dialogue={scene.dialogue}
                          wordActions={scene.wordActions ?? []}
                          onWordActionsChange={(actions) => {
                            const updated = [...scriptScenes];
                            updated[i] = { ...updated[i], wordActions: actions };
                            setScriptScenes(updated);
                          }}
                        />
                      </div>
                    </Card>
                  ))}
                </>
              )}
              {scriptScenes.length === 0 && !generatingScript && (
                <p className="text-muted-foreground text-center py-8">Click "Generate Script" to create your scene plan.</p>
              )}
            </>
          )}

          {step === 5 && (
            <>
              {selectedImagePath && imageDimensions[selectedImagePath] && imageDimensions[selectedImagePath] !== aspectRatio && (
                <Alert variant="destructive" className="border-destructive/50">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    The selected base image is <strong>{imageDimensions[selectedImagePath]}</strong> but the video aspect ratio is set to <strong>{aspectRatio}</strong>. This mismatch may affect output quality.
                  </AlertDescription>
                </Alert>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Pipeline</Label>
                  <Select value={pipeline} onValueChange={(v) => setPipeline(v as Pipeline)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="veo3">Veo3</SelectItem>
                      <SelectItem value="elevenlabs_ltx2">ElevenLabs + LTX2</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Aspect Ratio</Label>
                  <Select value={aspectRatio} onValueChange={(v) => setAspectRatio(v as "16:9" | "9:16")}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="16:9">16:9 (Landscape)</SelectItem>
                      <SelectItem value="9:16">9:16 (Portrait)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="rounded-lg bg-muted p-4 space-y-2 text-sm">
                <p><strong>Character:</strong> {selectedProfile?.name}</p>
                <p><strong>Topic:</strong> {customTopic || "—"}</p>
                <p><strong>Scenes:</strong> {scriptScenes.length}</p>
                <p><strong>Duration:</strong> ~{totalDuration}s</p>
                <p><strong>Pipeline:</strong> {pipeline === "elevenlabs_ltx2" ? "ElevenLabs + LTX2" : "Veo3"}</p>
                <p><strong>Aspect Ratio:</strong> {aspectRatio}</p>
              </div>

              {/* Debug: Prompt Preview */}
              {scriptScenes.length > 0 && selectedProfile && (
                <Collapsible>
                  <CollapsibleTrigger asChild>
                    <Button variant="outline" size="sm" className="w-full gap-2">
                      <Code className="h-4 w-4" />
                      🐛 Debug: View API Prompts
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="mt-3 space-y-4">
                    {scriptScenes.map((scene, i) => {
                      const traits = selectedTraits;
                      const charSoul = selectedProfile.char_soul_md ?? "";
                      const totalScenes = scriptScenes.length;
                      const position = i === 0 ? "opening" : i === totalScenes - 1 ? "closing" : "middle";

                      // Parse char_soul_md
                      const profileIdMatch = charSoul.match(/profile_id:\s*(.+)/i);
                      const slug = profileIdMatch ? profileIdMatch[1].trim() : (selectedProfile.slug || "");
                      const whoMatch = charSoul.match(/##\s*Who\s+He\s+Is[^\n]*\n([\s\S]*?)(?=\n##|\n---|$)/i);
                      const characterIdentity: string[] = [];
                      if (whoMatch) {
                        for (const line of whoMatch[1].split("\n")) {
                          const trimmed = line.replace(/^[\s]*[•\-\*]\s*/, "").trim();
                          if (trimmed) characterIdentity.push(trimmed);
                        }
                      }

                      const parts: string[] = [];
                      parts.push("[CHARACTER IDENTITY]");
                      if (slug) parts.push(`profile_id: ${slug}`);
                      if (traits.length) {
                        parts.push("");
                        parts.push("personality_traits:");
                        for (const t of traits) parts.push(`• ${t}`);
                      }
                      if (characterIdentity.length) {
                        parts.push("");
                        parts.push("character_identity:");
                        for (const c of characterIdentity) parts.push(`• ${c}`);
                      }

                      parts.push("");
                      parts.push("[SCENE SCOPE]");
                      parts.push("");
                      parts.push(`This is scene ${i + 1} in a video that will contain a total of ${totalScenes} scenes. Each subsequent scene from the initial scene will (or already has been) extended from the initial scene using the "extend" functionality of the veo3-fast API. Ensure you are matching all elements of the character and previous scene, such as their look, voice, and setting, to create a consistent character and scene setting across all scenes in this video.`);

                      parts.push("");
                      parts.push("[VISUAL CONTINUITY — CRITICAL]");
                      if (i === 0) {
                        parts.push("This is the starting scene. Establish the character's face, clothing, body type, accessories, and all visual details exactly as described above. All subsequent scenes are extensions of this scene and must maintain these exact visual details without any changes.");
                      } else {
                        parts.push("This is part of an extended scene sequence. Do NOT change the character from the setting established in the initial starting scene. The character's face, clothing, body type, accessories, and all visual details must remain EXACTLY the same as the previous scene. Only adjust pose, expression, and camera angle as needed.");
                      }

                      parts.push("");
                      parts.push("[SCENE CONTEXT]");
                      parts.push(`Scene ${i + 1} of ${totalScenes} — ${position}`);
                      parts.push(`Emotion: ${scene.emotion || "neutral"}`);
                      parts.push(`Action: ${scene.action || "speaking"}`);

                      const dialogue = scene.dialogue || "";
                      if (dialogue) {
                        parts.push("");
                        parts.push("[DIALOGUE — character speaks these exact words]");
                        parts.push(`Voice_line: "${dialogue}"`);
                      }
                      const prompt = parts.join("\n");

                      return (
                        <div key={i} className="space-y-1">
                          <Label className="text-xs font-semibold">Scene {i + 1}: {scene.name}</Label>
                          <pre className="whitespace-pre-wrap text-xs bg-background border rounded-md p-3 max-h-60 overflow-y-auto font-mono">{prompt}</pre>
                        </div>
                      );
                    })}
                  </CollapsibleContent>
                </Collapsible>
              )}

              <div className="flex items-center gap-2">
                <Checkbox checked={approved} onCheckedChange={(v) => setApproved(!!v)} id="approve" />
                <Label htmlFor="approve" className="text-sm">I approve this script and am ready to generate</Label>
              </div>
              <Button onClick={handleApproveAndGenerate} disabled={!approved || submitting || !jobId} className="w-full">
                {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Approve & Generate
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-between">
        <Button variant="outline" onClick={() => setStep(step - 1)} disabled={step === 0}>
          <ChevronLeft className="mr-1 h-4 w-4" /> Back
        </Button>
        {step < STEPS.length - 1 && (
          <Button onClick={() => setStep(step + 1)} disabled={step === 0 && !selectedProfileId}>
            Next <ChevronRight className="ml-1 h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
