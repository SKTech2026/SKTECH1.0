import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { isSimulationAuthorized, makeSimulationToken, SIMULATION_COOKIE, simulationCookieOptions } from "@/lib/simulation-session";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  let enabled: unknown;
  try { enabled = (await request.json() as { enabled?: unknown }).enabled; } catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }); }
  if (typeof enabled !== "boolean") return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const response = NextResponse.json({ enabled }, { headers: { "Cache-Control": "private, no-store" } });
  if (!enabled) {
    response.cookies.set(SIMULATION_COOKIE, "", { ...simulationCookieOptions, maxAge: 0 });
    return response;
  }
  const session = await getServerSession(authOptions);
  if (!(await isSimulationAuthorized(session))) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  response.cookies.set(SIMULATION_COOKIE, makeSimulationToken(session!.user.id, session!.authSessionId), simulationCookieOptions);
  return response;
}
