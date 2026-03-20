import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { X } from "lucide-react";

interface PhraseInputProps {
  phrases: string[];
  onChange: (phrases: string[]) => void;
  placeholder?: string;
}

export default function PhraseInput({ phrases, onChange, placeholder }: PhraseInputProps) {
  const [input, setInput] = useState("");

  const addPhrase = () => {
    const trimmed = input.trim().toLowerCase();
    if (trimmed && !phrases.includes(trimmed)) {
      onChange([...phrases, trimmed]);
    }
    setInput("");
  };

  const removePhrase = (phrase: string) => {
    onChange(phrases.filter((p) => p !== phrase));
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {phrases.map((phrase) => (
          <Badge key={phrase} variant="outline" className="gap-1 text-xs">
            "{phrase}"
            <button type="button" onClick={() => removePhrase(phrase)} className="hover:text-destructive">
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
      </div>
      <Input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            addPhrase();
          }
        }}
        onBlur={addPhrase}
        placeholder={placeholder}
      />
    </div>
  );
}
