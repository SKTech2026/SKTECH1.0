export type SyntheticOfficialRecord = {
  id: string;
  name: string;
  municipality: string;
  barangay: string;
  position: string;
  registeredAt: string;
};

export type SyntheticLgu = { name: string; barangays: string[] };

export type SyntheticPreviewQuery = {
  municipality?: string;
  barangay?: string;
  position?: string;
  search?: string;
  page?: number;
};

const positions = ["SK_CHAIRPERSON", "SK_COUNCILOR", "SK_SECRETARY", "SK_TREASURER"];

function matchesMunicipality(name: string, scope: string | undefined): boolean {
  return !scope || name === scope || (name === "City of Calapan" && scope === "Calapan City");
}

export function buildSyntheticPreview(
  records: SyntheticOfficialRecord[],
  lgus: SyntheticLgu[],
  query: SyntheticPreviewQuery = {},
  scopeMunicipality?: string,
) {
  const scopedLgus = lgus.filter((lgu) => matchesMunicipality(lgu.name, scopeMunicipality));
  const municipalityNames = scopedLgus.map((lgu) => lgu.name);
  const scopedRecords = records.filter((record) =>
    scopedLgus.some((lgu) =>
      record.municipality === lgu.name || (lgu.name === "City of Calapan" && record.municipality === "Calapan City"),
    ),
  );
  const municipality = municipalityNames.includes(query.municipality ?? "")
    ? query.municipality!
    : scopedLgus.length === 1
      ? scopedLgus[0].name
      : "";
  const barangays = municipality ? lgus.find((lgu) => lgu.name === municipality)?.barangays ?? [] : [];
  const barangay = barangays.includes(query.barangay ?? "") ? query.barangay! : "";
  const position = positions.includes(query.position ?? "") ? query.position! : "";
  const search = (query.search ?? "").trim().toLocaleLowerCase().slice(0, 100);
  const filtered = scopedRecords.filter((record) =>
    (!municipality || record.municipality === municipality || (municipality === "City of Calapan" && record.municipality === "Calapan City")) &&
    (!barangay || record.barangay === barangay) &&
    (!position || record.position === position) &&
    (!search || `${record.name} ${record.municipality} ${record.barangay}`.toLocaleLowerCase().includes(search)),
  );

  const pageSize = 25;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(pages, Math.max(1, Number.isFinite(query.page) ? Math.floor(query.page!) : 1));
  const byMunicipality = scopedLgus.map((lgu) => {
    const lguRecords = scopedRecords.filter((record) =>
      record.municipality === lgu.name || (lgu.name === "City of Calapan" && record.municipality === "Calapan City"),
    );
    return {
      name: lgu.name,
      barangays: lgu.barangays.length,
      registered: lguRecords.length,
      possible: lgu.barangays.length * 10,
      barangayStats: lgu.barangays.map((name) => ({
        name,
        registered: lguRecords.filter((record) => record.barangay === name).length,
      })),
    };
  });
  const byPosition = positions.map((name) => ({
    name,
    count: scopedRecords.filter((record) => record.position === name).length,
  }));
  const monthlyCounts = new Map<string, number>();
  for (const record of scopedRecords) {
    const month = record.registeredAt.slice(0, 7);
    monthlyCounts.set(month, (monthlyCounts.get(month) ?? 0) + 1);
  }
  const denominator = byMunicipality.reduce((total, row) => total + row.possible, 0);

  return {
    total: scopedRecords.length,
    denominator,
    coverage: denominator ? scopedRecords.length / denominator : 0,
    byMunicipality,
    byPosition,
    monthly: [...monthlyCounts].sort(([left], [right]) => left.localeCompare(right)).map(([month, count]) => ({ month, count })),
    filters: { municipalities: municipalityNames, barangays, positions },
    directory: {
      records: filtered.slice((page - 1) * pageSize, page * pageSize),
      total: filtered.length,
      page,
      pages,
      pageSize,
    },
  };
}