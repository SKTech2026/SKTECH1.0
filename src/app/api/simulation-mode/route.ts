import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { MAIN_PUBLIC_URL } from "@/lib/public-domains";
import { isSameOriginRequest, isSimulationAuthorized, makeSimulationToken, SIMULATION_COOKIE, simulationCookieOptions } from "@/lib/simulation-session";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const canonicalOrigin = process.env.NODE_ENV === "production" ? MAIN_PUBLIC_URL : undefined;
  if (!isSameOriginRequest(origin, request.url, request.headers, canonicalOrigin)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  let enabled: unknown;
  try { enabled = (await request.json() as { enabled?: unknown }).enabled; } catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }); }
  if (typeof enabled !== "boolean") return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const response = NextResponse.json({ enabled }, { headers: { "Cache-Control": "private, no-store" } });
  if (!enabled) {
    response.cookies.set(SIMULATION_COOKIE, "", { ...simulationCookieOptions, maxAge: 0 });
    return response;
  }
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Sign in to use simulation mode." }, { status: 401 });
  if (!session.authSessionId) return NextResponse.json({ error: "Sign out and sign back in to refresh your session." }, { status: 401 });
  if (!(await isSimulationAuthorized(session))) return NextResponse.json({ error: "Simulation is restricted to approved administrators and assigned municipal staff." }, { status: 403 });
  response.cookies.set(SIMULATION_COOKIE, makeSimulationToken(session!.user.id, session!.authSessionId), simulationCookieOptions);
  return response;
}
