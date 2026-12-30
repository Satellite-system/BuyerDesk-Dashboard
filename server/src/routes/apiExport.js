import { Router } from 'express';
import crypto from 'node:crypto';
import Buyer from '../models/Buyer.js';
import { ApiJob, logActivity } from '../models/Logs.js';
import { ah, httpError } from '../middleware/errors.js';
import { rng, makeBuyer } from '../utils/generator.js';
import { cleanBuyer, validate, autoMap, applyMap, dupKeys } from '../utils/normalize.js';
import { parseJson } from '../utils/files.js';
import { existingIndex, upsertBuyers } from '../services/buyers.js';

const r = Router();
const LIMITS = [25, 50, 100, 200];

/** Demo Buyer API: a simulated provider returning fictional companies for the filters. */
async function demoProvider({ countries = [], industry = '', title = '', size = '', limit = 50, verifiedOnly = false }) {
  const n = LIMITS.includes(Number(limit)) ? Number(limit) : 50;
  const r = rng(Date.now());
  const match = {};
  if (countries.length) match.country = { $in: countries };
  if (industry) match.industry = industry;
  // ~10% overlap with buyers you already have, as real providers return
  const overlap = await Buyer.aggregate([{ $match: match }, { $sample: { size: Math.ceil(n * 0.1) } }]);
  const out = [];
  for (let i = 0; i < n; i++) {
    if (overlap.length && r() < 0.1) {
      const ex = overlap[Math.floor(r() * overlap.length)];
      out.push(cleanBuyer({ ...ex, source: 'API', pipeline: 'New', verification: 'Unverified', lastContacted: null, addedAt: null, researchSources: [] }));
    } else {
      const raw = makeBuyer(r, { countries, industry, title, size, cleanEmails: verifiedOnly });
      out.push(cleanBuyer({ ...raw, source: 'API', verification: verifiedOnly || r() < 0.55 ? 'Verified' : 'Unverified' }));
    }
  }
  return out;
}

/** Custom REST endpoint: GET the URL server-side (no browser CORS limits) and auto-map fields. */
async function customProvider({ url, header = 'Authorization', key = '', path = '' }) {
  let u;
  try { u = new URL(url); } catch { throw httpError(400, 'Enter a full endpoint URL starting with https://'); }
  if (!/^https?:$/.test(u.protocol)) throw httpError(400, 'Only http and https URLs are allowed');
  const headers = { Accept: 'application/json' };
  if (header && key) headers[header] = key;
  const resp = await fetch(u, { headers, signal: AbortSignal.timeout(15000), redirect: 'follow' });
  if (!resp.ok) throw new Error(`Provider answered HTTP ${resp.status} ${resp.statusText}`);
  const parsed = parseJson(await resp.text(), path);
  const map = autoMap(parsed.headers);
  if (!map.company) throw new Error(`No company field found. Fields received: ${parsed.headers.slice(0, 12).join(', ')}`);
  return parsed.rows.slice(0, 1000).map((row) => cleanBuyer({ ...applyMap(row, map), source: 'API' }));
}

// POST /api/api-export/run  -> { job, records: [...with tempId, duplicate, errors] }
r.post('/run', ah(async (req, res) => {
  const b = req.body || {};
  const isDemo = b.provider !== 'custom';
  const query = isDemo
    ? [b.countries?.length ? b.countries.join(', ') : 'All countries', b.industry, b.title && `"${b.title}"`, b.size && `${b.size} employees`].filter(Boolean).join(' · ')
    : String(b.url || '').slice(0, 300);
  const job = new ApiJob({ provider: isDemo ? 'Demo Buyer API' : 'Custom REST endpoint', query });
  try {
    const records = isDemo ? await demoProvider(b) : await customProvider(b);
    const idx = await existingIndex(records);
    const out = records.map((rec) => ({ ...rec, tempId: crypto.randomUUID(), duplicate: dupKeys(rec).some((k) => idx.has(k)), errors: validate(rec) }));
    job.fetched = out.length;
    job.duplicates = out.filter((x) => x.duplicate).length;
    await job.save();
    await logActivity('api', `API export fetched ${out.length} buyers (${query})`);
    res.json({ job, records: out });
  } catch (err) {
    if (err.status === 400) throw err;
    job.status = 'Failed';
    job.error = err.name === 'TimeoutError' ? 'Provider did not answer within 15 seconds' : (err.cause?.code ? `${err.cause.code} ${u(err)}` : err.message);
    await job.save();
    await logActivity('api', `API export failed: ${job.error}`);
    throw httpError(502, job.error, { data: { job } });
  }
}));
const u = (err) => err.cause?.hostname || err.cause?.message || '';

// POST /api/api-export/:jobId/save { records }
r.post('/:jobId/save', ah(async (req, res) => {
  const job = await ApiJob.findById(req.params.jobId);
  if (!job) throw httpError(404, 'Job not found');
  const records = (req.body.records || []).map(({ tempId, duplicate, errors, id, _id, ...rec }) => ({ ...rec, source: 'API' }));
  const result = await upsertBuyers(records, { mode: 'skip', defaults: { source: 'API' } });
  job.saved += result.added;
  job.duplicates = Math.max(job.duplicates, result.skipped);
  job.status = 'Completed';
  await job.save();
  await logActivity('api', `Saved ${result.added} buyers from API export${result.skipped ? `, ${result.skipped} duplicates skipped` : ''}`);
  res.json({ ...result, job });
}));

r.get('/jobs', ah(async (req, res) => res.json(await ApiJob.find().sort({ at: -1 }).limit(30))));

export default r;
