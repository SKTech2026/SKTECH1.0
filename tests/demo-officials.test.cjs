/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../scripts/demo-officials-core.cjs');

const municipalities = core.geography.lgus.map((lgu,i) => ({
  id:`m${i}`,name:lgu.name,province:'Oriental Mindoro',
  barangays:lgu.barangays.map((name,j) => ({id:`b${i}-${j}`,name})),
}));

test('canonical geography and ten-position denominator', () => {
  const plan = core.generatePlan(municipalities,[]);
  assert.equal(plan.errors.length,0);
  assert.equal(plan.denominator,4260);
  assert.equal(plan.target,3408);
  assert.equal(plan.proposed.length,3408);
  assert.equal(plan.distribution.length,15);
  assert.equal(new Set(plan.proposed.map(x=>x.email)).size,3408);
  assert.ok(plan.proposed.every(x=>x.email.endsWith('@example.com')));
  assert.ok(plan.proposed.every(x=>!('userId' in x) && x.municipalityId && x.barangayId));
});

test('determinism, repeatability, and preservation of genuine occupied position', () => {
  const first = core.generatePlan(municipalities,[]);
  const second = core.generatePlan(municipalities,[]);
  assert.deepEqual(first.proposed,second.proposed);
  const again = core.generatePlan(municipalities,first.proposed.map(x=>({ ...x,userId:null })));
  assert.equal(again.proposed.length,0);
  const genuine = {barangayId:municipalities[0].barangays[0].id,municipalityId:municipalities[0].id,position:'SK_CHAIRPERSON',email:'genuine@example.com'};
  const withGenuine = core.generatePlan(municipalities,[genuine]);
  assert.equal(withGenuine.proposed.length,3407);
  assert.ok(!withGenuine.proposed.some(x=>x.barangayId===genuine.barangayId && x.position==='SK_CHAIRPERSON'));
});

test('missing canonical relationships block a complete plan', () => {
  const broken = structuredClone(municipalities);
  broken[0].barangays.pop();
  assert.equal(core.generatePlan(broken,[]).errors.length,1);
});

test('production and ordinary fresh targets are rejected before connection', () => {
  const base = { DEMO_DATABASE_URL:'postgresql://user:pass@sktech-capstone-postgres.railway.internal:5432/railway', DEMO_DATABASE_HOST:'sktech-capstone-postgres.railway.internal', RAILWAY_ENVIRONMENT_NAME:'sktech-capstone-demo', RAILWAY_ENVIRONMENT_ID:'demo-id', SKTECH_DEMO_ENVIRONMENT_ID:'demo-id', SKTECH_DEMO_DATASET:'true' };
  assert.equal(core.validateTarget(base),base.DEMO_DATABASE_URL);
  assert.throws(()=>core.validateTarget({...base,RAILWAY_ENVIRONMENT_NAME:'sktech-fresh'}));
  assert.throws(()=>core.validateTarget({...base,PRODUCTION_DATABASE_URL:base.DEMO_DATABASE_URL}));
  assert.throws(()=>core.validateTarget({...base,RAILWAY_ENVIRONMENT_ID:'production-id'}));
  assert.throws(()=>core.validateTarget({...base,DEMO_DATABASE_HOST:'other.proxy.rlwy.net'}));
  assert.throws(()=>core.validateTarget({...base,DEMO_DATABASE_URL:'postgresql://user:pass@demo.proxy.rlwy.net:1234/demo',DEMO_DATABASE_HOST:'demo.proxy.rlwy.net'}));
});
