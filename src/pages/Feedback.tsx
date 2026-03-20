import { useEffect, useState } from "react";
import { MessageSquare, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";

interface FeedbackRow {
  id: string;
  message: string;
  page_route: string;
  page_label: string;
  created_at: string;
}

function timeAgo(dateStr: string): string {
  const seconds = Math.floor(
    (Date.now() - new Date(dateStr).getTime()) / 1000
  );
  if (isNaN(seconds)) return "unknown";
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function Feedback() {
  const [rows, setRows] = useState<FeedbackRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetch() {
      const { data, error } = await (supabase.from("feedback") as any)
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) {
        console.error("Failed to load feedback:", error);
      }
      setRows((data as FeedbackRow[]) ?? []);
      setLoading(false);
    }
    fetch();
  }, []);

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Feedback</h1>

      {loading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}

      {!loading && rows.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <MessageSquare className="h-12 w-12 mb-4" />
          <p>No feedback submitted yet</p>
        </div>
      )}

      {!loading && rows.length > 0 && (
        <div className="space-y-4">
          {rows.map((row) => (
            <Card key={row.id}>
              <CardContent className="pt-6">
                <div className="flex items-start justify-between mb-2">
                  <Badge variant="secondary">{row.page_label}</Badge>
                  <span className="text-sm text-muted-foreground">
                    {timeAgo(row.created_at)}
                  </span>
                </div>
                <p className="text-sm whitespace-pre-wrap">{row.message}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
