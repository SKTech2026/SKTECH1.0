import { Role } from "@prisma/client";
import type { Session } from "next-auth";
import { prisma } from "@/lib/db";
import SimulationView from "./SimulationView";

export default async function SimulationPanel({ session, view }: { session: Session; view: "dashboard" | "analytics" | "directory" }) {
  const staffMunicipalityId = session.user.role === Role.STAFF ? session.user.municipalityPresidentId : null;
  if (session.user.role === Role.STAFF && !staffMunicipalityId) return null;
  const [municipality, genuineOfficialCount] = await Promise.all([
    staffMunicipalityId ? prisma.municipality.findUnique({ where: { id: staffMunicipalityId }, select: { name: true } }) : Promise.resolve(null),
    prisma.sKOfficial.count({ where: staffMunicipalityId ? { municipalityId: staffMunicipalityId } : undefined }),
  ]);
  if (staffMunicipalityId && !municipality) return null;
  return <SimulationView genuineOfficialCount={genuineOfficialCount} scopeLabel={municipality?.name ?? "Provincial"} view={view} />;
}
