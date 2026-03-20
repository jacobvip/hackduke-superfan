import { Loader2 } from "lucide-react";
import { Label } from "@/components/ui/label";

export interface FanCommunityData {
  personality_traits: string[];
  catchphrases: string[];
  content_pillars: string[];
  source_subreddits: string[];
  posts_analyzed: number;
  error?: string;
}

export interface FanCommunitySelections {
  selectedTraits: string[];
  selectedCatchphrases: string[];
  selectedPillars: string[];
}

interface StepFanCommunityProps {
  loading: boolean;
  data: FanCommunityData | null;
  selections: FanCommunitySelections;
  onUpdate: (partial: Partial<FanCommunitySelections>) => void;
  schoolName: string;
}

function ChipSelector({
  items,
  selected,
  onToggle,
}: {
  items: string[];
  selected: string[];
  onToggle: (item: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => {
        const isSelected = selected.includes(item);
        return (
          <button
            key={item}
            type="button"
            onClick={() => onToggle(item)}
            className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
              isSelected
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-foreground border-border hover:bg-muted"
            }`}
          >
            {item}
          </button>
        );
      })}
    </div>
  );
}

export default function StepFanCommunity({
  loading,
  data,
  selections,
  onUpdate,
  schoolName,
}: StepFanCommunityProps) {
  const toggle = (
    key: keyof FanCommunitySelections,
    item: string,
    current: string[]
  ) => {
    const next = current.includes(item)
      ? current.filter((i) => i !== item)
      : [...current, item];
    onUpdate({ [key]: next });
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">
          Analyzing {schoolName} fan community...
        </p>
      </div>
    );
  }

  if (!data || data.error === "no_data" || data.posts_analyzed === 0) {
    return (
      <div className="py-8 text-center space-y-2">
        <p className="text-muted-foreground">
          No fan community data found for this school. You can add traits and
          catchphrases manually in the next step.
        </p>
        <p className="text-xs text-muted-foreground">
          This step works best when the school has configured subreddits.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
        Analyzed {data.posts_analyzed} posts from r/
        {data.source_subreddits.join(", r/")}. Click to select suggestions that
        fit your character.
      </div>

      {data.personality_traits.length > 0 && (
        <div className="space-y-2">
          <Label>Personality Traits</Label>
          <p className="text-xs text-muted-foreground">
            Select traits that match your character's personality
          </p>
          <ChipSelector
            items={data.personality_traits}
            selected={selections.selectedTraits}
            onToggle={(item) =>
              toggle("selectedTraits", item, selections.selectedTraits)
            }
          />
        </div>
      )}

      {data.catchphrases.length > 0 && (
        <div className="space-y-2">
          <Label>Catchphrases</Label>
          <p className="text-xs text-muted-foreground">
            Real fan phrases and sayings from the community
          </p>
          <ChipSelector
            items={data.catchphrases}
            selected={selections.selectedCatchphrases}
            onToggle={(item) =>
              toggle(
                "selectedCatchphrases",
                item,
                selections.selectedCatchphrases
              )
            }
          />
        </div>
      )}

      {data.content_pillars.length > 0 && (
        <div className="space-y-2">
          <Label>Content Pillars</Label>
          <p className="text-xs text-muted-foreground">
            Topics this fanbase is passionate about
          </p>
          <ChipSelector
            items={data.content_pillars}
            selected={selections.selectedPillars}
            onToggle={(item) =>
              toggle("selectedPillars", item, selections.selectedPillars)
            }
          />
        </div>
      )}
    </div>
  );
}
