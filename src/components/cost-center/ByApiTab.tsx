import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const PROVIDER_DISPLAY_NAMES: Record<string, string> = {
  openai: "OpenAI",
  kie_ai: "KIE.AI",
  perplexity: "Perplexity",
  lovable: "Lovable",
  elevenlabs: "ElevenLabs",
  railway: "Railway",
  exa: "Exa",
  espn: "ESPN",
  arctic_shift: "Arctic Shift",
  bluesky: "Bluesky",
};

function getProviderDisplayName(provider: string): string {
  return PROVIDER_DISPLAY_NAMES[provider] ?? provider;
}

function formatCost(cents: number): string {
  return `$${(Number(cents) / 100).toFixed(2)}`;
}

interface ApiRow {
  api_provider: string;
  model: string;
  description: string;
  call_count: number;
  total_cents: number;
  avg_cents_per_call: number;
}

interface ByApiResponse {
  apis: ApiRow[];
}

export function ByApiTab() {
  const { data, isLoading } = useQuery<ByApiResponse>({
    queryKey: ["cost-analytics", "by_api"],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("cost-analytics", {
        body: { breakdown: "by_api" },
      });
      if (error) throw error;
      return data as ByApiResponse;
    },
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return <div className="py-8 text-center text-muted-foreground">Loading...</div>;
  }

  const apis = data?.apis ?? [];

  if (apis.length === 0) {
    return (
      <div className="py-8 text-center text-muted-foreground">
        No API usage data yet
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Provider</TableHead>
          <TableHead>Used For</TableHead>
          <TableHead className="text-right">Calls</TableHead>
          <TableHead className="text-right">Cost</TableHead>
          <TableHead className="text-right">Avg/Call</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {apis.map((row, index) => {
          const isFree = Number(row.total_cents) === 0;
          return (
            <TableRow key={index} className={isFree ? "opacity-40" : undefined}>
              <TableCell>
                <div className="font-medium">{getProviderDisplayName(row.api_provider)}</div>
                {row.model && (
                  <div className="text-xs text-muted-foreground">{row.model}</div>
                )}
              </TableCell>
              <TableCell>{row.description}</TableCell>
              <TableCell className="text-right">{Number(row.call_count).toLocaleString()}</TableCell>
              <TableCell className="text-right">{formatCost(Number(row.total_cents))}</TableCell>
              <TableCell className="text-right">{formatCost(Number(row.avg_cents_per_call))}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
