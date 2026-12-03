/* eslint-disable @typescript-eslint/no-require-imports */
const { loadData, syncGeography } = require('../prisma/seed-geography-only.js');
const { validateTarget } = require('./demo-officials-core.cjs');

async function main() {
  const apply = process.argv.includes('--apply');
  if (apply && !process.argv.includes('--confirm-demo-write')) throw new Error('Demo geography write confirmation required.');
  const url = validateTarget(process.env);
  const { PrismaClient } = require('@prisma/client');
  const { PrismaPg } = require('@prisma/adapter-pg');
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString:url, max:3 });
  const db = new PrismaClient({ adapter:new PrismaPg(pool) });
  try {
    const summary = apply
      ? await db.$transaction(tx => syncGeography(tx,loadData(),true),{timeout:60000})
      : await syncGeography(db,loadData(),false);
    console.log(JSON.stringify(summary,null,2));
  } finally { await db.$disconnect(); await pool.end(); }
}
main().catch(() => { console.error('Demo geography operation failed; connection details are suppressed.'); process.exitCode=1; });
