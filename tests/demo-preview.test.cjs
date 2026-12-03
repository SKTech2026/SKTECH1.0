/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const filename = path.resolve(__dirname, '../src/lib/demo-official-preview.ts');
const source = fs.readFileSync(filename, 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 } }).outputText;
const compiledFilename = filename.replace(/\.ts$/, '.cjs');
const loaded = new Module(compiledFilename, module);
loaded.filename = compiledFilename;
loaded.paths = Module._nodeModulePaths(path.dirname(filename));
loaded._compile(compiled, compiledFilename);
const { getDemoOfficials, getDemoPreview } = loaded.exports;

test('read-only preview has 3408 fictional officials and separate summary dimensions', () => {
  const all = getDemoOfficials();
  const preview = getDemoPreview({});
  assert.equal(all.length,3408);
  assert.equal(preview.denominator,4260);
  assert.equal(preview.coverage,.8);
  assert.equal(preview.byMunicipality.length,15);
  assert.equal(preview.byMunicipality.reduce((sum,row)=>sum+row.barangays,0),426);
  assert.equal(preview.byMunicipality.reduce((sum,row)=>sum+row.registered,0),3408);
  assert.equal(preview.byPosition.reduce((sum,row)=>sum+row.count,0),3408);
  assert.equal(preview.monthly.reduce((sum,row)=>sum+row.count,0),3408);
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
