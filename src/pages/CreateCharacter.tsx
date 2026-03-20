import { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";

import StepBasics, { type BasicsData } from "@/components/create-character/StepBasics";
import StepFanCommunity, {
  type FanCommunityData,
  type FanCommunitySelections,
} from "@/components/create-character/StepFanCommunity";
import StepCharacterSoul, { type CharacterSoulData } from "@/components/create-character/StepCharacterSoul";
import StepSceneRules, { type SceneRulesData } from "@/components/create-character/StepSceneRules";
import StepVoiceDesign, { type VoiceDesignData } from "@/components/create-character/StepVoiceDesign";
import StepBaseImages, { type BaseImagesData } from "@/components/create-character/StepBaseImages";

const STEPS = [
  "Basics",
  "Fan Community",
  "Character Soul",
  "Scene Rules",
  "Voice Design",
  "Base Images",
];

export default function CreateCharacter() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  // Step 0: Basics
  const [basics, setBasics] = useState<BasicsData>({
    name: "",
    slug: "",
    schoolName: "",
    schoolId: null,
    schoolInfo: null,
  });

  // Step 1: Fan Community (background fetch + selections)
  const [fanCommunityLoading, setFanCommunityLoading] = useState(false);
  const [fanCommunityData, setFanCommunityData] = useState<FanCommunityData | null>(null);
  const [fanSelections, setFanSelections] = useState<FanCommunitySelections>({
    selectedTraits: [],
    selectedCatchphrases: [],
    selectedPillars: [],
  });

  // Step 2: Character Soul
  const [soul, setSoul] = useState<CharacterSoulData>({
    whoHeIs: "",
    onCameraLook: "",
    personalityTraits: [],
    catchphrasesList: [],
    contentPillars: [],
  });

  // Step 3: Scene Rules
  const [sceneRules, setSceneRules] = useState<SceneRulesData>({
    engine: "veo3",
    segmentMin: "3",
    segmentMax: "8",
    dialogueConstraints: "",
    deliveryWords: "",
    defaultSetting: "office",
  });

  // Step 4: Voice Design
  const [voice, setVoice] = useState<VoiceDesignData>({
    voiceId: null,
    voiceName: null,
  });

  // Step 5: Base Images
  const [baseImages, setBaseImages] = useState<BaseImagesData>({
    profileId: null,
    images: [],
    previewImagePath: null,
  });

  // Fetch fan community data in background when school is selected
  const fetchFanCommunity = useCallback(async (schoolId: string) => {
    setFanCommunityLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("extract-fan-community", {
        body: { school_id: schoolId },
      });
      if (error) throw error;
      if (data?.error && data.error !== "no_data") throw new Error(data.error);
      setFanCommunityData(data);
    } catch (e: any) {
      console.error("extract-fan-community error:", e);
      setFanCommunityData(null);
    } finally {
      setFanCommunityLoading(false);
    }
  }, []);

  // When moving from Fan Community to Character Soul, pre-fill selections
  const handleNext = async () => {
    if (step === 1) {
      // Pre-fill soul from fan community selections
      setSoul((prev) => ({
        ...prev,
        personalityTraits: [
          ...new Set([...prev.personalityTraits, ...fanSelections.selectedTraits]),
        ],
        catchphrasesList: [
          ...new Set([...prev.catchphrasesList, ...fanSelections.selectedCatchphrases]),
        ],
        contentPillars: [
          ...new Set([...prev.contentPillars, ...fanSelections.selectedPillars]),
        ],
      }));
    }

    // When entering Base Images step, save profile first so generate-base-image can work
    if (step === STEPS.length - 2 && !baseImages.profileId) {
      await saveProfile();
    } else {
      setStep(step + 1);
    }
  };

  const buildCharSoulMd = () => {
    const lines: string[] = [];
    lines.push(`profile_id: ${basics.slug || basics.name.toLowerCase().replace(/\s+/g, "_")}`);
    lines.push(`personality_traits:`);
    soul.personalityTraits.forEach((t) => lines.push(`• ${t}`));
    lines.push(``);
    lines.push(`catchphrases:`);
    soul.catchphrasesList.forEach((c) => lines.push(`• ${c}`));
    lines.push(``);
    if (soul.contentPillars.length > 0) {
      lines.push(`## Topics & Content Pillars`);
      soul.contentPillars.forEach((p) => lines.push(`• ${p}`));
      lines.push(``);
    }
    lines.push(`---`);
    lines.push(``);
    lines.push(`## Who He Is`);
    soul.whoHeIs.split("\n").forEach((l) => lines.push(l.trim() ? `• ${l.trim()}` : ""));
    lines.push(``);
    lines.push(`## On Camera Look (Lock These)`);
    soul.onCameraLook.split("\n").forEach((l) => lines.push(l.trim() ? `• ${l.trim()}` : ""));
    return lines.join("\n");
  };

  const buildSceneRulesMd = () =>
    `# Scene Rules\n\n## Engine\n${sceneRules.engine}\n\n## Segment Duration\nMin: ${sceneRules.segmentMin}s, Max: ${sceneRules.segmentMax}s\n\n## Dialogue Constraints\n${sceneRules.dialogueConstraints}\n\n## Delivery Words\n${sceneRules.deliveryWords}\n\n## Default Setting\n${sceneRules.defaultSetting}`;

  // Auto-generate workflow_md from content pillars and school context.
  // perplexity-fetch-stories injects this into its prompt for story curation.
  const buildWorkflowMd = () => {
    const lines: string[] = ["# Workflow"];
    const rivals = (basics.schoolInfo as any)?.rivals;
    if (Array.isArray(rivals) && rivals.length > 0) {
      lines.push(`\n## Rivals\n${rivals.join(", ")}`);
    }
    if (soul.contentPillars.length > 0) {
      lines.push(`\n## Content Pillars`);
      soul.contentPillars.forEach((p) => lines.push(`- ${p}`));
    }
    return lines.join("\n");
  };

  // Save the profile (called before entering Base Images step)
  const saveProfile = async () => {
    if (!basics.name.trim()) {
      toast.error("Name is required");
      setStep(0);
      return;
    }
    setSaving(true);
    try {
      const { data: profile, error } = await supabase
        .from("profiles")
        .insert({
          name: basics.name,
          slug: basics.slug || null,
          school_id: basics.schoolId,
          char_soul_md: buildCharSoulMd(),
          scene_rules_md: buildSceneRulesMd(),
          workflow_md: buildWorkflowMd(),
          variables_schema: [] as any,
          personality_traits: soul.personalityTraits as any,
          catchphrases: soul.catchphrasesList as any,
          elevenlabs_voice_id: voice.voiceId,
          elevenlabs_voice_name: voice.voiceName,
        } as any)
        .select()
        .single();
      if (error) throw error;

      setBaseImages((prev) => ({ ...prev, profileId: profile.id }));
      setStep(step + 1);
    } catch (e: any) {
      toast.error(e.message || "Failed to save character");
    } finally {
      setSaving(false);
    }
  };

  // Final finish — update profile with images and navigate
  const handleFinish = async () => {
    if (!baseImages.profileId) {
      toast.error("Profile not saved yet");
      return;
    }
    setSaving(true);
    try {
      // Update profile with selected preview image
      if (baseImages.previewImagePath) {
        await supabase
          .from("profiles")
          .update({ preview_image_path: baseImages.previewImagePath } as any)
          .eq("id", baseImages.profileId);
      }

      toast.success("Character created!");
      navigate(`/characters/${baseImages.profileId}`);
    } catch (e: any) {
      toast.error(e.message || "Failed to finalize character");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Create Character</h1>
        <p className="text-muted-foreground mt-1">
          Step {step + 1} of {STEPS.length}: {STEPS[step]}
        </p>
      </div>

      {/* Step indicator */}
      <div className="flex gap-1">
        {STEPS.map((_, i) => (
          <div
            key={i}
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              i <= step ? "bg-primary" : "bg-muted"
            }`}
          />
        ))}
      </div>

      <Card>
        <CardContent className="pt-6 space-y-4">
          {step === 0 && (
            <StepBasics
              data={basics}
              onUpdate={(p) => setBasics((prev) => ({ ...prev, ...p }))}
              onFanCommunityFetch={fetchFanCommunity}
            />
          )}

          {step === 1 && (
            <StepFanCommunity
              loading={fanCommunityLoading}
              data={fanCommunityData}
              selections={fanSelections}
              onUpdate={(p) => setFanSelections((prev) => ({ ...prev, ...p }))}
              schoolName={basics.schoolName || "this school"}
            />
          )}

          {step === 2 && (
            <StepCharacterSoul
              data={soul}
              onUpdate={(p) => setSoul((prev) => ({ ...prev, ...p }))}
            />
          )}

          {step === 3 && (
            <StepSceneRules
              data={sceneRules}
              onUpdate={(p) => setSceneRules((prev) => ({ ...prev, ...p }))}
            />
          )}

          {step === 4 && (
            <StepVoiceDesign
              data={voice}
              onUpdate={(p) => setVoice((prev) => ({ ...prev, ...p }))}
              characterName={basics.name}
            />
          )}

          {step === 5 && (
            <StepBaseImages
              data={baseImages}
              onUpdate={(p) => setBaseImages((prev) => ({ ...prev, ...p }))}
              characterName={basics.name}
              onCameraLook={soul.onCameraLook}
            />
          )}
        </CardContent>
      </Card>

      <div className="flex justify-between">
        <Button
          variant="outline"
          onClick={() => setStep(step - 1)}
          disabled={step === 0 || (step === 5 && !!baseImages.profileId)}
        >
          <ChevronLeft className="mr-1 h-4 w-4" />
          Back
        </Button>
        {step < STEPS.length - 1 ? (
          <Button onClick={handleNext} disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Next
            <ChevronRight className="ml-1 h-4 w-4" />
          </Button>
        ) : (
          <Button onClick={handleFinish} disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Finish
          </Button>
        )}
      </div>
    </div>
  );
}
