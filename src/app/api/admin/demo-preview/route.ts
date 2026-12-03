import { Role, UserStatus } from "@prisma/client";
import { getServerSession } from "next-auth";
import { NextRequest, NextResponse } from "next/server";

import { authOptions } from "@/lib/auth";
import { getDemoPreview } from "@/lib/demo-official-preview";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== Role.ADMIN || session.user.status !== UserStatus.APPROVED) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const params = request.nextUrl.searchParams;
  const page = Number(params.get("page") ?? "1");
  const preview = getDemoPreview({
    municipality: params.get("municipality") ?? "",
    barangay: params.get("barangay") ?? "",
    position: params.get("position") ?? "",
    search: params.get("search") ?? "",
    page,
  });
  return NextResponse.json(preview, { headers: { "Cache-Control": "private, no-store" } });
}
