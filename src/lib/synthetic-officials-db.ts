/* eslint-disable @typescript-eslint/no-require-imports */
import { prisma } from "@/lib/db";
import { buildSyntheticPreview, type SyntheticOfficialRecord, type SyntheticPreviewQuery } from "./synthetic-officials-analytics";

const core = require("../../scripts/demo-officials-core.cjs") as {
  geography: { lgus: { name: string; barangays: string[] }[] };
};

export const syntheticLgus = core.geography.lgus;

export async function getSyntheticOfficials(scopeMunicipality?: string): Promise<SyntheticOfficialRecord[]> {
  const scope = scopeMunicipality ?? null;
  return prisma.$queryRaw<SyntheticOfficialRecord[]>`
    SELECT
      id,
      display_name AS name,
      municipality,
      barangay,
      position,
      TO_CHAR(simulated_registration_date, 'YYYY-MM-DD') AS "registeredAt"
    FROM capstone_demo.synthetic_officials
    WHERE is_synthetic IS TRUE
      AND (
        ${scope}::text IS NULL
        OR municipality = ${scope}
        OR (${scope}::text = 'Calapan City' AND municipality = 'City of Calapan')
      )
    ORDER BY municipality, barangay, display_name
  `;
}

export async function getSyntheticPreview(query: SyntheticPreviewQuery = {}, scopeMunicipality?: string) {
  const records = await getSyntheticOfficials(scopeMunicipality);
  return buildSyntheticPreview(records, syntheticLgus, query, scopeMunicipality);
}

export async function getSyntheticSummary(scopeMunicipality?: string) {
  const records = await getSyntheticOfficials(scopeMunicipality);
  const { directory: _directory, filters: _filters, ...summary } = buildSyntheticPreview(records, syntheticLgus, {}, scopeMunicipality);
  return summary;
}