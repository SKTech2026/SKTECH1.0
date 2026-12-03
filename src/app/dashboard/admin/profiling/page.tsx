import OfficialsPage from "@/app/dashboard/officials/page";
import { Role } from "@prisma/client";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { requireRole } from "@/lib/roleGuard";
import { isSimulationEnabled } from "@/lib/simulation-session";

export default async function AdminProfilingPage() {
  const session = requireRole(await getServerSession(authOptions), [Role.ADMIN]);
  const simulationEnabled = await isSimulationEnabled(session);
  return <OfficialsPage showSyntheticData={simulationEnabled} />;
}
