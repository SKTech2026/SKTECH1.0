/* eslint-disable @typescript-eslint/no-require-imports */
const { createHash } = require('node:crypto');
const geography = require('../src/data/oriental-mindoro-dropdowns.json');

const PREFIX = 'sktech-demo-2026-';
const SYNTHETIC_PROFILE_COUNT = 480;
const FIRST = ['Adrian','Janelle','Rafael','Patricia','Joshua','Angela','Christian','Nicole','Mark','Alyssa','Samantha','Daniel','Camille','Francis','Gabriel','Maria','Kenneth','Andrea','Vincent','Kristine','Carlo','Hannah','Elijah','Bianca','Nathaniel','Sophia','Luis','Jasmine','Paolo','Isabel','Miguel','Leah','Marco','Teresa','Rica','Emmanuel','Clarisse','Diana','Noel','Catherine'];
const SECOND = ['Miguel','Mae','Antonio','Anne','Gabriel','Marie','Paulo','Andrea','Joseph','Louise','Luis','Rose','James','Angelo','Isabel','Nicole','Paul','Matthew','Claire','Christian','Elise','Paula','Grace','Ramon','Frances','Juan','Beatriz','Jose','Elaine','Celine'];
const MIDDLE = ['Mendoza','Villanueva','Reyes','Bautista','Ramos','Garcia','Navarro','Flores','Castillo','Fernandez','Aquino','Cruz','Santiago','Gonzales','Mercado','Santos','Manalo','Marquez','Tolentino','Soriano','Rivera','Domingo','Salazar','Valdez','Pascual','Evangelista','Morales','De Guzman','Agustin','Dela Rosa'];
const LAST = ['Dela Cruz','Mendoza','Villanueva','Reyes','Bautista','Ramos','Garcia','Navarro','Flores','Castillo','Fernandez','Aquino','Cruz','Santiago','Gonzales','Mercado','Santos','Manalo','Marquez','Tolentino','Soriano','Rivera','Domingo','Salazar','Valdez','Pascual','Evangelista','Morales','Agustin','Lim'];
const SLOTS = ['SK_CHAIRPERSON', ...Array(7).fill('SK_COUNCILOR'), 'SK_SECRETARY', 'SK_TREASURER'];
const roleOf = { SK_CHAIRPERSON:'CHAIRPERSON', SK_COUNCILOR:'KAGAWAD', SK_SECRETARY:'SECRETARY', SK_TREASURER:'TREASURER' };
const norm = (s) => s.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
const digest = (s) => createHash('sha256').update(s).digest('hex');
const number = (s) => parseInt(digest(s).slice(0,12),16);
const marker = (lgu, barangay, slot) => `${PREFIX}${digest(`${lgu}|${barangay}|${slot}`).slice(0,24)}@example.com`;
function nameFor(key) {
  const firstName = FIRST[number(`first|${key}`) % FIRST.length];
  const secondName = SECOND[number(`second|${key}`) % SECOND.length];
  const middleName = MIDDLE[number(`middle|${key}`) % MIDDLE.length];
  let lastName = LAST[number(`last|${key}`) % LAST.length];
  if (norm(lastName) === norm(middleName)) lastName = LAST[(LAST.indexOf(lastName)+1)%LAST.length];
  return { firstName: `${firstName} ${secondName}`, middleName, lastName };
}
function validateTarget(env) {
  const raw = env.DEMO_DATABASE_URL;
  if (!raw || env.RAILWAY_ENVIRONMENT_NAME !== 'sktech-capstone-demo' || env.SKTECH_DEMO_DATASET !== 'true' ||
      !env.RAILWAY_ENVIRONMENT_ID || env.RAILWAY_ENVIRONMENT_ID !== env.SKTECH_DEMO_ENVIRONMENT_ID) throw new Error('A dedicated sktech-capstone-demo environment is required.');
  const url = new URL(raw);
  const host = env.DEMO_DATABASE_HOST?.toLowerCase();
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !host || url.hostname.toLowerCase() !== host ||
      !/^[a-z0-9-]+\.railway\.internal$/i.test(host) || !/^\/[a-zA-Z0-9_-]{1,63}$/.test(url.pathname) ||
      (env.PRODUCTION_DATABASE_URL && raw === env.PRODUCTION_DATABASE_URL) || /supabase/i.test(raw)) throw new Error('Demo database target validation failed.');
  return raw;
}
function canonicalMatches(municipalities) {
  const result = [];
  const errors = [];
  for (const lgu of geography.lgus) {
    const aliases = lgu.name === 'City of Calapan' ? ['Calapan City'] : [];
    const matches = municipalities.filter(m => m.province === 'Oriental Mindoro' && [lgu.name,...aliases].some(n => norm(n) === norm(m.name)));
    if (matches.length !== 1) { errors.push(`Municipality match: ${lgu.name} (${matches.length})`); continue; }
    const municipality = matches[0];
    for (const name of lgu.barangays) {
      const rows = municipality.barangays.filter(b => norm(b.name) === norm(name));
      if (rows.length !== 1) errors.push(`Barangay match: ${lgu.name} / ${name} (${rows.length})`);
      else result.push({ lgu, municipality, barangay: rows[0] });
    }
  }
  return { result, errors };
}
function generatePlan(municipalities, officials, options = {}) {
  const { result, errors } = canonicalMatches(municipalities);
  const canonicalIds = new Set(result.map(x => x.barangay.id));
  const genuine = officials.filter(o => !o.email?.startsWith(PREFIX));
  const synthetic = officials.filter(o => o.email?.startsWith(PREFIX));
  const occupied = new Map();
  for (const o of genuine) {
    if (!canonicalIds.has(o.barangayId) || !o.position) continue;
    const key = `${o.barangayId}|${o.position}`;
    occupied.set(key, (occupied.get(key) || 0) + 1);
  }
  const conflicts = [...occupied].filter(([key,count]) => count > (key.endsWith('SK_COUNCILOR') ? 7 : 1));
  const denominator = geography.totalBarangays * 10;
  const target = options.targetCount ?? Math.round(denominator * .8);
  const registrationStart = options.registrationStart ?? Date.UTC(2025,0,1);
  const registrationEnd = options.registrationEnd ?? registrationStart + 549 * 86400000;
  const registrationDayCount = Math.max(1, Math.floor((registrationEnd - registrationStart) / 86400000) + 1);
  const existingCanonical = genuine.filter(o => canonicalIds.has(o.barangayId) && o.position).length;
  const required = Math.max(0, target - existingCanonical);
  const candidates = [];
  for (const x of result) {
    const counts = new Map();
    for (const position of SLOTS) {
      const ordinal = counts.get(position) || 0;
      counts.set(position, ordinal + 1);
      if (ordinal < (occupied.get(`${x.barangay.id}|${position}`) || 0)) continue;
      const key = `${x.lgu.name}|${x.barangay.name}|${position}|${ordinal}`;
      const email = marker(x.lgu.name, x.barangay.name, `${position}|${ordinal}`);
      const existing = synthetic.find(o => o.email === email);
      if (existing) continue;
      candidates.push({ key, email, x, position, ordinal, score: number(`priority|${key}`) / 1e12 + (number(`lgu|${x.lgu.name}`) % 13) / 40 });
    }
  }
  candidates.sort((a,b) => b.score - a.score || a.key.localeCompare(b.key));
  const proposed = candidates.slice(0, Math.max(0, required - synthetic.length)).map(c => ({
    id: cryptoUuid(c.key), ...nameFor(c.key), email:c.email, municipalityId:c.x.municipality.id,
    barangayId:c.x.barangay.id, municipality:c.x.municipality.name, barangay:c.x.barangay.name,
    position:c.position, role:roleOf[c.position], province:'Oriental Mindoro',
    termStart:new Date('2023-11-30T00:00:00Z'), termEnd:new Date('2026-11-30T00:00:00Z'),
    dateElected:new Date('2023-10-30T00:00:00Z'),
    createdAt:new Date(registrationStart + (number(`date|${c.key}`) % registrationDayCount) * 86400000),
    admissionStatus:'APPROVED', status:'ACTIVE',
  }));
  const usedNames = new Set();
  for (const person of proposed) {
    let suffix = 0;
    let full = norm(`${person.firstName} ${person.middleName} ${person.lastName}`);
    while (usedNames.has(full)) {
      suffix++;
      const first = person.firstName.split(' ')[0];
      person.firstName = `${first} ${SECOND[(number(`alternate|${person.email}`)+suffix) % SECOND.length]}`;
      full = norm(`${person.firstName} ${person.middleName} ${person.lastName}`);
    }
    usedNames.add(full);
  }
  const distribution = geography.lgus.map(lgu => ({ municipality:lgu.name, barangays:lgu.barangays.length,
    proposed:proposed.filter(p => norm(p.municipality) === norm(lgu.name) || (lgu.name === 'City of Calapan' && norm(p.municipality) === 'calapan city')).length }));
  const positions = Object.fromEntries([...new Set(SLOTS)].map(p => [p,proposed.filter(x => x.position === p).length]));
  return { denominator,target,existingGenuine:genuine.length,existingCanonical,existingSynthetic:synthetic.length,
    proposed,distribution,positions,errors,conflicts,expectedTotal:officials.length+proposed.length };
}
function generateSyntheticPlan(municipalities, officials, now = new Date()) {
  const registrationStart = Date.UTC(2026,9,1);
  const philippinesNow = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const registrationEnd = Date.UTC(philippinesNow.getUTCFullYear(), philippinesNow.getUTCMonth(), philippinesNow.getUTCDate());
  const plan = generatePlan(municipalities, officials, {
    targetCount: SYNTHETIC_PROFILE_COUNT,
    registrationStart,
    registrationEnd: Math.max(registrationStart, registrationEnd),
  });
  if (plan.proposed.length > 1) {
    plan.proposed[0].createdAt = new Date(registrationStart);
    plan.proposed[plan.proposed.length - 1].createdAt = new Date(Math.max(registrationStart, registrationEnd));
  }
  return plan;
}
function cryptoUuid(key) {
  const h = digest(`uuid|${key}`).slice(0,32).split('');
  h[12] = '4'; h[16] = '8';
  return `${h.slice(0,8).join('')}-${h.slice(8,12).join('')}-${h.slice(12,16).join('')}-${h.slice(16,20).join('')}-${h.slice(20).join('')}`;
}
module.exports = { PREFIX, SYNTHETIC_PROFILE_COUNT, geography, SLOTS, nameFor, marker, validateTarget, canonicalMatches, generatePlan, generateSyntheticPlan };
