import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Users, Plus, Trash2, Copy, ArrowRight, Upload, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { Profile } from "@/types/database";

// Add seed image mappings here when you have character images to upload.
// Format: { fileName: "image.jpg", storagePath: "profile-uuid/base-images/image.jpg" }
const SEED_MAPPINGS: { fileName: string; storagePath: string }[] = [];

export default function Characters() {
  const queryClient = useQueryClient();
  const [seeding, setSeeding] = useState(false);

  const handleSeedImages = async () => {
    setSeeding(true);
    let failed = 0;
    try {
      for (const m of SEED_MAPPINGS) {
        const res = await fetch(`/seed-images/${m.fileName}`);
        if (!res.ok || !res.headers.get("content-type")?.startsWith("image")) {
          failed++;
          continue;
        }
        const blob = await res.blob();
        // Convert to base64 and send to edge function (uses service role key, bypasses RLS)
        const reader = new FileReader();
        const base64 = await new Promise<string>((resolve, reject) => {
          reader.onloadend = () => resolve((reader.result as string).split(",")[1]);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        const { error } = await supabase.functions.invoke("upload-seed-image", {
          body: { base64, storagePath: m.storagePath, contentType: "image/jpeg" },
        });
        if (error) failed++;
      }
      if (failed > 0) {
        toast.error(`${failed} image(s) failed to upload`);
      } else {
        toast.success("Seed images uploaded successfully!");
        queryClient.invalidateQueries({ queryKey: ["profiles"] });
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to seed images");
    } finally {
      setSeeding(false);
    }
  };

  const { data: profiles = [], isLoading } = useQuery({
    queryKey: ["profiles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*, schools(*), profile_assets(*)")
        .is("deleted_at", null)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((p: any) => ({
        ...p,
        school: p.schools,
        assets: p.profile_assets ?? [],
      })) as (Profile & { assets: { storage_path: string; setting: string }[] })[];
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("profiles")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profiles"] });
      toast.success("Character archived");
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: async (profile: Profile) => {
      const { school, id, created_at, deleted_at, ...rest } = profile;
      const { error } = await supabase
        .from("profiles")
        .insert({ ...rest, name: `${rest.name} (Copy)` } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profiles"] });
      toast.success("Character duplicated");
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Characters</h1>
          <p className="text-muted-foreground mt-1">Your character profiles</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleSeedImages} disabled={seeding}>
            {seeding ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
            Seed Images
          </Button>
          <Button asChild>
            <Link to="/characters/new">
              <Plus className="mr-2 h-4 w-4" />
              New Character
            </Link>
          </Button>
        </div>
      </div>

      {isLoading ? (
        <p className="text-muted-foreground text-center py-12">Loading…</p>
      ) : profiles.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Users className="h-16 w-16 text-muted-foreground/30 mb-4" />
          <p className="text-muted-foreground mb-4">No characters yet</p>
          <Button asChild>
            <Link to="/characters/new">Create your first character</Link>
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {profiles.map((profile) => (
            <Card key={profile.id} className="group relative overflow-hidden">
              <CardContent className="p-0 space-y-0">
                {(() => {
                  const asset = (profile as any).assets?.[0];
                  const imgUrl = asset
                    ? supabase.storage.from("characters").getPublicUrl(asset.storage_path).data.publicUrl
                    : profile.preview_image_path
                      ? supabase.storage.from("characters").getPublicUrl(profile.preview_image_path).data.publicUrl
                      : null;
                  return imgUrl ? (
                    <div className="w-full aspect-[4/3] bg-muted overflow-hidden">
                      <img src={imgUrl} alt={profile.name} className="h-full w-full object-cover" style={{ objectPosition: 'center 25%' }} />
                    </div>
                  ) : (
                    <div className="w-full aspect-[4/3] bg-muted flex items-center justify-center">
                      <Users className="h-10 w-10 text-muted-foreground/30" />
                    </div>
                  );
                })()}
                <div className="p-5 space-y-3">
                  <div>
                    <h3 className="font-semibold text-lg">{profile.name}</h3>
                    {profile.school && (
                      <p className="text-sm text-muted-foreground">{profile.school.name}</p>
                    )}
                  </div>
                <p className="text-xs text-muted-foreground">
                  {(profile.personality_traits ?? []).length} traits · {(profile.catchphrases ?? []).length} catchphrases
                </p>
                <div className="flex gap-2 pt-1">
                  <Button size="sm" variant="default" asChild className="flex-1">
                    <Link to={`/create?profile=${profile.id}`}>
                      <ArrowRight className="mr-1 h-3 w-3" />
                      Use
                    </Link>
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <Link to={`/characters/${profile.id}`}>Edit</Link>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => duplicateMutation.mutate(profile)}
                  >
                    <Copy className="h-3 w-3" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => deleteMutation.mutate(profile.id)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
