import { CheckCircle2, XCircle, Loader2, ChevronDown } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import type { SceneEvaluation } from "@/types/database";

const CRITERIA_LABELS: Record<string, string> = {
  dialogue_accuracy: "Dialogue accuracy",
  voice_clarity: "Voice clarity & consistency",
  no_background_noise: "No background noise",
  scene_consistency: "Scene consistency (no transitions)",
  end_behavior: "End behavior (no crazy movements)",
  character_stability: "Character stability (start vs end)",
};

interface SceneScorecardProps {
  evaluation: SceneEvaluation | null | undefined;
  sceneNumber: number;
}

export default function SceneScorecard({
  evaluation,
  sceneNumber,
}: SceneScorecardProps) {
  if (!evaluation) {
    return (
      <Card className="border-muted">
        <CardContent className="pt-4 pb-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Analyzing scene {sceneNumber}...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  const passCount = Object.values(evaluation.criteria).filter(
    (c) => c.result === "pass"
  ).length;
  const totalCount = Object.values(evaluation.criteria).length;
  const isPass = evaluation.overall === "pass";

  return (
    <Card className={isPass ? "border-green-500/50" : "border-red-500/50"}>
      <CardContent className="pt-4 pb-4 space-y-3">
        {/* Header */}
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">
            Scene {sceneNumber} Evaluation
          </span>
          <span
            className={`text-sm font-medium ${
              isPass ? "text-green-600" : "text-red-600"
            }`}
          >
            {isPass ? "\u2705" : "\u274c"} {isPass ? "PASS" : "FAIL"} ({passCount}/
            {totalCount})
          </span>
        </div>

        {/* Criteria list */}
        <div className="space-y-1.5">
          {Object.entries(evaluation.criteria).map(([key, criterion]) => (
            <div key={key}>
              <div className="flex items-start gap-2 text-sm">
                {criterion.result === "pass" ? (
                  <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                ) : (
                  <XCircle className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
                )}
                <div>
                  <span
                    className={
                      criterion.result === "pass"
                        ? "text-foreground"
                        : "text-red-600 font-medium"
                    }
                  >
                    {CRITERIA_LABELS[key] ?? key}
                  </span>
                  {criterion.result === "fail" && (
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {criterion.detail}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Details expander */}
        <Collapsible>
          <CollapsibleTrigger className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
            <ChevronDown className="h-3 w-3" />
            <span>Details</span>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-2 space-y-2">
            {Object.entries(evaluation.criteria).map(([key, criterion]) => (
              <div key={key} className="text-xs">
                <span className="font-medium">{CRITERIA_LABELS[key]}:</span>{" "}
                <span className="text-muted-foreground">
                  {criterion.detail}
                </span>
              </div>
            ))}

            {evaluation.transcript && (
              <div className="pt-2 border-t border-muted">
                <p className="text-xs font-medium mb-1">
                  Whisper Transcript:
                </p>
                <p className="text-xs text-muted-foreground bg-muted rounded p-2">
                  {evaluation.transcript}
                </p>
              </div>
            )}
          </CollapsibleContent>
        </Collapsible>
      </CardContent>
    </Card>
  );
}
