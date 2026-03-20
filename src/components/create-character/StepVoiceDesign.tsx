import { useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Play, Square, Check } from "lucide-react";
import { toast } from "sonner";

interface VoicePreview {
  generated_voice_id: string;
  audio_base64: string;
  duration_secs: number | null;
}

export interface VoiceDesignData {
  voiceId: string | null;
  voiceName: string | null;
}

interface StepVoiceDesignProps {
  data: VoiceDesignData;
  onUpdate: (partial: Partial<VoiceDesignData>) => void;
  characterName: string;
}

export default function StepVoiceDesign({ data, onUpdate, characterName }: StepVoiceDesignProps) {
  const [description, setDescription] = useState("");
  const [previewText, setPreviewText] = useState("");
  const [showCustomText, setShowCustomText] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previews, setPreviews] = useState<VoicePreview[]>([]);
  const [selectedPreview, setSelectedPreview] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const handleGenerate = async () => {
    if (!description.trim()) {
      toast.error("Please describe the voice first");
      return;
    }
    setGenerating(true);
    setPreviews([]);
    setSelectedPreview(null);
    try {
      const { data: result, error } = await supabase.functions.invoke("design-voice", {
        body: {
          mode: "design",
          voice_description: description,
          text: previewText || undefined,
        },
      });
      if (error) throw error;
      if (result?.error) throw new Error(result.error);
      setPreviews(result.previews || []);
      if (result.previews?.length === 0) {
        toast.error("No previews generated. Try a different description.");
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to generate voice previews");
    } finally {
      setGenerating(false);
    }
  };

  const handlePlay = (preview: VoicePreview) => {
    if (playingId === preview.generated_voice_id && audioRef.current) {
      audioRef.current.pause();
      setPlayingId(null);
      return;
    }
    audioRef.current?.pause();
    const audio = new Audio(`data:audio/mpeg;base64,${preview.audio_base64}`);
    audioRef.current = audio;
    audio.onended = () => setPlayingId(null);
    audio.play();
    setPlayingId(preview.generated_voice_id);
  };

  const handleSaveVoice = async () => {
    if (!selectedPreview) return;
    const voiceName = `${characterName || "Character"} Voice`;
    setSaving(true);
    try {
      const { data: result, error } = await supabase.functions.invoke("design-voice", {
        body: {
          mode: "create",
          generated_voice_id: selectedPreview,
          voice_name: voiceName,
          voice_description: description,
        },
      });
      if (error) throw error;
      if (result?.error) throw new Error(result.error);
      onUpdate({ voiceId: result.voice_id, voiceName: voiceName });
      toast.success("Voice created and saved!");
    } catch (e: any) {
      toast.error(e.message || "Failed to save voice");
    } finally {
      setSaving(false);
    }
  };

  // Voice already set
  if (data.voiceId) {
    return (
      <div className="space-y-4">
        <div className="rounded-lg border border-green-500/30 bg-green-500/5 p-4 flex items-center gap-3">
          <Check className="h-5 w-5 text-green-500" />
          <div>
            <p className="font-medium">Voice created: {data.voiceName}</p>
            <p className="text-sm text-muted-foreground">
              This voice will be used for all videos with this character.
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            onUpdate({ voiceId: null, voiceName: null });
            setPreviews([]);
            setSelectedPreview(null);
          }}
        >
          Design a different voice
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Voice Description</Label>
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe the voice — accent, tone, energy level, age, character... e.g. 'Deep Southern drawl, gravelly, like a football coach who's been yelling all game. Male, 50s, full of passion.'"
          rows={3}
        />
      </div>

      {showCustomText ? (
        <div className="space-y-2">
          <Label>Preview Text (optional)</Label>
          <Textarea
            value={previewText}
            onChange={(e) => setPreviewText(e.target.value)}
            placeholder="Custom text for the voice preview..."
            rows={2}
          />
        </div>
      ) : (
        <button
          type="button"
          className="text-xs text-muted-foreground underline"
          onClick={() => setShowCustomText(true)}
        >
          Customize preview text
        </button>
      )}

      <Button onClick={handleGenerate} disabled={generating || !description.trim()}>
        {generating ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Generating previews...
          </>
        ) : previews.length > 0 ? (
          "Regenerate Previews"
        ) : (
          "Generate Voice Previews"
        )}
      </Button>

      {previews.length > 0 && (
        <div className="space-y-3">
          <Label>Pick your favorite voice</Label>
          <div className="grid gap-3">
            {previews.map((preview, i) => (
              <div
                key={preview.generated_voice_id}
                className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
                  selectedPreview === preview.generated_voice_id
                    ? "border-primary bg-primary/5"
                    : "border-border hover:bg-muted/50"
                }`}
                onClick={() => setSelectedPreview(preview.generated_voice_id)}
              >
                <Button
                  variant="outline"
                  size="icon"
                  className="shrink-0"
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePlay(preview);
                  }}
                >
                  {playingId === preview.generated_voice_id ? (
                    <Square className="h-4 w-4" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                </Button>
                <div className="flex-1">
                  <p className="text-sm font-medium">Voice Option {i + 1}</p>
                  {preview.duration_secs && (
                    <p className="text-xs text-muted-foreground">
                      {preview.duration_secs.toFixed(1)}s preview
                    </p>
                  )}
                </div>
                {selectedPreview === preview.generated_voice_id && (
                  <Check className="h-4 w-4 text-primary" />
                )}
              </div>
            ))}
          </div>

          {selectedPreview && (
            <Button onClick={handleSaveVoice} disabled={saving} className="w-full">
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating voice...
                </>
              ) : (
                "Use This Voice"
              )}
            </Button>
          )}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Optional — if no voice is designed, videos will use the original Veo3 audio.
      </p>
    </div>
  );
}
