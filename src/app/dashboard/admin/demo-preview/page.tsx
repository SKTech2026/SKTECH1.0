import { Role } from "@prisma/client";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/roleGuard";
import DemoPreviewClient from "./preview-client";

export const dynamic = "force-dynamic";

export default async function DemoPreviewPage() {
  const session = await getServerSession(authOptions);
  requireRole(session, [Role.ADMIN]);
  const genuineOfficialCount = await prisma.sKOfficial.count();
  return <DemoPreviewClient genuineOfficialCount={genuineOfficialCount} />;
}
