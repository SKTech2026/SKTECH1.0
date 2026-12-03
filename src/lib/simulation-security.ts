import { createHmac, timingSafeEqual } from "node:crypto";
import type { Session } from "next-auth";
import { Role, UserStatus } from "@prisma/client";
import { resolveAuthSecret } from "./auth-config";

export const SIMULATION_MAX_AGE_SECONDS = 60 * 60 * 4;

export type SimulationPrincipal = {
  id: string;
  role: Role;
  status: UserStatus;
  municipalityPresidentId: string | null;
};

export function canUseSimulation(session: Session | null): boolean {
  return Boolean(session?.user?.id && session.authSessionId && session.user.status === UserStatus.APPROVED &&
    (session.user.role === Role.ADMIN || session.user.role === Role.STAFF) &&
    (session.user.role !== Role.STAFF || session.user.municipalityPresidentId));
}

function signature(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(`simulation:${payload}`).digest("base64url");
}

export function makeSimulationToken(userId: string, authSessionId: string, now = Date.now(), secret = resolveAuthSecret(process.env)): string {
  if (!secret) throw new Error("Authentication secret is not configured.");
  if (!authSessionId) throw new Error("Authentication session is not available.");
  const payload = Buffer.from(JSON.stringify({ userId, authSessionId, expires: now + SIMULATION_MAX_AGE_SECONDS * 1000 })).toString("base64url");
  return `${payload}.${signature(payload, secret)}`;
}

export function verifySimulationToken(token: string | undefined, userId: string, authSessionId: string, now = Date.now(), secret = resolveAuthSecret(process.env)): boolean {
  if (!token || !secret || !authSessionId) return false;
  const [payload, mac, extra] = token.split(".");
  if (!payload || !mac || extra) return false;
  const expected = Buffer.from(signature(payload, secret));
  const supplied = Buffer.from(mac);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { userId?: string; authSessionId?: string; expires?: number };
    return parsed.userId === userId && parsed.authSessionId === authSessionId && typeof parsed.expires === "number" && parsed.expires > now && parsed.expires <= now + SIMULATION_MAX_AGE_SECONDS * 1000;
  } catch { return false; }
}

export function isCurrentSimulationPrincipal(session: Session | null, principal: SimulationPrincipal | null): boolean {
  if (!canUseSimulation(session) || !principal || principal.id !== session!.user.id) return false;
  if (principal.role !== session!.user.role || principal.status !== UserStatus.APPROVED) return false;
  return principal.role === Role.ADMIN || principal.municipalityPresidentId === session!.user.municipalityPresidentId;
}

export function isSameOriginRequest(
  origin: string | null,
  requestUrl: string,
  headers: Pick<Headers, "get">,
  canonicalOrigin?: string,
): boolean {
  if (!origin) return false;

  try {
    const suppliedOrigin = new URL(origin).origin;
    if (canonicalOrigin) return suppliedOrigin === new URL(canonicalOrigin).origin;

    const request = new URL(requestUrl);
    const forwardedHost = headers.get("x-forwarded-host")?.split(",")[0].trim();
    const host = forwardedHost || headers.get("host") || request.host;
    const forwardedProtocol = headers.get("x-forwarded-proto")?.split(",")[0].trim();
    const protocol = forwardedProtocol || request.protocol.slice(0, -1);
    if (protocol !== "http" && protocol !== "https") return false;

    return suppliedOrigin === new URL(`${protocol}://${host}`).origin;
  } catch {
    return false;
  }
}