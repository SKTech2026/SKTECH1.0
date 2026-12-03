import { DashboardHubPage } from "@/components/dashboard/feature-hub";
import { Role } from "@prisma/client";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { requireRole } from "@/lib/roleGuard";
import { isSimulationEnabled } from "@/lib/simulation-session";
import { prisma } from "@/lib/db";
import { getSyntheticSummary } from "@/lib/synthetic-officials-db";
import SyntheticDataSummary from "@/components/demo/SyntheticDataSummary";

export default async function StaffAnalyticsHub() {
  const session = requireRole(await getServerSession(authOptions), [Role.STAFF]);
  const simulationEnabled = await isSimulationEnabled(session);
  const municipality = simulationEnabled && session.user.municipalityPresidentId
    ? await prisma.municipality.findUnique({ where: { id: session.user.municipalityPresidentId }, select: { name: true } })
    : null;
  const syntheticSummary = municipality ? await getSyntheticSummary(municipality.name) : null;
  return <div className="space-y-5">{syntheticSummary ? <SyntheticDataSummary summary={syntheticSummary} detail /> : null}<DashboardHubPage title="Analytics & Reports" description="Municipality scoped monitoring." scope="Staff" features={[
  { title: "KK Analytics", description: "Aggregate youth participation for your municipality.", href: "/dashboard/staff/kk-analytics" },
  { title: "Attendance Monitor", description: "Monitor event attendance and logs.", href: "/dashboard/staff/attendance-monitoring" },
  { title: "Events", description: "Review municipal events and activity.", href: "/dashboard/staff/events" },
]} /></div>;
}
