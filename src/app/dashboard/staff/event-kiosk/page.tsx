import { Role } from "@prisma/client";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";

import { authOptions } from "@/lib/auth";
import { requireRole } from "@/lib/roleGuard";

import EventKioskClient from "./kiosk-client";
import EventKioskMockPreview from "./mock-preview";

export const dynamic = "force-dynamic";

export default async function StaffEventKioskPage({ searchParams }: { searchParams?: Promise<{ preview?: string }> }) {
  const session = await getServerSession(authOptions);
  const authorized = requireRole(session, [Role.STAFF]);

  if (!authorized.user.municipalityPresidentId) {
    redirect("/unauthorized?error=staff_unassigned");
  }

  const params = await searchParams;
  // The preview is a separate, server-rendered component with no device or attendance code.
  if (params?.preview === "mock") return <EventKioskMockPreview />;
  return <EventKioskClient />;
}

