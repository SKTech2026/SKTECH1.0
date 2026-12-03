/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const { records, getDemoPreview } = require('./synthetic-fixture.cjs');
const getDemoOfficials = () => records;

test('read-only preview has fewer than 500 fictional officials dated from October 2026', () => {
  const all = getDemoOfficials();
  const preview = getDemoPreview({});
  assert.equal(all.length,480);
  assert.equal(preview.denominator,4260);
  assert.equal(preview.coverage,480/4260);
  assert.equal(preview.byMunicipality.length,15);
  assert.equal(preview.byMunicipality.reduce((sum,row)=>sum+row.barangays,0),426);
  assert.equal(preview.byMunicipality.reduce((sum,row)=>sum+row.registered,0),480);
  assert.equal(preview.byPosition.reduce((sum,row)=>sum+row.count,0),480);
  assert.equal(preview.monthly.reduce((sum,row)=>sum+row.count,0),480);
  const philippinesToday = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const latestAllowed = Date.UTC(philippinesToday.getUTCFullYear(),philippinesToday.getUTCMonth(),philippinesToday.getUTCDate());
  const dates = all.map(row => Date.parse(`${row.registeredAt}T00:00:00Z`));
  assert.ok(dates.every(date => date >= Date.UTC(2026,9,1)));
  assert.ok(all.every(row => Date.parse(`${row.registeredAt}T00:00:00Z`) <= latestAllowed));
  assert.equal(Math.min(...dates), Date.UTC(2026,9,1));
  assert.equal(Math.max(...dates), latestAllowed);
  assert.ok(all.every(row=>!('userId' in row) && !('email' in row) && !('password' in row) && !('photoUrl' in row)));
});

test('directory search, municipality, barangay, position, and pagination', () => {
  const first = getDemoPreview({});
  const second = getDemoPreview({page:2});
  assert.equal(first.directory.records.length,25);
  assert.equal(second.directory.records.length,25);
  assert.notEqual(first.directory.records[0].id,second.directory.records[0].id);
  const row = first.directory.records[0];
  const filtered = getDemoPreview({municipality:row.municipality,barangay:row.barangay,position:row.position,search:row.name});
  assert.ok(filtered.directory.records.some(person=>person.id===row.id));
  assert.ok(filtered.directory.records.every(person=>person.municipality===row.municipality && person.barangay===row.barangay && person.position===row.position));
});
