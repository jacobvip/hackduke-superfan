import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

export interface BasicsData {
  name: string;
  slug: string;
  schoolName: string;
  schoolId: string | null;
  schoolInfo: Record<string, unknown> | null;
}

interface StepBasicsProps {
  data: BasicsData;
  onUpdate: (partial: Partial<BasicsData>) => void;
  onFanCommunityFetch: (schoolId: string) => void;
}

export default function StepBasics({ data, onUpdate, onFanCommunityFetch }: StepBasicsProps) {
  const [fetchingSchool, setFetchingSchool] = useState(false);

  const getSchoolInfo = async () => {
    if (!data.schoolName.trim()) return;
    setFetchingSchool(true);
    try {
      const { data: result, error } = await supabase.functions.invoke("get-school-info", {
        body: { school_name: data.schoolName },
      });
      if (error) throw error;
      onUpdate({ schoolId: result.id, schoolInfo: result });
      toast.success("School info loaded");
      // Trigger background fan community fetch
      if (result.id) {
        onFanCommunityFetch(result.id);
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to fetch school info");
    } finally {
      setFetchingSchool(false);
    }
  };

  return (
    <>
      <div className="space-y-2">
        <Label>Character Name *</Label>
        <Input
          value={data.name}
          onChange={(e) => onUpdate({ name: e.target.value })}
          placeholder="e.g. The Cameron Phantom"
        />
      </div>
      <div className="space-y-2">
        <Label>Slug</Label>
        <Input
          value={data.slug}
          onChange={(e) => onUpdate({ slug: e.target.value })}
          placeholder="e.g. mr_t (auto-generated if blank)"
        />
        <p className="text-xs text-muted-foreground">
          Human-readable ID used in scripts and references.
        </p>
      </div>
      <div className="space-y-2">
        <Label>School Name</Label>
        <div className="flex gap-2">
          <Input
            value={data.schoolName}
            onChange={(e) => onUpdate({ schoolName: e.target.value })}
            placeholder="e.g. University of Tennessee"
          />
          <Button variant="outline" onClick={getSchoolInfo} disabled={fetchingSchool}>
            {fetchingSchool ? <Loader2 className="h-4 w-4 animate-spin" /> : "Get Info"}
          </Button>
        </div>
      </div>
      {data.schoolInfo && (
        <div className="rounded-lg bg-muted p-3 text-sm">
          <p className="font-medium">{(data.schoolInfo as any).name}</p>
          {(data.schoolInfo as any).mascot && (
            <p className="text-muted-foreground">Mascot: {(data.schoolInfo as any).mascot}</p>
          )}
          {Array.isArray((data.schoolInfo as any).rivals) && (data.schoolInfo as any).rivals.length > 0 && (
            <p className="text-muted-foreground">
              Rivals: {(data.schoolInfo as any).rivals.join(", ")}
            </p>
          )}
        </div>
      )}
    </>
  );
}
