/* eslint-disable @typescript-eslint/no-require-imports */
const core = require('./demo-officials-core.cjs');
require('@next/env').loadEnvConfig(process.cwd());

const mode = process.argv[2];
const apply = process.argv.includes('--apply');
const confirmedSeed = process.argv.includes('--confirm-capstone-demo-write');
const confirmedCleanup = process.argv.includes('--confirm-synthetic-cleanup');

function buildPlan() {
  const municipalities = core.geography.lgus.map((lgu, municipalityIndex) => ({
    id: `synthetic-m-${municipalityIndex}`,
    name: lgu.name,
    province: 'Oriental Mindoro',
    barangays: lgu.barangays.map((name, barangayIndex) => ({
      id: `synthetic-b-${municipalityIndex}-${barangayIndex}`,
      name,
    })),
  }));
  const plan = core.generateSyntheticPlan(municipalities, []);
  if (plan.errors.length || plan.proposed.length !== core.SYNTHETIC_PROFILE_COUNT || core.geography.totalBarangays !== 426) {
    throw new Error('The deterministic canonical dataset failed validation.');
  }
  return plan.proposed.map((person) => ({
    id: person.id,
    displayName: `${person.firstName} ${person.middleName} ${person.lastName}`,
    municipality: person.municipality,
    barangay: person.barangay,
    position: person.position,
    registrationDate: person.createdAt.toISOString().slice(0, 10),
  }));
}

function validateTarget() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required for an applied operation.');
  const url = new URL(connectionString);
  const railwayHost = url.hostname.endsWith('.proxy.rlwy.net') || url.hostname.endsWith('.railway.internal');
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !railwayHost || /supabase/i.test(url.hostname)) {
    throw new Error('Refusing to write: DATABASE_URL must target the existing Railway PostgreSQL service.');
  }
  return connectionString;
}

function parameterizedInsert(rows) {
  const values = [];
  const tuples = rows.map((row) => {
    const offset = values.length;
    values.push(row.id, row.displayName, row.municipality, row.barangay, row.position, row.registrationDate);
    return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}, TRUE)`;
  });
  return {
    text: `INSERT INTO capstone_demo.synthetic_officials (id, display_name, municipality, barangay, position, simulated_registration_date, is_synthetic) VALUES ${tuples.join(', ')} ON CONFLICT (id) DO NOTHING`,
    values,
  };
}

async function seed(rows, connectionString) {
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString, max: 1 });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const before = await client.query(
      'SELECT COUNT(*) FILTER (WHERE is_synthetic IS TRUE)::int AS synthetic_count, COUNT(*) FILTER (WHERE is_synthetic IS NOT TRUE)::int AS genuine_count FROM capstone_demo.synthetic_officials',
    );
    const syntheticCount = before.rows[0].synthetic_count;
    if (before.rows[0].genuine_count !== 0 || ![0, 3408, rows.length].includes(syntheticCount)) {
      throw new Error('Unexpected rows exist in the isolated testing table; transaction will roll back.');
    }
    const removed = await client.query('DELETE FROM capstone_demo.synthetic_officials WHERE is_synthetic IS TRUE');
    let inserted = 0;
    for (let index = 0; index < rows.length; index += 200) {
      const batch = rows.slice(index, index + 200);
      const result = await client.query(parameterizedInsert(batch));
      inserted += result.rowCount ?? 0;
    }
    const ids = rows.map((row) => row.id);
    const existing = await client.query(
      'SELECT id, display_name, municipality, barangay, position, simulated_registration_date::text AS registration_date, is_synthetic FROM capstone_demo.synthetic_officials WHERE id = ANY($1::text[])',
      [ids],
    );
    const byId = new Map(existing.rows.map((row) => [row.id, row]));
    for (const expected of rows) {
      const actual = byId.get(expected.id);
      if (!actual || actual.is_synthetic !== true || actual.display_name !== expected.displayName ||
          actual.municipality !== expected.municipality || actual.barangay !== expected.barangay ||
          actual.position !== expected.position || actual.registration_date.slice(0, 10) !== expected.registrationDate) {
        throw new Error('A conflicting dataset row was found; transaction will roll back.');
      }
    }
    const total = await client.query('SELECT COUNT(*)::int AS count FROM capstone_demo.synthetic_officials WHERE is_synthetic IS TRUE');
    if (total.rows[0].count !== rows.length) throw new Error('Unexpected synthetic rows exist; transaction will roll back.');
    await client.query('COMMIT');
    console.log(JSON.stringify({ operation: 'seed', removed: removed.rowCount ?? 0, inserted, existingVerified: rows.length - inserted, totalVerified: rows.length }));
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

async function cleanup(connectionString) {
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString, max: 1 });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query('DELETE FROM capstone_demo.synthetic_officials WHERE is_synthetic IS TRUE');
    await client.query('COMMIT');
    console.log(JSON.stringify({ operation: 'cleanup', removed: result.rowCount ?? 0, tablePreserved: true }));
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

async function main() {
  if (mode !== 'seed' && mode !== 'cleanup') throw new Error('Use seed or cleanup.');
  if (mode === 'seed' && apply && !confirmedSeed) throw new Error('Seed writes require --apply --confirm-capstone-demo-write.');
  if (mode === 'cleanup' && apply && !confirmedCleanup) throw new Error('Cleanup requires --apply --confirm-synthetic-cleanup.');

  const rows = mode === 'seed' ? buildPlan() : null;
  if (!apply) {
    console.log(JSON.stringify({ operation: mode, dryRun: true, proposed: rows?.length, canonicalLgus: core.geography.lgus.length, canonicalBarangays: core.geography.totalBarangays }));
    return;
  }

  const connectionString = validateTarget();
  if (mode === 'seed') await seed(rows, connectionString);
  else await cleanup(connectionString);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Synthetic dataset operation failed.');
  process.exitCode = 1;
});