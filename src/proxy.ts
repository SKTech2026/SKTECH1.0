

import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { KK_PORTAL_PUBLIC_URL, MAIN_PUBLIC_URL } from "@/lib/public-domains";
import { resolveAuthSecret } from "@/lib/auth-config";

type AppRole = "ADMIN" | "STAFF" | "OFFICIAL" | "KK_MEMBER";
type AppStatus = "PENDING" | "APPROVED" | "REJECTED" | "INACTIVE" | "TERMINATED";
type RoleRule = {
  prefix:
    | "/dashboard/admin"
    | "/dashboard/staff"
    | "/dashboard/official"
    | "/dashboard/officials"
    | "/dashboard/kk-member"
    | "/dashboard/events"
    | "/dashboard/scan"
    | "/mobile/staff"
    | "/mobile/staff-scanner"
    | "/mobile/official";
  allowed: AppRole[];
  requiresApproved?: boolean;
  pendingAllowedPaths?: string[];
};

const ROLE_RULES: RoleRule[] = [
  { prefix: "/dashboard/kk-member", allowed: ["KK_MEMBER"], requiresApproved: true },
  { prefix: "/dashboard/admin", allowed: ["ADMIN"], requiresApproved: true },
  { prefix: "/dashboard/staff", allowed: ["STAFF"], requiresApproved: true },
  {
    prefix: "/dashboard/official",
    allowed: ["OFFICIAL"],
    requiresApproved: false,
    pendingAllowedPaths: ["/dashboard/official", "/dashboard/official/admission"],
  },
  { prefix: "/dashboard/officials", allowed: ["ADMIN", "STAFF"], requiresApproved: true },
  { prefix: "/dashboard/events", allowed: ["ADMIN", "STAFF"], requiresApproved: true },
  { prefix: "/dashboard/scan", allowed: ["ADMIN", "STAFF"], requiresApproved: true },
  { prefix: "/mobile/staff", allowed: ["STAFF"], requiresApproved: true },
  { prefix: "/mobile/staff-scanner", allowed: ["STAFF"], requiresApproved: true },
  {
    prefix: "/mobile/official",
    allowed: ["OFFICIAL"],
    requiresApproved: false,
    pendingAllowedPaths: [
      "/mobile/official",
      "/mobile/official/admission",
      "/mobile/official/profile",
      "/mobile/official/facial-registration",
    ],
  },
];

function matchRoleRule(pathname: string): RoleRule | undefined {
  return ROLE_RULES.find(
    (rule) => pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`),
  );
}

function normalizedHost(value: string | null): string {
  return (value ?? "").split(",")[0].trim().toLowerCase().replace(/:\d+$/, "");
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const host = normalizedHost(request.headers.get("x-forwarded-host") || request.headers.get("host"));
  const kkHosts = new Set(["kk-portal.sktech-ormin.com", "kk.sktech-ormin.com", "sktech-kk-portal.com", "www.sktech-kk-portal.com"]);

  if (pathname === "/" && kkHosts.has(host)) {
    return NextResponse.redirect(new URL(`/kk${request.nextUrl.search}`, `https://${host}`));
  }

  if (
    (host === new URL(MAIN_PUBLIC_URL).hostname || (kkHosts.has(host) && host !== new URL(KK_PORTAL_PUBLIC_URL).hostname)) &&
    /^\/kk\/join\/[^/]+$/.test(pathname)
  ) {
    return NextResponse.redirect(`${KK_PORTAL_PUBLIC_URL}${pathname}${request.nextUrl.search}`, 307);
  }

  const roleRule = matchRoleRule(pathname);
  if (!roleRule) {
    return NextResponse.next();
  }

  const token = await getToken({
    req: request,
    secret: resolveAuthSecret(process.env),
  });

  if (!token) {
    const signInUrl = new URL(
      roleRule.prefix === "/dashboard/official" || roleRule.prefix === "/mobile/official" ? "/official/auth" : roleRule.prefix === "/dashboard/kk-member" ? "/kk/login" : "/login",
      request.url,
    );
    if (
      roleRule.allowed.length === 1 &&
      (roleRule.allowed[0] === "ADMIN" || roleRule.allowed[0] === "STAFF")
    ) {
      signInUrl.searchParams.set("role", roleRule.allowed[0]);
    }
    signInUrl.searchParams.set(
      "callbackUrl",
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
    );
    return NextResponse.redirect(signInUrl);
  }

  const role = token.role as AppRole | undefined;
  const status = token.status as AppStatus | undefined;
  const municipalityPresidentId = token.municipalityPresidentId as string | null | undefined;

  if (!role || !roleRule.allowed.includes(role)) {
    return NextResponse.redirect(new URL("/unauthorized", request.url));
  }

  if (status === "TERMINATED") {
    const loginPath = role === "OFFICIAL" ? "/official/auth" : role === "KK_MEMBER" ? "/kk/login" : "/login";
    return NextResponse.redirect(new URL(`${loginPath}?error=account_terminated`, request.url));
  }

  if (roleRule.prefix === "/dashboard/staff" && role === "STAFF" && !municipalityPresidentId) {
    const allowedWithoutMunicipality =
      pathname === "/dashboard/staff" || pathname.startsWith("/dashboard/staff/settings");

    if (!allowedWithoutMunicipality) {
      return NextResponse.redirect(new URL("/unauthorized?error=staff_unassigned", request.url));
    }
  }

  if ((roleRule.prefix === "/dashboard/official" || roleRule.prefix === "/mobile/official") && role === "OFFICIAL" && status !== "APPROVED") {
    if (status !== "PENDING") {
      return NextResponse.redirect(new URL("/official/auth?error=official_blocked", request.url));
    }
    const allowedPendingPath = (roleRule.pendingAllowedPaths ?? []).some(
      (allowedPath) =>
        pathname === allowedPath,
    );

    if (!allowedPendingPath) {
      return NextResponse.redirect(new URL(roleRule.prefix, request.url));
    }

    return NextResponse.next();
  }

  if (roleRule.requiresApproved && status !== "APPROVED") {
    const errorCode = role === "OFFICIAL" ? "official_pending" : "account_not_approved";
    const loginPath = role === "KK_MEMBER" ? "/kk/login" : role === "OFFICIAL" ? "/official/auth" : "/login";
    return NextResponse.redirect(new URL(`${loginPath}?error=${errorCode}`, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/kk/join/:code",
    "/dashboard/admin/:path*",
    "/dashboard/staff/:path*",
    "/dashboard/official/:path*",
    "/dashboard/officials/:path*",
    "/dashboard/kk-member/:path*",
    "/dashboard/events/:path*",
    "/dashboard/scan/:path*",
    "/mobile/staff/:path*",
    "/mobile/staff-scanner/:path*",
    "/mobile/official/:path*",
  ],
};
