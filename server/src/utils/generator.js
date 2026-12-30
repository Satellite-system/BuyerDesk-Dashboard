// Sample-data generator: fictional companies with .example emails, used for seeding and the Demo Buyer API.
import { COUNTRIES, INDUSTRIES, SIZES, TITLES, ROLES, ENGAGEMENT, RESEARCH_SOURCES, DAY } from '../constants.js';
import { norm, cleanBuyer } from './normalize.js';

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const weighted = (r, items, wf) => {
  const total = items.reduce((a, x) => a + wf(x), 0);
  let t = r() * total;
  for (const x of items) { t -= wf(x); if (t <= 0) return x; }
  return items[items.length - 1];
};
const FIRST = ['James', 'Priya', 'Emma', 'Liam', 'Olivia', 'Noah', 'Sofia', 'Arjun', 'Mia', 'Lucas', 'Hannah', 'Ethan', 'Aisha', 'Daniel', 'Chloe', 'Ravi', 'Grace', 'Omar', 'Isabella', 'Mateo', 'Yuki', 'Fatima', 'Ben', 'Nora'];
const LAST = ['Carter', 'Sharma', 'Müller', 'Nguyen', 'Brooks', 'Patel', 'Walsh', 'Khan', 'Fischer', 'Reid', 'Lopez', 'Tan', 'Hughes', 'Iyer', 'Murphy', 'Schmidt', 'Bennett', 'Rahman', 'Evans', 'Kelly'];
const CO_A = ['North', 'Blue', 'Bright', 'Summit', 'Iron', 'Silver', 'Clear', 'Peak', 'Harbor', 'Pine', 'Vertex', 'Nova', 'Atlas', 'Cedar', 'Granite', 'Crest', 'Lumen', 'Orbit', 'River', 'Stone'];
const CO_B = ['Systems', 'Health', 'Logistics', 'Labs', 'Partners', 'Technologies', 'Retail', 'Financial', 'Networks', 'Solutions', 'Group', 'Dynamics'];
const ascii = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const slugName = (s) => ascii(s).toLowerCase().replace(/[^a-z]/g, '');

/** One fictional buyer. opts: { countries, industry, title, size, cleanEmails } */
export function makeBuyer(r, opts = {}) {
  const pool = opts.countries?.length ? COUNTRIES.filter((c) => opts.countries.includes(c.name)) : COUNTRIES;
  const c = weighted(r, pool.length ? pool : COUNTRIES, (x) => x.w);
  const first = pick(r, FIRST), last = pick(r, LAST);
  const company = pick(r, CO_A) + pick(r, CO_A).toLowerCase() + ' ' + pick(r, CO_B);
  const slug = slugName(company).slice(0, 18);
  let email = `${slugName(first)}.${slugName(last)}@${slug}.example`;
  if (!opts.cleanEmails && r() < 0.04) email = email.replace('@', r() < 0.5 ? '' : '@@'); // broken on purpose, for the quality queue
  let title = pick(r, TITLES);
  if (opts.title) {
    const hit = TITLES.filter((t) => norm(t).includes(norm(opts.title)));
    title = hit.length ? pick(r, hit) : opts.title;
  }
  const roles = [];
  const nRoles = 1 + Math.floor(r() * 3);
  while (roles.length < nRoles) { const x = pick(r, ROLES); if (!roles.includes(x)) roles.push(x); }
  const num = String(Math.floor(r() * 9000) + 1000);
  return {
    company,
    contact: `${first} ${last}`,
    title,
    email,
    phone: r() < 0.85 ? (c.dial === '+1' ? `+1 555-01${num.slice(0, 2)}` : `${c.dial} 0${num.slice(0, 2)} 555 ${num}`) : '',
    linkedin: r() < 0.8 ? `https://www.linkedin.com/in/${slugName(first)}-${slugName(last)}-${num}` : '',
    website: `https://${slug}.example`,
    country: c.name,
    city: pick(r, c.cities),
    industry: opts.industry || pick(r, INDUSTRIES),
    size: opts.size || pick(r, SIZES),
    roles,
    engagement: pick(r, ENGAGEMENT),
    notes: '',
  };
}

