import { Role, UserStatus } from "@prisma/client";
import { getServerSession } from "next-auth";
import { NextRequest, NextResponse } from "next/server";

import { authOptions } from "@/lib/auth";
import { getDemoPreview } from "@/lib/demo-official-preview";
import { prisma } from "@/lib/db";
import { isSimulationEnabled } from "@/lib/simulation-session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if ((session.user.role !== Role.ADMIN && session.user.role !== Role.STAFF) || session.user.status !== UserStatus.APPROVED || !(await isSimulationEnabled(session))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const scopeMunicipality = session.user.role === Role.STAFF
    ? (session.user.municipalityPresidentId ? await prisma.municipality.findUnique({ where: { id: session.user.municipalityPresidentId }, select: { name: true } }) : null)?.name ?? "__unassigned__"
    : undefined;
  const params = request.nextUrl.searchParams;
  const page = Number(params.get("page") ?? "1");
  const preview = await getDemoPreview({
    municipality: params.get("municipality") ?? "",
    barangay: params.get("barangay") ?? "",
    position: params.get("position") ?? "",
    search: params.get("search") ?? "",
    page,
  }, scopeMunicipality);
  return NextResponse.json(preview, { headers: { "Cache-Control": "private, no-store" } });
}
