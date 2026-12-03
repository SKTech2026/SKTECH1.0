/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const ts = require('typescript');
const core = require('../scripts/demo-officials-core.cjs');

const analyticsPath = path.resolve(__dirname, '../src/lib/synthetic-officials-analytics.ts');
const compiledPath = analyticsPath.replace(/\.ts$/, '.cjs');
const analyticsSource = fs.readFileSync(analyticsPath, 'utf8');
const analyticsCode = ts.transpileModule(analyticsSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const analyticsModule = new Module(compiledPath, module);
analyticsModule.filename = compiledPath;
analyticsModule.paths = Module._nodeModulePaths(path.dirname(analyticsPath));
analyticsModule._compile(analyticsCode, compiledPath);
const { buildSyntheticPreview } = analyticsModule.exports;

const municipalities = core.geography.lgus.map((lgu, municipalityIndex) => ({
  id: `test-m-${municipalityIndex}`,
  name: lgu.name,
  province: 'Oriental Mindoro',
  barangays: lgu.barangays.map((name, barangayIndex) => ({ id: `test-b-${municipalityIndex}-${barangayIndex}`, name })),
}));
const plan = core.generateSyntheticPlan(municipalities, []);
if (plan.errors.length || plan.proposed.length !== core.SYNTHETIC_PROFILE_COUNT) throw new Error('Synthetic fixture generation failed.');

const records = plan.proposed.map((person) => ({
  id: person.id,
  name: `${person.firstName} ${person.middleName} ${person.lastName}`,
  municipality: person.municipality,
  barangay: person.barangay,
  position: person.position,
  registeredAt: person.createdAt.toISOString().slice(0, 10),
}));

function getDemoPreview(query = {}, scopeMunicipality) {
  return buildSyntheticPreview(records, core.geography.lgus, query, scopeMunicipality);
}

module.exports = { core, records, getDemoPreview };