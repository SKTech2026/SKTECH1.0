import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { Role, UserStatus } from "@prisma/client";
import ts from "typescript";

const require = createRequire(import.meta.url);
const { getDemoPreview } = require("./synthetic-fixture.cjs");

const securitySource = readFileSync(new URL("../src/lib/simulation-security.ts", import.meta.url), "utf8");
const securityCode = ts.transpileModule(securitySource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const securityModule = { exports: {} };
const securityRequire = (specifier) => specifier === "./auth-config"
  ? { resolveAuthSecret: () => undefined }
  : createRequire(new URL("../src/lib/simulation-security.ts", import.meta.url))(specifier);
new Function("require", "module", "exports", securityCode)(securityRequire, securityModule, securityModule.exports);
const { canUseSimulation, isCurrentSimulationPrincipal, isSameOriginRequest, makeSimulationToken, verifySimulationToken } = securityModule.exports;

const readSource = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const simulationRoute = readSource("../src/app/api/simulation-mode/route.ts");
const simulationSettingsToggle = readSource("../src/components/demo/SimulationSettingsToggle.tsx");
const previewRoute = readSource("../src/app/api/admin/demo-preview/route.ts");
const logoutButton = readSource("../src/components/auth/LogoutConfirmButton.tsx");
const scanner = readSource("../src/app/mobile/staff-scanner/scanner-client.tsx");
const authConfig = readSource("../src/lib/auth.ts");
const simulationSession = readSource("../src/lib/simulation-session.ts");
const syntheticDb = readSource("../src/lib/synthetic-officials-db.ts");
const syntheticSeed = readSource("../scripts/synthetic-officials-db.cjs");
const syntheticSummary = readSource("../src/components/demo/SyntheticDataSummary.tsx");
const adminLayout = readSource("../src/app/dashboard/admin/layout.tsx");
const staffLayout = readSource("../src/app/dashboard/staff/layout.tsx");
const adminDashboard = readSource("../src/app/dashboard/admin/page.tsx");
const staffDashboard = readSource("../src/app/dashboard/staff/page.tsx");
const adminAnalytics = readSource("../src/app/dashboard/admin/analytics/page.tsx");
const provincialAnalytics = readSource("../src/app/dashboard/admin/analytics/provincial/page.tsx");
const staffAnalytics = readSource("../src/app/dashboard/staff/analytics/page.tsx");
const adminProfiling = readSource("../src/app/dashboard/admin/profiling/page.tsx");
const staffProfiling = readSource("../src/app/dashboard/staff/profiling/page.tsx");

test("provincial simulation totals and aggregates use the canonical dataset", () => {
  const preview = getDemoPreview({});

  assert.equal(preview.total, 480);
  assert.equal(preview.denominator, 4260);
  assert.equal(preview.coverage, 480 / 4260);
  assert.equal(preview.byMunicipality.length, 15);
  assert.equal(preview.byMunicipality.reduce((total, row) => total + row.registered, 0), preview.total);
  assert.equal(preview.byMunicipality.reduce((total, row) => total + row.possible, 0), preview.denominator);
  assert.equal(preview.byMunicipality.reduce((total, row) => total + row.barangays, 0), 426);
  assert.equal(preview.byPosition.reduce((total, row) => total + row.count, 0), preview.total);
  assert.equal(preview.directory.total, preview.total);
});

test("municipal scope cannot be widened by query filters", () => {
  const preview = getDemoPreview({ municipality: "Naujan", page: 1 }, "Bongabong");

  assert.deepEqual(preview.filters.municipalities, ["Bongabong"]);
  assert.equal(preview.byMunicipality.length, 1);
  assert.equal(preview.byMunicipality[0].name, "Bongabong");
  assert.equal(preview.denominator, preview.byMunicipality[0].barangays * 10);
  assert.ok(preview.directory.records.every((record) => record.municipality === "Bongabong"));
  assert.ok(preview.total < 480);
});

test("single-municipality scope exposes only its own barangay filters", () => {
  const preview = getDemoPreview({}, "Bongabong");
  assert.ok(preview.filters.barangays.length > 0);
  const selectedBarangay = preview.filters.barangays[0];
  const filtered = getDemoPreview({ barangay: selectedBarangay }, "Bongabong");
  assert.ok(filtered.directory.records.every((record) => record.municipality === "Bongabong" && record.barangay === selectedBarangay));
});

test("directory search and pagination return bounded consistent results", () => {
  const firstPage = getDemoPreview({ page: 1 });
  const secondPage = getDemoPreview({ page: 2 });
  const target = firstPage.directory.records[0];
  const search = getDemoPreview({ search: target.name, page: 1 });

  assert.equal(firstPage.directory.pageSize, 25);
  assert.equal(firstPage.directory.records.length, 25);
  assert.equal(secondPage.directory.page, 2);
  assert.equal(secondPage.directory.records.length, 25);
  assert.ok(!firstPage.directory.records.some((record) => record.id === secondPage.directory.records[0].id));
  assert.ok(search.directory.records.length > 0);
  assert.ok(search.directory.records.every((record) => record.name.toLowerCase().includes(target.name.toLowerCase())));
});

test("only approved administrators and municipality-assigned staff may simulate", () => {
  const base = {
    authSessionId: "login-a",
    user: {
      id: "user-a",
      role: Role.ADMIN,
      status: UserStatus.APPROVED,
      municipalityPresidentId: null,
    },
  };

  assert.equal(canUseSimulation(base), true);
  assert.equal(canUseSimulation({ ...base, user: { ...base.user, role: Role.OFFICIAL } }), false);
  assert.equal(canUseSimulation({ ...base, user: { ...base.user, status: UserStatus.PENDING } }), false);
  assert.equal(canUseSimulation({ ...base, authSessionId: "", user: { ...base.user, role: Role.STAFF, municipalityPresidentId: "mun-1" } }), false);
  assert.equal(canUseSimulation({ ...base, user: { ...base.user, role: Role.STAFF, municipalityPresidentId: null } }), false);
  assert.equal(canUseSimulation({ ...base, user: { ...base.user, role: Role.STAFF, municipalityPresidentId: "mun-1" } }), true);
});

test("signed simulation cookies reject tampering, account switches, session switches, and expiry", () => {
  const now = 1_800_000_000_000;
  const secret = "simulation-test-secret";
  const token = makeSimulationToken("user-a", "login-a", now, secret);
  const [payload, signature] = token.split(".");

  assert.equal(verifySimulationToken(token, "user-a", "login-a", now + 1, secret), true);
  assert.equal(verifySimulationToken(token, "user-b", "login-a", now + 1, secret), false);
  assert.equal(verifySimulationToken(token, "user-a", "login-b", now + 1, secret), false);
  assert.equal(verifySimulationToken(token, "user-a", "login-a", now + 4 * 60 * 60 * 1000, secret), false);
  assert.equal(verifySimulationToken(`${payload}.${signature[0] === "A" ? "B" : "A"}${signature.slice(1)}`, "user-a", "login-a", now + 1, secret), false);
  assert.equal(verifySimulationToken(token, "user-a", "login-a", now + 1, "different-secret"), false);
});

test("simulation APIs enforce same-origin activation and gate synthetic records", () => {
  assert.match(simulationRoute, /isSameOriginRequest\(origin, request\.url, request\.headers, canonicalOrigin\)/);
  assert.match(simulationRoute, /if \(!enabled\)[\s\S]*?maxAge: 0[\s\S]*?return response/);
  assert.match(simulationRoute, /if \(!\(await isSimulationAuthorized\(session\)\)\)/);
  assert.match(simulationRoute, /makeSimulationToken\(session!\.user\.id, session!\.authSessionId\)/);
  assert.match(simulationRoute, /Sign out and sign back in to refresh your session/);
  assert.match(simulationSettingsToggle, /result\?\.error/);
  assert.match(previewRoute, /getServerSession\(authOptions\)/);
  assert.match(previewRoute, /status: 401/);
  assert.match(previewRoute, /status: 403/);
  assert.match(previewRoute, /isSimulationEnabled\(session\)/);
  assert.match(previewRoute, /Cache-Control.*private, no-store/);
  assert.doesNotMatch(previewRoute, /prisma\.(?:sKOfficial|user|officialAttendance)\.(?:create|update|delete)/);
  assert.match(syntheticDb, /FROM capstone_demo\.synthetic_officials/);
  assert.match(syntheticDb, /WHERE is_synthetic IS TRUE/);
  assert.match(syntheticSeed, /ON CONFLICT \(id\) DO NOTHING/);
  assert.match(syntheticSeed, /DELETE FROM capstone_demo\.synthetic_officials WHERE is_synthetic IS TRUE/);
  assert.match(syntheticSummary, /Defense simulation/);
  assert.match(syntheticSummary, /Synthetic registration statistics/);
  assert.doesNotMatch(syntheticSeed, /INSERT INTO (?:public\.)?(?:"?SKOfficial|"?User)/i);
});

test("application logout clears simulation state before sign-out", () => {
  assert.match(logoutButton, /await clearSimulationCookie\(\);[\s\S]*?await signOut\(/);
  assert.match(scanner, /clearSimulationCookie\(\)\.finally\(\(\) => signOut\(/);
  assert.match(readSource("../src/lib/simulation-client.ts"), /enabled: false/);
});

test("session binding claim is generated at sign-in and survives JWT refreshes", () => {
  assert.match(authConfig, /token\.simulationSessionId = randomUUID\(\)/);
  assert.match(authConfig, /session\.authSessionId = typeof token\.simulationSessionId === "string" \? token\.simulationSessionId : ""/);
});

test("current role, approval, and municipality assignment are revalidated", () => {
  const session = {
    authSessionId: "login-a",
    user: { id: "staff-a", role: Role.STAFF, status: UserStatus.APPROVED, municipalityPresidentId: "mun-1" },
  };
  const principal = { id: "staff-a", role: Role.STAFF, status: UserStatus.APPROVED, municipalityPresidentId: "mun-1" };

  assert.equal(isCurrentSimulationPrincipal(session, principal), true);
  assert.equal(isCurrentSimulationPrincipal(session, { ...principal, municipalityPresidentId: "mun-2" }), false);
  assert.equal(isCurrentSimulationPrincipal(session, { ...principal, role: Role.OFFICIAL }), false);
  assert.equal(isCurrentSimulationPrincipal(session, { ...principal, status: UserStatus.INACTIVE }), false);
  assert.equal(isCurrentSimulationPrincipal(session, null), false);
});

test("same-origin checks accept trusted Railway forwarding and local requests only", () => {
  const railwayHeaders = new Headers({
    host: "sktech-production.up.railway.app",
    "x-forwarded-host": "sktech-ormin.com",
    "x-forwarded-proto": "https",
  });
  assert.equal(isSameOriginRequest("https://sktech-ormin.com", "http://10.0.0.4:3000/api/simulation-mode", railwayHeaders), true);
  assert.equal(isSameOriginRequest("https://sktech-ormin.com", "http://10.0.0.4:3000/api/simulation-mode", new Headers(), "https://sktech-ormin.com"), true);
  assert.equal(isSameOriginRequest("https://attacker.example", "http://10.0.0.4:3000/api/simulation-mode", railwayHeaders, "https://sktech-ormin.com"), false);
  assert.equal(isSameOriginRequest("https://attacker.example", "http://10.0.0.4:3000/api/simulation-mode", railwayHeaders), false);
  assert.equal(isSameOriginRequest("https://sktech-ormin.com", "http://10.0.0.4:3000/api/simulation-mode", new Headers({ "x-forwarded-host": "sktech-ormin.com" })), false);
  assert.equal(isSameOriginRequest("http://localhost:3001", "http://localhost:3001/api/simulation-mode", new Headers({ host: "localhost:3001" })), true);
  assert.equal(isSameOriginRequest(null, "http://localhost:3001/api/simulation-mode", new Headers()), false);
  assert.equal(isSameOriginRequest("not a url", "http://localhost:3001/api/simulation-mode", new Headers()), false);
});

test("simulation cookie uses secure attributes and the retired page has no navigation link", () => {
  assert.match(simulationSession, /httpOnly: true/);
  assert.match(simulationSession, /secure: process\.env\.NODE_ENV === "production"/);
  assert.match(simulationSession, /sameSite: "lax"/);
  assert.match(simulationSession, /maxAge: SIMULATION_MAX_AGE_SECONDS/);
  assert.equal(existsSync(new URL("../src/app/dashboard/admin/demo-preview/page.tsx", import.meta.url)), false);
  assert.doesNotMatch(adminLayout, /demo-preview|Demo Preview/);
  assert.doesNotMatch(staffLayout, /demo-preview|Demo Preview/);
});

test("supported views switch to simulation and retain genuine-data fallbacks", () => {
  for (const [path, source] of [
    ["administrator dashboard", adminDashboard],
    ["overall analytics", adminAnalytics],
    ["provincial analytics", provincialAnalytics],
    ["administrator profiling", adminProfiling],
    ["municipal dashboard", staffDashboard],
    ["municipal analytics", staffAnalytics],
    ["municipal profiling", staffProfiling],
  ]) {
    assert.match(source, /isSimulationEnabled/, `${path} must check the signed simulation state`);
  }
  for (const [path, source] of [
    ["administrator dashboard", adminDashboard],
    ["overall analytics", adminAnalytics],
    ["provincial analytics", provincialAnalytics],
    ["municipal dashboard", staffDashboard],
    ["municipal analytics", staffAnalytics],
  ]) assert.match(source, /getSyntheticSummary|SyntheticDataSummary/, `${path} must render shared database-backed summaries`);
  assert.match(adminProfiling, /showSyntheticData=\{simulationEnabled\}/);
  assert.match(staffProfiling, /showSyntheticData=\{simulationEnabled\}/);
  assert.match(adminDashboard, /prisma\.sKOfficial\.count/);
  assert.match(staffDashboard, /prisma\.sKOfficial\.count/);
  assert.match(provincialAnalytics, /getMunicipalityAnalytics\(\)/);
  assert.match(adminAnalytics, /DashboardHubPage/);
  assert.match(staffAnalytics, /DashboardHubPage/);
  assert.match(syntheticSummary, /row\.barangayStats\.map/);
});