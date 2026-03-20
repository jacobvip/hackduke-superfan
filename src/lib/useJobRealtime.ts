import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Subscribes to realtime UPDATE events on a single generation_jobs row.
 * Calls onUpdate() whenever the row changes — use it to invalidate/refetch queries.
 */
export function useJobRealtime(jobId: string | undefined, onUpdate: () => void) {
  useEffect(() => {
    if (!jobId) return;

    const channel = supabase
      .channel(`job-${jobId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "generation_jobs",
          filter: `id=eq.${jobId}`,
        },
        () => onUpdate()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [jobId, onUpdate]);
}
