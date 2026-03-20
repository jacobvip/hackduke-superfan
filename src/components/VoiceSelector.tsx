import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Loader2, Play, Square, Lock, Unlock } from "lucide-react";
import { toast } from "sonner";

interface Voice {
  voice_id: string;
  name: string;
  preview_url: string | null;
  category: string | null;
}

interface VoiceSelectorProps {
  selectedVoiceId: string | null;
  selectedVoiceName: string | null;
  onVoiceSet: (voiceId: string, voiceName: string) => void;
  locked?: boolean;
  isAdmin?: boolean;
  onUnlock?: () => void;
}

export default function VoiceSelector({
  selectedVoiceId,
  selectedVoiceName,
  onVoiceSet,
  locked = false,
  isAdmin = false,
  onUnlock,
}: VoiceSelectorProps) {
  const [voices, setVoices] = useState<Voice[]>([]);
  const [loading, setLoading] = useState(false);
  const [pickedVoiceId, setPickedVoiceId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!locked || (locked && isAdmin)) {
      loadVoices();
    }
    return () => {
      audioRef.current?.pause();
    };
  }, [locked, isAdmin]);

  const loadVoices = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("list-voices", {
        body: {},
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setVoices(Array.isArray(data) ? data : []);
    } catch (e: any) {
      console.error("list-voices error:", e);
      toast.error("Failed to load voices: " + (e.message || "Unknown error"));
    } finally {
      setLoading(false);
    }
  };

  const handlePreview = (previewUrl: string | null) => {
    if (!previewUrl) return;
    if (playing && audioRef.current) {
      audioRef.current.pause();
      setPlaying(false);
      return;
    }
    const audio = new Audio(previewUrl);
    audioRef.current = audio;
    audio.onended = () => setPlaying(false);
    audio.play();
    setPlaying(true);
  };

  const handleSetVoice = () => {
    if (!pickedVoiceId) return;
    const voice = voices.find((v) => v.voice_id === pickedVoiceId);
    if (!voice) return;
    onVoiceSet(voice.voice_id, voice.name);
  };

  const selectedVoice = voices.find((v) => v.voice_id === pickedVoiceId);

  // Locked state: show current voice as read-only
  if (locked && selectedVoiceId) {
    return (
      <div className="space-y-2">
        <Label>Voice</Label>
        <div className="flex items-center gap-2">
          <div className="flex-1 rounded-md border px-3 py-2 text-sm bg-muted">
            <div className="flex items-center gap-2">
              <Lock className="h-3 w-3 text-muted-foreground" />
              <span>{selectedVoiceName || selectedVoiceId}</span>
            </div>
          </div>
          {isAdmin && onUnlock && (
            <Button variant="outline" size="sm" onClick={onUnlock}>
              <Unlock className="h-3 w-3 mr-1" />
              Unlock
            </Button>
          )}
        </div>
      </div>
    );
  }

  // Selection state
  return (
    <div className="space-y-2">
      <Label>Voice</Label>
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading voices...
        </div>
      ) : voices.length === 0 ? (
        <p className="text-sm text-muted-foreground">Unable to load voices. Check ElevenLabs API key.</p>
      ) : (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Select value={pickedVoiceId || ""} onValueChange={setPickedVoiceId}>
              <SelectTrigger className="flex-1">
                <SelectValue placeholder="Select a voice..." />
              </SelectTrigger>
              <SelectContent>
                {voices.map((v) => (
                  <SelectItem key={v.voice_id} value={v.voice_id}>
                    {v.name}{v.category ? ` (${v.category})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedVoice?.preview_url && (
              <Button
                variant="outline"
                size="icon"
                onClick={() => handlePreview(selectedVoice.preview_url)}
                title={playing ? "Stop preview" : "Preview voice"}
              >
                {playing ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </Button>
            )}
          </div>
          {pickedVoiceId && (
            <Button size="sm" onClick={handleSetVoice}>
              Set Voice
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            Once set, the voice cannot be changed. This ensures consistent audio across all videos.
          </p>
        </div>
      )}
    </div>
  );
}
