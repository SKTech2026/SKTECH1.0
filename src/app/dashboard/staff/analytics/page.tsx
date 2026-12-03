import { DashboardHubPage } from "@/components/dashboard/feature-hub";
import { Role } from "@prisma/client";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { requireRole } from "@/lib/roleGuard";
import { isSimulationEnabled } from "@/lib/simulation-session";
import SimulationPanel from "@/components/demo/SimulationPanel";
export default async function StaffAnalyticsHub() { const session = requireRole(await getServerSession(authOptions), [Role.STAFF]); if (await isSimulationEnabled(session)) return <SimulationPanel session={session} view="analytics" />; return <DashboardHubPage title="Analytics & Reports" description="Municipality scoped monitoring." scope="Staff" features={[
  { title: "KK Analytics", description: "Aggregate youth participation for your municipality.", href: "/dashboard/staff/kk-analytics" },
  { title: "Attendance Monitor", description: "Monitor event attendance and logs.", href: "/dashboard/staff/attendance-monitoring" },
  { title: "Events", description: "Review municipal events and activity.", href: "/dashboard/staff/events" },
]} />; }
