import { COUNTRIES, COUNTRY_ALIASES, FIELDS, PIPELINE, VERIFICATION, SOURCES } from '../constants.js';

export const norm = (s) => String(s ?? '').trim().toLowerCase();
export const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e ?? '').trim());
export const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function normalizeCountry(v) {
  const s = norm(v);
  if (!s) return '';
  if (COUNTRY_ALIASES[s]) return COUNTRY_ALIASES[s];
  const hit = COUNTRIES.find((c) => norm(c.name) === s || norm(c.code) === s);
  if (hit) return hit.name;
  return String(v).trim().replace(/\b\w/g, (m) => m.toUpperCase());
}

export function normalizeRoles(v) {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  return String(v ?? '').split(/[;,|/]/).map((x) => x.trim()).filter(Boolean);
}

/** Match raw column names to buyer fields using aliases ("E-mail", "company_name" ...). */
export function autoMap(headers) {
  const key = (s) => norm(s).replace(/[_\-.\s]+/g, '');
  const map = {};
  const used = new Set();
  for (const f of FIELDS) {
    const al = f.aliases.map(key);
    const h = headers.find((x) => !used.has(x) && al.includes(key(x)));
    if (h) used.add(h);
    map[f.key] = h || '';
  }
  return map;
}

/** Apply a column map to one raw row. */
export function applyMap(row, map) {
  const out = {};
  for (const [k, h] of Object.entries(map || {})) if (h) out[k] = row[h];
  return out;
}

const str = (v) => String(v ?? '').trim();

/** Clean loose input into a buyer object (no _id). */
export function cleanBuyer(raw = {}, defaults = {}) {
  const b = {
    company: str(raw.company),
    contact: str(raw.contact),
    title: str(raw.title),
    email: str(raw.email).toLowerCase(),
    phone: str(raw.phone),
    linkedin: str(raw.linkedin),
    website: str(raw.website),
    country: normalizeCountry(raw.country),
    city: str(raw.city),
    industry: str(raw.industry),
    size: str(raw.size),
    roles: normalizeRoles(raw.roles),
    engagement: str(raw.engagement),
    notes: str(raw.notes),
    source: SOURCES.includes(raw.source) ? raw.source : defaults.source || 'Manual',
    pipeline: PIPELINE.includes(raw.pipeline) ? raw.pipeline : defaults.pipeline || 'New',
    verification: VERIFICATION.includes(raw.verification) ? raw.verification : defaults.verification || 'Unverified',
    researchSources: Array.isArray(raw.researchSources) ? raw.researchSources.map(str).filter(Boolean) : [],
  };
  if (raw.addedAt) b.addedAt = new Date(raw.addedAt);
  if (raw.lastContacted) b.lastContacted = new Date(raw.lastContacted);
  if (b.email && !isEmail(b.email)) b.verification = 'Invalid';
  return b;
}

/** Problems that stop a record from being saved. */
export function validate(b) {
  const errs = [];
  if (!b.company) errs.push('Company is required');
  if (!b.country) errs.push('Country is required');
  if (!b.email && !b.contact) errs.push('Need an email or a contact name');
  return errs;
}

export const emailKeyOf = (b) => (isEmail(b.email) ? norm(b.email) : null);
export const nameKeyOf = (b) => (b.company && b.contact ? `${norm(b.company)}|${norm(b.contact)}` : null);
export function dupKeys(b) {
  const keys = [];
  const e = emailKeyOf(b), n = nameKeyOf(b);
  if (e) keys.push('e:' + e);
  if (n) keys.push('n:' + n);
  return keys;
}
