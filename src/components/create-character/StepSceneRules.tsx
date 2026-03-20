import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface SceneRulesData {
  engine: string;
  segmentMin: string;
  segmentMax: string;
  dialogueConstraints: string;
  deliveryWords: string;
  defaultSetting: string;
}

interface StepSceneRulesProps {
  data: SceneRulesData;
  onUpdate: (partial: Partial<SceneRulesData>) => void;
}

export default function StepSceneRules({ data, onUpdate }: StepSceneRulesProps) {
  return (
    <>
      <div className="space-y-2">
        <Label>Engine</Label>
        <Select value={data.engine} onValueChange={(v) => onUpdate({ engine: v })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="veo3">Veo3</SelectItem>
            <SelectItem value="elevenlabs_ltx2">ElevenLabs + LTX2</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Segment Min (sec)</Label>
          <Input
            type="number"
            value={data.segmentMin}
            onChange={(e) => onUpdate({ segmentMin: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label>Segment Max (sec)</Label>
          <Input
            type="number"
            value={data.segmentMax}
            onChange={(e) => onUpdate({ segmentMax: e.target.value })}
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label>Dialogue Constraints</Label>
        <Textarea
          value={data.dialogueConstraints}
          onChange={(e) => onUpdate({ dialogueConstraints: e.target.value })}
          placeholder="Rules for dialogue length, style..."
        />
      </div>
      <div className="space-y-2">
        <Label>Delivery Words</Label>
        <Input
          value={data.deliveryWords}
          onChange={(e) => onUpdate({ deliveryWords: e.target.value })}
          placeholder="Words that define delivery style"
        />
      </div>
      <div className="space-y-2">
        <Label>Default Setting</Label>
        <Select value={data.defaultSetting} onValueChange={(v) => onUpdate({ defaultSetting: v })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="office">Office</SelectItem>
            <SelectItem value="stadium">Stadium</SelectItem>
            <SelectItem value="living">Living Room</SelectItem>
            <SelectItem value="arena">Arena</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </>
  );
}
