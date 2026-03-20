import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface VideoRow {
  job_id: string;
  profile_name: string;
  story_title: string;
  created_at: string;
  scene_count: number;
  redo_count: number;
  total_cents: number;
}

interface ByVideoResponse {
  avg_cost_per_video_cents: number;
  videos: VideoRow[];
  total_pages: number;
  current_page: number;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function ByVideoTab() {
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery<ByVideoResponse>({
    queryKey: ["cost-analytics", "by_video", page],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("get-cost-analytics", {
        body: { type: "by_video", page },
      });
      if (error) throw error;
      return data as ByVideoResponse;
    },
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return <div className="py-8 text-center text-muted-foreground">Loading...</div>;
  }

  const videos = data?.videos ?? [];
  const totalPages = Number(data?.total_pages ?? 1);
  const currentPage = Number(data?.current_page ?? 1);
  const avgCents = Number(data?.avg_cost_per_video_cents ?? 0);
  const pageOffset = (currentPage - 1) * 20;

  return (
    <div className="space-y-4">
      <div className="text-sm font-medium text-muted-foreground">
        Avg Cost / Video:{" "}
        <span className="text-foreground font-semibold">{formatCents(avgCents)}</span>
      </div>

      {videos.length === 0 ? (
        <div className="py-8 text-center text-muted-foreground">No videos created yet</div>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">#</TableHead>
                <TableHead>Character / Story</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Scenes</TableHead>
                <TableHead className="text-right">Redos</TableHead>
                <TableHead className="text-right">Total Cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {videos.map((video, index) => (
                <TableRow key={video.job_id}>
                  <TableCell className="text-muted-foreground">{pageOffset + index + 1}</TableCell>
                  <TableCell>
                    <div className="font-medium">{video.profile_name}</div>
                    <div className="text-sm text-muted-foreground">{video.story_title}</div>
                  </TableCell>
                  <TableCell>{formatDate(video.created_at)}</TableCell>
                  <TableCell className="text-right">{Number(video.scene_count)}</TableCell>
                  <TableCell className="text-right">{Number(video.redo_count)}</TableCell>
                  <TableCell className="text-right">{formatCents(Number(video.total_cents))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="flex items-center justify-center gap-4 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <span className="text-sm text-muted-foreground">
              Page {currentPage} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
