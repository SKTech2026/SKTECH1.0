/* eslint-disable @typescript-eslint/no-require-imports */
const core = require('./demo-officials-core.cjs');
const mode = process.argv[2] || 'plan';
const apply = process.argv.includes('--apply');
const confirm = process.argv.includes('--confirm-demo-write');

async function main() {
  if (!['plan','seed','verify','cleanup'].includes(mode)) throw new Error('Unknown command.');
  if (apply && !confirm) throw new Error('Writes require --apply --confirm-demo-write.');
  const url = core.validateTarget(process.env);
  const { PrismaClient } = require('@prisma/client');
  const { PrismaPg } = require('@prisma/adapter-pg');
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString:url, max:3 });
  const db = new PrismaClient({ adapter:new PrismaPg(pool) });
  try {
    const municipalities = await db.municipality.findMany({ where:{ province:'Oriental Mindoro' }, select:{ id:true,name:true,province:true,barangays:{select:{id:true,name:true}} } });
    const officials = await db.sKOfficial.findMany({ select:{id:true,email:true,firstName:true,middleName:true,lastName:true,barangayId:true,municipalityId:true,position:true,userId:true} });
    const plan = core.generatePlan(municipalities,officials);
    const report = { environment:'sktech-capstone-demo', mode, dryRun:!apply, municipalities:municipalities.length,
      canonicalBarangays:core.geography.totalBarangays, matchedCanonicalBarangays:core.canonicalMatches(municipalities).result.length,
      denominator:plan.denominator,targetCoverage:.8,targetTotal:plan.target,
      existingGenuine:plan.existingGenuine,existingCanonical:plan.existingCanonical,
      existingSynthetic:plan.existingSynthetic,proposed:plan.proposed.length,
      expectedDashboardTotal:plan.expectedTotal,distribution:plan.distribution,positions:plan.positions,
      conflicts:plan.conflicts,missingRelationships:plan.errors,
      duplicateNameConflicts:plan.proposed.filter(p => officials.some(o =>
        `${o.firstName} ${o.middleName || ''} ${o.lastName}`.toLowerCase() ===
        `${p.firstName} ${p.middleName} ${p.lastName}`.toLowerCase())).length,
      duplicateEmailConflicts:plan.proposed.filter(p => officials.some(o => o.email === p.email)).length,
      sample:plan.proposed.slice(0,5).map(({firstName,middleName,lastName,municipality,barangay,position,email}) => ({firstName,middleName,lastName,municipality,barangay,position,email})),
      estimatedNewRowBytes:plan.proposed.length*700,
      note:'Demo figures are synthetic. Existing dashboard totals include both genuine and synthetic records in this isolated database.' };
    if (mode === 'plan' || (mode === 'seed' && !apply)) { console.log(JSON.stringify(report,null,2)); return; }
    if (mode === 'seed') {
      if (plan.errors.length || plan.conflicts.length || report.duplicateNameConflicts || report.duplicateEmailConflicts ||
          officials.some(o => o.email?.startsWith(core.PREFIX) && o.userId) || municipalities.length !== 15 ||
          core.canonicalMatches(municipalities).result.length !== 426) throw new Error('Canonical geography or position conflicts block seeding.');
      const existingEmails = new Set(officials.map(o => o.email).filter(Boolean));
      if (plan.proposed.some(o => existingEmails.has(o.email)) ||
          new Set(plan.proposed.map(o => o.email)).size !== plan.proposed.length) throw new Error('Synthetic email collision.');
      await db.$transaction(async tx => {
        for (let i=0;i<plan.proposed.length;i+=200) {
          const result = await tx.sKOfficial.createMany({data:plan.proposed.slice(i,i+200)});
          if (result.count !== Math.min(200,plan.proposed.length-i)) throw new Error('Batch insert mismatch; transaction rolled back.');
        }
      },{timeout:180000});
      console.log(`Created ${plan.proposed.length} non-login synthetic official rows.`);
      return;
    }
    if (mode === 'verify') {
      console.log(JSON.stringify({ ...report,syntheticWithUser:officials.filter(o => o.email?.startsWith(core.PREFIX) && o.userId).length },null,2));
      return;
    }
    if (mode === 'cleanup') {
      const rows = officials.filter(o => o.email?.startsWith(core.PREFIX));
      const ids = rows.map(o => o.id);
      const attendance = ids.length ? await db.officialAttendance.count({where:{officialId:{in:ids}}}) : 0;
      const changes = ids.length ? await db.officialProfileChangeRequest.count({where:{officialId:{in:ids}}}) : 0;
      console.log(JSON.stringify({ ...report,cleanupCandidates:ids.length,linkedAttendance:attendance,linkedProfileChanges:changes },null,2));
      if (!apply) return;
      if (attendance || changes || rows.some(o => o.userId)) throw new Error('Cleanup stopped: synthetic rows have dependent or login records.');
      await db.$transaction(async tx => {
        for (const row of rows) {
          const deleted = await tx.sKOfficial.deleteMany({where:{id:row.id,email:row.email,userId:null}});
          if (deleted.count !== 1) throw new Error('Cleanup mismatch; transaction rolled back.');
        }
      },{timeout:120000});
      console.log(`Removed ${rows.length} synthetic official rows.`);
      return;
    }
  } finally { await db.$disconnect(); await pool.end(); }
}
main().catch(() => { console.error('Demo operation failed. Target details are suppressed.'); process.exitCode=1; });
