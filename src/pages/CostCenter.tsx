import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OverviewTab } from "@/components/cost-center/OverviewTab";
import { ByApiTab } from "@/components/cost-center/ByApiTab";
import { ByVideoTab } from "@/components/cost-center/ByVideoTab";

export default function CostCenter() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Cost Center</h1>
      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="by_api">By API</TabsTrigger>
          <TabsTrigger value="by_video">By Video</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          <OverviewTab />
        </TabsContent>
        <TabsContent value="by_api">
          <ByApiTab />
        </TabsContent>
        <TabsContent value="by_video">
          <ByVideoTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
