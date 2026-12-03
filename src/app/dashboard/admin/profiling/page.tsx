import OfficialsPage from "@/app/dashboard/officials/page";
import { Role } from "@prisma/client";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { requireRole } from "@/lib/roleGuard";
import { isSimulationEnabled } from "@/lib/simulation-session";
import SimulationPanel from "@/components/demo/SimulationPanel";

export default async function AdminProfilingPage() {
  const session = requireRole(await getServerSession(authOptions), [Role.ADMIN]);
  if (await isSimulationEnabled(session)) return <SimulationPanel session={session} view="directory" />;
  return <OfficialsPage />;
}
