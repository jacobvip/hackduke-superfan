import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { Swords, Check, Loader2 } from "lucide-react";
import type { Profile } from "@/types/database";

export default function RapBattle() {
  const navigate = useNavigate();
  const [profileIdA, setProfileIdA] = useState<string | null>(null);
  const [profileIdB, setProfileIdB] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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

  const profileA = profiles.find((p) => p.id === profileIdA) ?? null;
  const profileB = profiles.find((p) => p.id === profileIdB) ?? null;

  const handleStartBattle = async () => {
    if (!profileIdA || !profileIdB) return;
    if (profileIdA === profileIdB) {
      toast.error("Pick two different characters for the battle");
      return;
    }
    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke("enqueue-rap-battle", {
        body: { action: "create_job", profile_id_a: profileIdA, profile_id_b: profileIdB },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Rap battle created! Collecting ammo...");
      // Navigate immediately — the detail page will trigger ammo collection
      navigate(`/rap-battle/${data.job_id}`);
      // Fire ammo collection in the background (don't await — detail page handles status)
      supabase.functions.invoke("collect-rap-battle-ammo", {
        body: { profile_id_a: profileIdA, profile_id_b: profileIdB, job_id: data.job_id },
      }).catch((e: any) => console.error("Ammo collection failed:", e));
    } catch (e: any) {
      toast.error(e.message || "Failed to create rap battle");
    } finally {
      setSubmitting(false);
    }
  };

  const renderProfilePicker = (
    label: string,
    selectedId: string | null,
    onSelect: (id: string) => void,
    disabledId: string | null
  ) => (
    <div className="space-y-3">
      <h3 className="text-base font-semibold">{label}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {profiles.map((p) => {
          const isDisabled = p.id === disabledId;
          const isSelected = p.id === selectedId;
          return (
            <Card
              key={p.id}
              className={`transition-all p-4 ${
                isDisabled
                  ? "opacity-40 cursor-not-allowed"
                  : isSelected
                  ? "ring-2 ring-primary cursor-pointer"
                  : "hover:border-primary/50 cursor-pointer"
              }`}
              onClick={() => !isDisabled && onSelect(p.id)}
            >
              <div className="flex items-center gap-3">
                {(p.preview_image_path || p.initial_images?.[0]) && (
                  <img
                    src={
                      supabase.storage
                        .from("characters")
                        .getPublicUrl(p.preview_image_path || p.initial_images[0]).data.publicUrl
                    }
                    alt={p.name}
                    className="h-10 w-10 rounded-md object-cover"
                  />
                )}
                {isSelected && <Check className="h-4 w-4 text-primary" />}
                <div>
                  <p className="font-medium">{p.name}</p>
                  {p.school && <p className="text-xs text-muted-foreground">{p.school.name}</p>}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
      {profiles.length === 0 && (
        <p className="text-muted-foreground text-center py-4">No characters yet. Create one first.</p>
      )}
    </div>
  );

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <div className="flex items-center gap-3">
          <Swords className="h-8 w-8 text-primary" />
          <h1 className="text-3xl font-bold tracking-tight">Epic Rap Battles of the SEC</h1>
        </div>
        <p className="text-muted-foreground mt-2">
          Pick two characters and let them battle it out with AI-generated rap lyrics, audio, and video.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6 space-y-6">
          {renderProfilePicker("Character A", profileIdA, setProfileIdA, profileIdB)}

          <div className="flex items-center gap-4">
            <Separator className="flex-1" />
            <Badge variant="outline" className="text-sm px-3 py-1 gap-1.5">
              <Swords className="h-3.5 w-3.5" />
              VS
            </Badge>
            <Separator className="flex-1" />
          </div>

          {renderProfilePicker("Character B", profileIdB, setProfileIdB, profileIdA)}
        </CardContent>
      </Card>

      {/* Matchup preview */}
      {profileA && profileB && (
        <Card className="border-primary/30">
          <CardContent className="pt-6">
            <div className="flex items-center justify-center gap-6">
              <div className="text-center space-y-2">
                {(profileA.preview_image_path || profileA.initial_images?.[0]) && (
                  <img
                    src={
                      supabase.storage
                        .from("characters")
                        .getPublicUrl(profileA.preview_image_path || profileA.initial_images[0])
                        .data.publicUrl
                    }
                    alt={profileA.name}
                    className="h-20 w-20 rounded-lg object-cover mx-auto"
                  />
                )}
                <p className="font-semibold">{profileA.name}</p>
                {profileA.school && (
                  <p className="text-xs text-muted-foreground">{profileA.school.name}</p>
                )}
              </div>
              <Swords className="h-10 w-10 text-primary shrink-0" />
              <div className="text-center space-y-2">
                {(profileB.preview_image_path || profileB.initial_images?.[0]) && (
                  <img
                    src={
                      supabase.storage
                        .from("characters")
                        .getPublicUrl(profileB.preview_image_path || profileB.initial_images[0])
                        .data.publicUrl
                    }
                    alt={profileB.name}
                    className="h-20 w-20 rounded-lg object-cover mx-auto"
                  />
                )}
                <p className="font-semibold">{profileB.name}</p>
                {profileB.school && (
                  <p className="text-xs text-muted-foreground">{profileB.school.name}</p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Button
        onClick={handleStartBattle}
        disabled={!profileIdA || !profileIdB || profileIdA === profileIdB || submitting}
        className="w-full"
        size="lg"
      >
        {submitting ? (
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        ) : (
          <Swords className="mr-2 h-5 w-5" />
        )}
        Start Battle
      </Button>
    </div>
  );
}
