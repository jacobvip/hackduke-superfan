import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import TagInput from "@/components/TagInput";
import PhraseInput from "@/components/PhraseInput";

export interface CharacterSoulData {
  whoHeIs: string;
  onCameraLook: string;
  personalityTraits: string[];
  catchphrasesList: string[];
  contentPillars: string[];
}

interface StepCharacterSoulProps {
  data: CharacterSoulData;
  onUpdate: (partial: Partial<CharacterSoulData>) => void;
}

export default function StepCharacterSoul({ data, onUpdate }: StepCharacterSoulProps) {
  return (
    <>
      <div className="space-y-2">
        <Label>Who He Is</Label>
        <Textarea
          value={data.whoHeIs}
          onChange={(e) => onUpdate({ whoHeIs: e.target.value })}
          placeholder="Brief character description (one bullet per line)"
          rows={4}
        />
      </div>
      <div className="space-y-2">
        <Label>On Camera Look (Lock These)</Label>
        <Textarea
          value={data.onCameraLook}
          onChange={(e) => onUpdate({ onCameraLook: e.target.value })}
          placeholder="Locked visual description (one item per line)"
          rows={6}
        />
      </div>
      <div className="space-y-2">
        <Label>Personality Traits</Label>
        <TagInput
          tags={data.personalityTraits}
          onChange={(tags) => onUpdate({ personalityTraits: tags })}
          placeholder="Type a trait and press Enter"
        />
      </div>
      <div className="space-y-2">
        <Label>Catchphrases</Label>
        <PhraseInput
          phrases={data.catchphrasesList}
          onChange={(phrases) => onUpdate({ catchphrasesList: phrases })}
          placeholder="Type a catchphrase and press Enter"
        />
      </div>
      <div className="space-y-2">
        <Label>Content Pillars</Label>
        <TagInput
          tags={data.contentPillars}
          onChange={(tags) => onUpdate({ contentPillars: tags })}
          placeholder="Topics this character covers (press Enter to add)"
        />
        <p className="text-xs text-muted-foreground">
          Key topics your character is passionate about — influences story selection and script tone.
        </p>
      </div>
    </>
  );
}
