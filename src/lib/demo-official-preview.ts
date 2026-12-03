/* eslint-disable @typescript-eslint/no-require-imports */
import type { OfficialPosition } from "@prisma/client";

const core = require("../../scripts/demo-officials-core.cjs") as {
  geography: { lgus: { name: string; barangays: string[] }[]; totalBarangays: number };
  generatePlan: (municipalities: DemoMunicipality[], officials: []) => { proposed: GeneratedOfficial[]; errors: string[] };
};

type DemoMunicipality = { id: string; name: string; province: string; barangays: { id: string; name: string }[] };
type GeneratedOfficial = {
  id: string; firstName: string; middleName: string; lastName: string;
  municipality: string; barangay: string; position: OfficialPosition; createdAt: Date;
};

export type DemoOfficial = {
  id: string; name: string; municipality: string; barangay: string;
  position: OfficialPosition; registeredAt: string;
};

const municipalities: DemoMunicipality[] = core.geography.lgus.map((lgu, index) => ({
  id: `preview-m-${index}`, name: lgu.name, province: "Oriental Mindoro",
  barangays: lgu.barangays.map((name, barangayIndex) => ({ id: `preview-b-${index}-${barangayIndex}`, name })),
}));

let cached: DemoOfficial[] | undefined;

export function getDemoOfficials(): readonly DemoOfficial[] {
  if (cached) return cached;
  const plan = core.generatePlan(municipalities, []);
  if (plan.errors.length || plan.proposed.length !== 3408) throw new Error("Canonical demonstration dataset is incomplete.");
  cached = plan.proposed.map((person) => ({
    id: person.id,
    name: `${person.firstName} ${person.middleName} ${person.lastName}`,
    municipality: person.municipality,
    barangay: person.barangay,
    position: person.position,
    registeredAt: person.createdAt.toISOString().slice(0, 10),
  }));
  return cached;
}

export function getDemoPreview(query: { municipality?: string; barangay?: string; position?: string; search?: string; page?: number }, scopeMunicipality?: string) {
  const names = core.geography.lgus.map((lgu) => lgu.name).filter((name) => !scopeMunicipality || name === scopeMunicipality || (name === "City of Calapan" && scopeMunicipality === "Calapan City"));
  const all = getDemoOfficials().filter((person) => names.includes(person.municipality));
  const municipality = names.includes(query.municipality ?? "") ? query.municipality! : "";
  const barangays = municipality ? core.geography.lgus.find((lgu) => lgu.name === municipality)?.barangays ?? [] : [];
  const barangay = barangays.includes(query.barangay ?? "") ? query.barangay! : "";
  const positions = ["SK_CHAIRPERSON", "SK_COUNCILOR", "SK_SECRETARY", "SK_TREASURER"];
  const position = positions.includes(query.position ?? "") ? query.position! : "";
  const search = (query.search ?? "").trim().toLocaleLowerCase().slice(0, 100);
  const filtered = all.filter((person) =>
    (!municipality || person.municipality === municipality) &&
    (!barangay || person.barangay === barangay) &&
    (!position || person.position === position) &&
    (!search || `${person.name} ${person.municipality} ${person.barangay}`.toLocaleLowerCase().includes(search)));
  const pageSize = 25;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(pages, Math.max(1, Number.isFinite(query.page) ? Math.floor(query.page!) : 1));
  const byMunicipality = core.geography.lgus.filter((lgu) => names.includes(lgu.name)).map((lgu) => {
    const records = all.filter((person) => person.municipality === lgu.name);
    return { name: lgu.name, barangays: lgu.barangays.length, registered: records.length,
      possible: lgu.barangays.length * 10, barangayStats: lgu.barangays.map((name) => ({ name, registered: records.filter((person) => person.barangay === name).length })) };
  });
  const byPosition = positions.map((name) => ({ name, count: all.filter((person) => person.position === name).length }));
  const monthly = new Map<string, number>();
  for (const person of all) {
    const month = person.registeredAt.slice(0, 7);
    monthly.set(month, (monthly.get(month) ?? 0) + 1);
  }
  const denominator = byMunicipality.reduce((total, row) => total + row.possible, 0);
  return { total: all.length, denominator, coverage: denominator ? all.length / denominator : 0,
    byMunicipality, byPosition, monthly: [...monthly].sort(([a], [b]) => a.localeCompare(b)).map(([month, count]) => ({ month, count })),
    filters: { municipalities: names, barangays, positions },
    directory: { records: filtered.slice((page - 1) * pageSize, page * pageSize), total: filtered.length, page, pages, pageSize } };
}