/** A year of realistic history: buyers, plus import/export/API logs. */
export function sampleData(now = Date.now()) {
  const r = rng(20261230);
  const buyers = [];
  for (let i = 0; i < 340; i++) {
    const t = Math.pow(r(), 0.7); // growing over time
    const added = now - (1 - t) * 365 * DAY;
    const pApi = 0.3 + 0.35 * t, pManual = 0.42 - 0.12 * t;
    const x = r();
    const source = x < pApi ? 'API' : x < pApi + pManual ? 'Manual' : 'Import';
    const raw = makeBuyer(r);
    raw.source = source;
    raw.addedAt = new Date(added);
    const ageDays = (now - added) / DAY;
    const p = r();
    raw.pipeline = ageDays < 10 ? (p < 0.8 ? 'New' : 'Contacted')
      : p < 0.34 ? 'New' : p < 0.62 ? 'Contacted' : p < 0.78 ? 'Responded' : p < 0.9 ? 'Meeting' : 'Client';
    const v = r();
    raw.verification = source === 'Manual' ? (v < 0.75 ? 'Verified' : 'Unverified') : v < 0.5 ? 'Verified' : 'Unverified';
    if (raw.pipeline !== 'New') {
      raw.lastContacted = new Date(added + r() * Math.max(1, now - added));
      if (raw.verification === 'Unverified' && r() < 0.6) raw.verification = 'Verified';
    }
    if (source === 'Manual') raw.researchSources = [...new Set([pick(r, RESEARCH_SOURCES), pick(r, RESEARCH_SOURCES)])];
    buyers.push(cleanBuyer(raw));
  }
  // overlapping records, as happens when API pulls repeat manual research
  for (let i = 0; i < 7; i++) {
    const src = buyers[Math.floor(r() * buyers.length)];
    buyers.push(cleanBuyer({ ...src, source: 'Import', pipeline: 'New', verification: 'Unverified', lastContacted: null, addedAt: new Date(now - r() * 60 * DAY) }));
  }

  const ago = (d) => new Date(now - d * DAY);
  const exports = [
    { at: ago(2), format: 'xlsx', rows: 48, scope: 'Verified only · United States', file: 'us_verified_buyers.xlsx' },
    { at: ago(9), format: 'csv', rows: 120, scope: 'Buyer filter: IT Services', file: 'it_services_buyers.csv' },
    { at: ago(21), format: 'xlsx', rows: 35, scope: 'Selected rows', file: 'campaign_batch_12.xlsx' },
    { at: ago(44), format: 'json', rows: 210, scope: 'All buyers', file: 'buyers_backup.json' },
    { at: ago(70), format: 'csv', rows: 64, scope: 'Verified only', file: 'verified_buyers.csv' },
  ];
  const apiJobs = [
    { at: ago(1), provider: 'Demo Buyer API', query: 'United States · IT Services · "Talent"', fetched: 50, saved: 44, duplicates: 6, status: 'Completed' },
    { at: ago(6), provider: 'Demo Buyer API', query: 'United Kingdom, Ireland · Healthcare', fetched: 25, saved: 23, duplicates: 2, status: 'Completed' },
    { at: ago(15), provider: 'Custom REST endpoint', query: 'https://api.partner.example/v1/companies', fetched: 0, saved: 0, duplicates: 0, status: 'Failed', error: 'getaddrinfo ENOTFOUND api.partner.example' },
  ];
  const imports = [
    { at: ago(4), file: 'trade_show_leads.csv', rows: 62, added: 55, updated: 0, skipped: 7 },
    { at: ago(33), file: 'old_crm_export.xlsx', rows: 140, added: 128, updated: 9, skipped: 3 },
  ];
  const activity = [
    ...exports.map((e) => ({ at: e.at, type: 'export', text: `Exported ${e.rows} buyers as ${e.format.toUpperCase()} (${e.scope})` })),
    ...apiJobs.map((j) => ({ at: j.at, type: 'api', text: j.status === 'Completed' ? `API export pulled ${j.fetched} buyers, ${j.saved} saved (${j.query})` : `API export failed: ${j.error}` })),
    ...imports.map((m) => ({ at: m.at, type: 'import', text: `Imported ${m.file}: ${m.added} added, ${m.updated} updated, ${m.skipped} skipped` })),
  ];
  return { buyers, exports, apiJobs, imports, activity };
}
