import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import type { WordAction } from "@/types/database";

interface SceneTimelineProps {
  dialogue: string;
  wordActions: WordAction[];
  onWordActionsChange: (actions: WordAction[]) => void;
  maxWords?: number;
  minWords?: number;
}

// Estimate syllables for word width sizing
function syllableCount(word: string): number {
  const clean = word.replace(/[^a-zA-Z]/g, "").toLowerCase();
  if (clean.length <= 3) return 1;
  const vowelGroups = clean.match(/[aeiouy]+/g);
  const count = vowelGroups ? vowelGroups.length : 1;
  if (clean.endsWith("e") && count > 1) return count - 1;
  return Math.max(1, count);
}

function wordWidths(words: string[]): number[] {
  const syllables = words.map(syllableCount);
  const total = syllables.reduce((a, b) => a + b, 0);
  return syllables.map((s) => (s / total) * 100);
}

export default function SceneTimeline({
  dialogue,
  wordActions,
  onWordActionsChange,
  maxWords = 22,
  minWords = 18,
}: SceneTimelineProps) {
  const [activeWordIndex, setActiveWordIndex] = useState<number | null>(null);
  const [actionInput, setActionInput] = useState("");

  const words = dialogue.trim().split(/\s+/).filter(Boolean);
  const widths = wordWidths(words);
  const wc = words.length;
  const budgetPct = Math.round((wc / maxWords) * 100);
  const inBudget = wc >= minWords && wc <= maxWords;

  function getActionForWord(index: number): WordAction | undefined {
    return wordActions.find((wa) => wa.wordIndex === index);
  }

  function handleWordClick(index: number) {
    if (activeWordIndex === index) {
      setActiveWordIndex(null);
      setActionInput("");
      return;
    }
    setActiveWordIndex(index);
    const existing = getActionForWord(index);
    setActionInput(existing?.action ?? "");
  }

  function handleSave() {
    if (activeWordIndex === null || !actionInput.trim()) return;
    const updated = wordActions.filter((wa) => wa.wordIndex !== activeWordIndex);
    updated.push({
      word: words[activeWordIndex],
      wordIndex: activeWordIndex,
      action: actionInput.trim(),
    });
    updated.sort((a, b) => a.wordIndex - b.wordIndex);
    onWordActionsChange(updated);
    setActiveWordIndex(null);
    setActionInput("");
  }

  function handleRemove(index: number) {
    onWordActionsChange(wordActions.filter((wa) => wa.wordIndex !== index));
    if (activeWordIndex === index) {
      setActiveWordIndex(null);
      setActionInput("");
    }
  }

  const ticks = [0, 1, 2, 3, 4, 5, 6, 7, 8];

  return (
    <div className="space-y-2">
      {/* Budget */}
      <div className="flex items-center gap-2 text-sm">
        <span className="font-medium text-foreground">{wc} words</span>
        <span className="text-muted-foreground">/ {maxWords} max</span>
        <div className="h-1 w-20 rounded-full bg-muted overflow-hidden">
          <div
            className={`h-full rounded-full ${inBudget ? "bg-green-500" : "bg-red-500"}`}
            style={{ width: `${Math.min(budgetPct, 100)}%` }}
          />
        </div>
        <span className={`text-xs ${inBudget ? "text-green-500" : "text-red-500"}`}>
          {inBudget ? "✓" : wc < minWords ? "too short" : "over budget"}
        </span>
      </div>

      {/* Ruler */}
      <div className="relative h-4">
        {ticks.map((t) => (
          <span
            key={t}
            className="absolute text-[9px] text-muted-foreground -translate-x-1/2"
            style={{ left: `${(t / 8) * 100}%` }}
          >
            {t}s
          </span>
        ))}
      </div>

      {/* Word bar */}
      <div className="flex h-10 rounded-md border border-border bg-background overflow-hidden">
        {words.map((word, i) => {
          const hasAction = !!getActionForWord(i);
          const isActive = activeWordIndex === i;
          return (
            <button
              key={i}
              onClick={() => handleWordClick(i)}
              className={`h-full flex items-center justify-center text-[11px] font-medium border-r border-black/20 last:border-r-0 transition-colors overflow-hidden px-0.5 truncate
                ${isActive
                  ? "bg-cyan-600 text-white ring-2 ring-cyan-400 z-10 relative"
                  : hasAction
                    ? "bg-cyan-700/60 text-cyan-100 hover:bg-cyan-600/70"
                    : "bg-primary text-primary-foreground hover:bg-primary/80"
                }`}
              style={{ width: `${widths[i]}%` }}
              title={`${word}${hasAction ? ` → ${getActionForWord(i)!.action}` : ""}`}
            >
              {word}
            </button>
          );
        })}
      </div>

      {/* Action popover */}
      {activeWordIndex !== null && (
        <div className="flex items-center gap-2 p-3 rounded-lg border border-cyan-500/30 bg-cyan-950/20">
          <span className="px-2 py-1 rounded bg-cyan-500/20 text-cyan-300 text-sm font-semibold whitespace-nowrap">
            &ldquo;{words[activeWordIndex]}&rdquo;
          </span>
          <span className="text-muted-foreground">→</span>
          <Input
            value={actionInput}
            onChange={(e) => setActionInput(e.target.value)}
            placeholder="Type an action (e.g. slaps desk hard)"
            className="flex-1 text-sm"
            onKeyDown={(e) => e.key === "Enter" && handleSave()}
            autoFocus
          />
          <Button size="sm" onClick={handleSave} disabled={!actionInput.trim()}>
            Save
          </Button>
          {getActionForWord(activeWordIndex) && (
            <button
              onClick={() => handleRemove(activeWordIndex)}
              className="text-muted-foreground hover:text-destructive"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* Action chips summary */}
      {wordActions.length > 0 && activeWordIndex === null && (
        <div className="flex flex-wrap gap-1.5">
          {wordActions.map((wa) => (
            <div
              key={wa.wordIndex}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-500/10 border border-cyan-500/20 text-xs"
            >
              <span className="text-cyan-400 font-semibold">&ldquo;{wa.word}&rdquo;</span>
              <span className="text-muted-foreground">→</span>
              <span className="text-muted-foreground">{wa.action}</span>
              <button
                onClick={() => handleRemove(wa.wordIndex)}
                className="text-muted-foreground hover:text-destructive ml-1"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Hint */}
      {wordActions.length === 0 && activeWordIndex === null && (
        <p className="text-xs text-muted-foreground">
          Click a word to add an action to your scene
        </p>
      )}
    </div>
  );
}
