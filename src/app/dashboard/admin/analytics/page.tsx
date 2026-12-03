import { DashboardHubPage } from "@/components/dashboard/feature-hub";
import { Role } from "@prisma/client";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { requireRole } from "@/lib/roleGuard";
import { isSimulationEnabled } from "@/lib/simulation-session";
import { getSyntheticSummary } from "@/lib/synthetic-officials-db";
import SyntheticDataSummary from "@/components/demo/SyntheticDataSummary";

export default async function AdminAnalyticsHub() {
  const session = requireRole(await getServerSession(authOptions), [Role.ADMIN]);
  const simulationEnabled = await isSimulationEnabled(session);
  const syntheticSummary = simulationEnabled ? await getSyntheticSummary() : null;
  return <div className="space-y-5">{syntheticSummary ? <SyntheticDataSummary summary={syntheticSummary} detail /> : null}<DashboardHubPage title="Overall Analytics" description="Provincial monitoring and reports." scope="Admin only" features={[
  { title: "Provincial Analytics", description: "Official coverage, activity, and municipality trends.", href: "/dashboard/admin/analytics/provincial" },
  { title: "KK Analytics", description: "Aggregate youth registry and participation insights.", href: "/dashboard/admin/kk-analytics" },
  { title: "Compliance Analytics", description: "Compliance indicators and reports.", href: "/dashboard/admin/compliance" },
  { title: "Geographic Coverage", description: "Municipality coverage in the provincial view.", href: "/dashboard/admin/analytics/provincial" },
  { title: "Event Activity", description: "Provincial events and participation.", href: "/dashboard/admin/events" },
]} /></div>;
}
