import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { Card, CardContent } from "@/components/ui/card";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/ui/toggle-group";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";

type Period = "daily" | "weekly" | "monthly";

interface OverviewData {
  kpis: {
    today_cents: string | number;
    week_cents: string | number;
    month_cents: string | number;
    avg_cost_per_video_cents: string | number;
    total_videos: string | number;
  };
  trend: Array<{
    period_label: string;
    total_cents: string | number;
  }>;
  top_drivers: Array<{
    provider: string;
    description: string;
    percentage: string | number;
    cost_cents: string | number;
  }>;
}

function formatDollars(cents: string | number): string {
  return `$${(Number(cents) / 100).toFixed(2)}`;
}

interface KpiCardProps {
  label: string;
  value: string;
}

function KpiCard({ label, value }: KpiCardProps) {
  return (
    <Card className="flex-1 min-w-0">
      <CardContent className="pt-6 pb-4 px-4">
        <p className="text-sm text-muted-foreground mb-1">{label}</p>
        <p className="text-2xl font-bold truncate">{value}</p>
      </CardContent>
    </Card>
  );
}

export function OverviewTab() {
  const [period, setPeriod] = useState<Period>("daily");

  const { data, isLoading } = useQuery<OverviewData>({
    queryKey: ["cost-analytics", "overview", period],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke(
        "get-cost-analytics",
        { body: { tab: "overview", period } }
      );
      if (error) throw error;
      return data as OverviewData;
    },
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="py-8 text-center text-muted-foreground">Loading...</div>
    );
  }

  const hasData =
    data &&
    (Number(data.kpis?.total_videos) > 0 ||
      (data.trend && data.trend.length > 0));

  if (!hasData) {
    return (
      <div className="py-12 text-center text-muted-foreground">
        No data yet — costs will appear here after your first video
      </div>
    );
  }

  const trendData = (data.trend ?? []).map((row) => ({
    ...row,
    total_cents: Number(row.total_cents),
  }));

  const maxPct = Math.max(
    1,
    ...((data.top_drivers ?? []).map((d) => Number(d.percentage)))
  );

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="flex flex-wrap gap-3">
        <KpiCard label="Today" value={formatDollars(data.kpis.today_cents)} />
        <KpiCard label="This Week" value={formatDollars(data.kpis.week_cents)} />
        <KpiCard
          label="This Month"
          value={formatDollars(data.kpis.month_cents)}
        />
        <KpiCard
          label="Avg Cost / Video"
          value={formatDollars(data.kpis.avg_cost_per_video_cents)}
        />
        <KpiCard
          label="Total Videos"
          value={String(Number(data.kpis.total_videos))}
        />
      </div>

      {/* Period toggle + chart */}
      <Card>
        <CardContent className="pt-4">
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm font-medium">Spend Over Time</p>
            <ToggleGroup
              type="single"
              value={period}
              onValueChange={(val) => val && setPeriod(val as Period)}
              size="sm"
            >
              <ToggleGroupItem value="daily">Daily</ToggleGroupItem>
              <ToggleGroupItem value="weekly">Weekly</ToggleGroupItem>
              <ToggleGroupItem value="monthly">Monthly</ToggleGroupItem>
            </ToggleGroup>
          </div>
          {trendData.length === 0 ? (
            <div className="h-[300px] flex items-center justify-center text-muted-foreground text-sm">
              No trend data for this period
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={trendData}>
                <XAxis
                  dataKey="period_label"
                  tick={{ fontSize: 12 }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12 }}
                  tickFormatter={(v) => `$${(v / 100).toFixed(0)}`}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  formatter={(value: number) => [
                    `$${(value / 100).toFixed(2)}`,
                    "Spend",
                  ]}
                />
                <Bar dataKey="total_cents" fill="#8884d8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Top Cost Drivers */}
      {data.top_drivers && data.top_drivers.length > 0 && (
        <Card>
          <CardContent className="pt-4">
            <p className="text-sm font-medium mb-3">Top Cost Drivers</p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Provider</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Share</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.top_drivers.map((driver, idx) => {
                  const pct = Number(driver.percentage);
                  return (
                    <TableRow key={idx}>
                      <TableCell className="font-medium">
                        {driver.provider}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {driver.description}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="h-2 rounded bg-muted flex-1 max-w-[120px]">
                            <div
                              className="h-2 rounded bg-primary"
                              style={{ width: `${(pct / maxPct) * 100}%` }}
                            />
                          </div>
                          <span className="text-xs text-muted-foreground w-10">
                            {pct.toFixed(1)}%
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        {formatDollars(driver.cost_cents)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
