import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { appUpdates } from "@/lib/appUpdates";

/**
 * Returns the number of app update entries the current user has NOT yet viewed,
 * and a function to mark all current entries as viewed.
 */
export function useUnviewedUpdates() {
  const { user } = useAuth();
  const [unviewedCount, setUnviewedCount] = useState(0);

  const fetchUnviewedCount = useCallback(async () => {
    if (!user) {
      setUnviewedCount(0);
      return;
    }

    const { data, error } = await (supabase.from("update_views") as any)
      .select("update_date")
      .eq("user_id", user.id);

    if (error) {
      console.error("Failed to fetch update views:", error);
      return;
    }

    const viewedDates = new Set((data ?? []).map((r: any) => r.update_date));
    const allDates = appUpdates.map((u) => u.date);
    const uniqueDates = [...new Set(allDates)];
    const count = uniqueDates.filter((d) => !viewedDates.has(d)).length;
    setUnviewedCount(count);
  }, [user]);

  useEffect(() => {
    fetchUnviewedCount();
  }, [fetchUnviewedCount]);

  const markAllViewed = useCallback(async () => {
    if (!user) return;

    const allDates = [...new Set(appUpdates.map((u) => u.date))];

    // Fetch existing views to avoid duplicate inserts
    const { data: existing } = await (supabase.from("update_views") as any)
      .select("update_date")
      .eq("user_id", user.id);

    const viewedDates = new Set(
      (existing ?? []).map((r: any) => r.update_date)
    );
    const newDates = allDates.filter((d) => !viewedDates.has(d));

    if (newDates.length === 0) return;

    const rows = newDates.map((date) => ({
      user_id: user.id,
      update_date: date,
    }));

    const { error } = await (supabase.from("update_views") as any).insert(
      rows
    );

    if (error) {
      console.error("Failed to mark updates as viewed:", error);
      return;
    }

    setUnviewedCount(0);
  }, [user]);

  return { unviewedCount, markAllViewed, refetch: fetchUnviewedCount };
}
