import { useEffect } from "react";
import { Megaphone } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { appUpdates } from "@/lib/appUpdates";
import { useUnviewedUpdates } from "@/hooks/useUnviewedUpdates";

function formatDate(dateStr: string): string {
  const date = new Date(dateStr + "T12:00:00");
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function isRecent(dateStr: string): boolean {
  const diffMs = Date.now() - new Date(dateStr + "T12:00:00").getTime();
  return diffMs < 7 * 24 * 60 * 60 * 1000; // within 7 days
}

export default function AppUpdates() {
  const { markAllViewed } = useUnviewedUpdates();

  useEffect(() => {
    markAllViewed();
  }, [markAllViewed]);

  return (
    <div>
      <div className="flex items-center gap-3 mb-2">
        <Megaphone className="h-7 w-7 text-sidebar-primary" />
        <h1 className="text-2xl font-bold">App Updates</h1>
      </div>
      <p className="text-muted-foreground mb-8">
        See what's new in Superfan Studio. We update this page every time we
        ship improvements so you always know what's changed.
      </p>

      <div className="space-y-6">
        {appUpdates.map((update, idx) => (
          <Card key={update.date + idx}>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <CardTitle className="text-lg">{update.title}</CardTitle>
                <div className="flex items-center gap-2">
                  {isRecent(update.date) && (
                    <Badge variant="default" className="text-xs">
                      New
                    </Badge>
                  )}
                  <Badge variant="outline" className="text-xs font-normal">
                    {formatDate(update.date)}
                  </Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {update.changes.map((change, changeIdx) => (
                  <li
                    key={changeIdx}
                    className="flex items-start gap-2 text-sm text-muted-foreground"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-sidebar-primary shrink-0" />
                    <span>{change}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
