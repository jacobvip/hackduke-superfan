import { useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { useState, useEffect, useRef } from "react";
import { SEED_IMAGES } from "@/lib/seedImages";
import { Save, Plus, Trash2, ChevronDown, Upload, Loader2, Star, Sparkles } from "lucide-react";
import TagInput from "@/components/TagInput";
import PhraseInput from "@/components/PhraseInput";
import VoiceSelector from "@/components/VoiceSelector";
import type { Profile, VariableField } from "@/types/database";

export default function CharacterDetail() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const { data: profile, isLoading } = useQuery({
    queryKey: ["profile", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*, schools(*)")
        .eq("id", id!)
        .single();
      if (error) throw error;
      return { ...data, school: (data as any).schools } as unknown as Profile;
    },
    enabled: !!id,
  });

  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const checkAdmin = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("user_roles")
        .select("is_admin")
        .eq("user_id", user.id)
        .single();
      setIsAdmin(data?.is_admin || false);
    };
    checkAdmin();
  }, []);

  const [charSoulMd, setCharSoulMd] = useState("");
  const [sceneRulesMd, setSceneRulesMd] = useState("");
  const [workflowMd, setWorkflowMd] = useState("");
  const [variables, setVariables] = useState<VariableField[]>([]);
  const [personalityTraits, setPersonalityTraits] = useState<string[]>([]);
  const [catchphrases, setCatchphrases] = useState<string[]>([]);

  useEffect(() => {
    if (profile) {
      setCharSoulMd(profile.char_soul_md);
      setSceneRulesMd(profile.scene_rules_md);
      setWorkflowMd(profile.workflow_md);
      setVariables(profile.variables_schema);
      setPersonalityTraits(profile.personality_traits ?? []);
      setCatchphrases(profile.catchphrases ?? []);
    }
  }, [profile]);

  const saveMutation = useMutation({
    mutationFn: async (updates: Partial<Profile>) => {
      const { error } = await supabase
        .from("profiles")
        .update(updates as any)
        .eq("id", id!);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profile", id] });
      toast.success("Saved");
    },
    onError: (e: any) => toast.error(e.message),
  });

  const addVariable = () => {
    setVariables([...variables, { key: "", type: "text", label: "", default: "", helpText: "", affects: "" }]);
  };

  const updateVariable = (index: number, field: string, value: unknown) => {
    const updated = [...variables];
    (updated[index] as any)[field] = value;
    setVariables(updated);
  };

  const removeVariable = (index: number) => {
    setVariables(variables.filter((_, i) => i !== index));
  };

  if (isLoading) return <p className="text-muted-foreground py-12 text-center">Loading…</p>;
  if (!profile) return <p className="text-destructive py-12 text-center">Character not found</p>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{profile.name}</h1>
        <div className="flex items-center gap-2 mt-1">
          {profile.slug && <Badge variant="secondary" className="text-xs font-mono">{profile.slug}</Badge>}
          {profile.school && <span className="text-muted-foreground">{profile.school.name}</span>}
        </div>
      </div>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="traits">Traits & Config</TabsTrigger>
          <TabsTrigger value="md">MD Files</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Info</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p><strong>Created:</strong> {new Date(profile.created_at).toLocaleDateString()}</p>
              <p><strong>School:</strong> {profile.school?.name ?? "None"}</p>
              <p><strong>Slug:</strong> {profile.slug ?? "—"}</p>
              <p><strong>Variables:</strong> {profile.variables_schema.length}</p>
              <p><strong>Traits:</strong> {(profile.personality_traits ?? []).length}</p>
              <p><strong>Catchphrases:</strong> {(profile.catchphrases ?? []).length}</p>
            </CardContent>
          </Card>

          <ImageManager profile={profile} onUpdate={() => queryClient.invalidateQueries({ queryKey: ["profile", id] })} />

          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Voice</h3>
            <VoiceSelector
              selectedVoiceId={profile.elevenlabs_voice_id || null}
              selectedVoiceName={profile.elevenlabs_voice_name || null}
              onVoiceSet={async (id, name) => {
                const { error } = await supabase
                  .from("profiles")
                  .update({
                    elevenlabs_voice_id: id,
                    elevenlabs_voice_name: name,
                  } as any)
                  .eq("id", profile.id);
                if (error) {
                  toast.error("Failed to set voice");
                  return;
                }
                toast.success(`Voice set: ${name}`);
                queryClient.invalidateQueries({ queryKey: ["profile", profile.id] });
              }}
              locked={!!profile.elevenlabs_voice_id}
              isAdmin={isAdmin}
              onUnlock={async () => {
                const { error } = await supabase
                  .from("profiles")
                  .update({
                    elevenlabs_voice_id: null,
                    elevenlabs_voice_name: null,
                  } as any)
                  .eq("id", profile.id);
                if (error) {
                  toast.error("Failed to unlock voice");
                  return;
                }
                toast.success("Voice unlocked");
                queryClient.invalidateQueries({ queryKey: ["profile", profile.id] });
              }}
            />
          </div>
        </TabsContent>

        <TabsContent value="traits" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Personality Traits</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <TagInput tags={personalityTraits} onChange={setPersonalityTraits} placeholder="Add a trait…" />
              <Button size="sm" onClick={() => saveMutation.mutate({ personality_traits: personalityTraits as any })}>
                <Save className="h-3 w-3 mr-1" /> Save Traits
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Catchphrases</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <PhraseInput phrases={catchphrases} onChange={setCatchphrases} placeholder="Add a catchphrase…" />
              <Button size="sm" onClick={() => saveMutation.mutate({ catchphrases: catchphrases as any })}>
                <Save className="h-3 w-3 mr-1" /> Save Catchphrases
              </Button>
            </CardContent>
          </Card>

          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" className="w-full justify-between text-muted-foreground">
                Advanced: Variables Schema ({variables.length})
                <ChevronDown className="h-4 w-4" />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-4 pt-2">
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={addVariable}>
                  <Plus className="h-3 w-3 mr-1" /> Add
                </Button>
                <Button size="sm" onClick={() => saveMutation.mutate({ variables_schema: variables as any })}>
                  <Save className="h-3 w-3 mr-1" /> Save
                </Button>
              </div>
              {variables.map((v, i) => (
                <Card key={i} className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Variable {i + 1}</span>
                    <Button size="sm" variant="ghost" onClick={() => removeVariable(i)}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Key</Label>
                      <Input value={v.key} onChange={(e) => updateVariable(i, "key", e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Label</Label>
                      <Input value={v.label} onChange={(e) => updateVariable(i, "label", e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Type</Label>
                      <Select value={v.type} onValueChange={(val) => updateVariable(i, "type", val)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="text">Text</SelectItem>
                          <SelectItem value="enum">Enum</SelectItem>
                          <SelectItem value="slider">Slider</SelectItem>
                          <SelectItem value="bool">Boolean</SelectItem>
                          <SelectItem value="int">Integer</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Default</Label>
                      <Input value={String(v.default ?? "")} onChange={(e) => updateVariable(i, "default", e.target.value)} />
                    </div>
                  </div>
                  {v.type === "enum" && (
                    <div className="space-y-1">
                      <Label className="text-xs">Options (comma-separated)</Label>
                      <Input value={(v.options ?? []).join(", ")} onChange={(e) => updateVariable(i, "options", e.target.value.split(",").map((s) => s.trim()))} />
                    </div>
                  )}
                </Card>
              ))}
            </CollapsibleContent>
          </Collapsible>
        </TabsContent>

        <TabsContent value="md" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Character Soul</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Textarea value={charSoulMd} onChange={(e) => setCharSoulMd(e.target.value)} rows={10} className="font-mono text-sm" />
              <Button size="sm" onClick={() => saveMutation.mutate({ char_soul_md: charSoulMd })}>
                <Save className="h-3 w-3 mr-1" /> Save
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Scene Rules</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Textarea value={sceneRulesMd} onChange={(e) => setSceneRulesMd(e.target.value)} rows={10} className="font-mono text-sm" />
              <Button size="sm" onClick={() => saveMutation.mutate({ scene_rules_md: sceneRulesMd })}>
                <Save className="h-3 w-3 mr-1" /> Save
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Workflow</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Textarea value={workflowMd} onChange={(e) => setWorkflowMd(e.target.value)} rows={10} className="font-mono text-sm" />
              <Button size="sm" onClick={() => saveMutation.mutate({ workflow_md: workflowMd })}>
                <Save className="h-3 w-3 mr-1" /> Save
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ─── Image Manager Component ─── */
function ImageManager({ profile, onUpdate }: { profile: Profile; onUpdate: () => void }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [generatePrompt, setGeneratePrompt] = useState("");
  const [generateAspect, setGenerateAspect] = useState<"16:9" | "9:16">("16:9");
  const [generating, setGenerating] = useState(false);

  const getUrl = (path: string) =>
    supabase.storage.from("characters").getPublicUrl(path).data.publicUrl;

  // Check if this character has seed images that haven't been uploaded yet
  const seedFiles = profile.slug ? SEED_IMAGES[profile.slug] ?? [] : [];
  const existingPaths = profile.initial_images ?? [];
  const hasMissingSeedImages = seedFiles.length > 0 && existingPaths.length < seedFiles.length;

  const handleSyncSeedImages = async () => {
    if (!profile.slug || seedFiles.length === 0) return;
    setSyncing(true);

    try {
      const newPaths: string[] = [];

      for (const filename of seedFiles) {
        const storagePath = `${profile.id}/base-images/${filename}`;
        // Skip if already in initial_images
        if (existingPaths.includes(storagePath)) continue;

        // Fetch from local /seed-images/ folder (accessible in browser)
        const res = await fetch(`/seed-images/${filename}`);
        if (!res.ok) {
          console.warn(`Couldn't fetch /seed-images/${filename}: ${res.status}`);
          continue;
        }
        const blob = await res.blob();

        // Upload to Supabase Storage
        await supabase.storage.from("characters").remove([storagePath]);
        const { error: uploadErr } = await supabase.storage
          .from("characters")
          .upload(storagePath, blob, { contentType: blob.type || "image/jpeg", upsert: true });
        if (uploadErr) {
          console.error(`Upload failed for ${filename}:`, uploadErr.message);
          continue;
        }
        newPaths.push(storagePath);
      }

      if (newPaths.length > 0) {
        const allPaths = [...existingPaths, ...newPaths];
        const updates: any = { initial_images: allPaths };
        // Set first image as preview if none set
        if (!profile.preview_image_path) {
          updates.preview_image_path = allPaths[0];
        }
        const { error } = await supabase
          .from("profiles")
          .update(updates)
          .eq("id", profile.id);
        if (error) throw error;
        toast.success(`Synced ${newPaths.length} seed image(s)`);
        onUpdate();
      } else {
        toast.info("All seed images already synced");
      }
    } catch (err: any) {
      toast.error(err.message || "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);

    try {
      const newPaths: string[] = [];
      for (const file of Array.from(files)) {
        const ext = file.name.split(".").pop() ?? "jpg";
        const storagePath = `${profile.id}/base-images/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from("characters")
          .upload(storagePath, file, { contentType: file.type });
        if (uploadErr) throw uploadErr;
        newPaths.push(storagePath);
      }

      const updatedImages = [...(profile.initial_images ?? []), ...newPaths];
      const updates: any = { initial_images: updatedImages };
      if (!profile.preview_image_path) {
        updates.preview_image_path = updatedImages[0];
      }
      const { error } = await supabase
        .from("profiles")
        .update(updates)
        .eq("id", profile.id);
      if (error) throw error;

      toast.success(`Uploaded ${newPaths.length} image(s)`);
      onUpdate();
    } catch (err: any) {
      toast.error(err.message || "Upload failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSetPreview = async (path: string) => {
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ preview_image_path: path })
        .eq("id", profile.id);
      if (error) throw error;
      toast.success("Preview image updated");
      onUpdate();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleRemove = async (path: string) => {
    try {
      const updatedImages = (profile.initial_images ?? []).filter((p) => p !== path);
      const updates: any = { initial_images: updatedImages };
      if (profile.preview_image_path === path) {
        updates.preview_image_path = updatedImages[0] ?? null;
      }
      const { error } = await supabase
        .from("profiles")
        .update(updates)
        .eq("id", profile.id);
      if (error) throw error;
      toast.success("Image removed");
      onUpdate();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleGenerate = async () => {
    if (!generatePrompt.trim()) {
      toast.error("Please enter a description");
      return;
    }
    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-base-image", {
        body: {
          profile_id: profile.id,
          prompt: generatePrompt.trim(),
          aspect_ratio: generateAspect,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Image generated successfully!");
      setGenerateOpen(false);
      setGeneratePrompt("");
      onUpdate();
    } catch (err: any) {
      toast.error(err.message || "Generation failed");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Base Images</CardTitle>
          <div className="flex gap-2">
            {hasMissingSeedImages && (
              <Button size="sm" variant="outline" onClick={handleSyncSeedImages} disabled={syncing}>
                {syncing ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Upload className="mr-1 h-3 w-3" />}
                Sync Seed Images
              </Button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleUpload}
            />
            <Button size="sm" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
              {uploading ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Upload className="mr-1 h-3 w-3" />}
              Upload Images
            </Button>
            <Button size="sm" variant="outline" onClick={() => setGenerateOpen(true)}>
              <Sparkles className="mr-1 h-3 w-3" />
              Generate Image
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {(profile.initial_images ?? []).length === 0 ? (
          <p className="text-muted-foreground text-sm text-center py-6">
            No images yet. {hasMissingSeedImages ? 'Click "Sync Seed Images" to load pre-configured images, or upload new ones.' : 'Upload some base images for this character.'}
          </p>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
            {(profile.initial_images ?? []).map((path, i) => {
              const isPreview = profile.preview_image_path === path;
              return (
                <div key={i} className="relative group">
                  <img
                    src={getUrl(path)}
                    alt={`Base image ${i + 1}`}
                    className={`rounded-lg object-cover aspect-square w-full border-2 transition-colors ${isPreview ? "border-primary" : "border-transparent"}`}
                  />
                  {isPreview && (
                    <Badge className="absolute top-1 left-1 bg-primary text-primary-foreground text-[10px] px-1.5 py-0.5">
                      <Star className="h-2.5 w-2.5 mr-0.5 fill-current" /> Active
                    </Badge>
                  )}
                  <div className="absolute inset-0 bg-background/60 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center gap-1">
                    {!isPreview && (
                      <Button size="sm" variant="secondary" className="text-xs h-7 px-2" onClick={() => handleSetPreview(path)}>
                        <Star className="h-3 w-3 mr-1" /> Set Active
                      </Button>
                    )}
                    <Button size="sm" variant="destructive" className="text-xs h-7 px-2" onClick={() => handleRemove(path)}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <p className="text-xs text-muted-foreground mt-3">
          The <strong>Active</strong> image is used as the reference when generating videos.
        </p>
      </CardContent>

      <Dialog open={generateOpen} onOpenChange={setGenerateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Generate Base Image</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Describe the new setting / scene</Label>
              <Textarea
                value={generatePrompt}
                onChange={(e) => setGeneratePrompt(e.target.value)}
                placeholder="e.g. Standing at a tailgate BBQ, wearing team jersey, holding tongs over a grill..."
                rows={4}
              />
              <p className="text-xs text-muted-foreground">
                The character's face and identity will be preserved from existing base images. Describe the new setting, clothing, and props.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Aspect Ratio</Label>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant={generateAspect === "16:9" ? "default" : "outline"}
                  onClick={() => setGenerateAspect("16:9")}
                  className="flex-1"
                >
                  16:9 Landscape
                </Button>
                <Button
                  size="sm"
                  variant={generateAspect === "9:16" ? "default" : "outline"}
                  onClick={() => setGenerateAspect("9:16")}
                  className="flex-1"
                >
                  9:16 Portrait
                </Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setGenerateOpen(false)} disabled={generating}>
              Cancel
            </Button>
            <Button onClick={handleGenerate} disabled={generating || !generatePrompt.trim()}>
              {generating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Generating…
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 h-4 w-4" />
                  Generate
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}