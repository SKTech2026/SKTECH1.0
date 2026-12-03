import { cookies } from "next/headers";
import type { Session } from "next-auth";
import { prisma } from "@/lib/db";
import { SIMULATION_MAX_AGE_SECONDS, canUseSimulation, isCurrentSimulationPrincipal, verifySimulationToken } from "./simulation-security";

export { canUseSimulation, isCurrentSimulationPrincipal, isSameOriginRequest, makeSimulationToken, verifySimulationToken } from "./simulation-security";

export const SIMULATION_COOKIE = "sktech.simulation";

export async function isSimulationAuthorized(session: Session | null): Promise<boolean> {
  if (!canUseSimulation(session)) return false;
  const principal = await prisma.user.findUnique({
    where: { id: session!.user.id },
    select: { id: true, role: true, status: true, municipalityPresidentId: true },
  });
  return isCurrentSimulationPrincipal(session, principal);
}

export async function isSimulationEnabled(session: Session | null): Promise<boolean> {
  if (!canUseSimulation(session)) return false;
  const jar = await cookies();
  if (!verifySimulationToken(jar.get(SIMULATION_COOKIE)?.value, session!.user.id, session!.authSessionId)) return false;
  return isSimulationAuthorized(session);
}

export const simulationCookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: SIMULATION_MAX_AGE_SECONDS };
