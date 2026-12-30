import { Router } from 'express';
import Buyer from '../models/Buyer.js';
import { Activity, Setting, logActivity } from '../models/Logs.js';
import { ah, httpError } from '../middleware/errors.js';
import { dashboard } from '../services/stats.js';
import { issueCounts, issueItems, duplicateMap, ISSUE_TYPES } from '../services/quality.js';
import { resetDatabase } from '../services/seed.js';
import * as C from '../constants.js';

export const meta = Router();
// GET /api/meta  reference lists for forms and filters
meta.get('/', ah(async (req, res) => {
  const used = await Buyer.distinct('country');
  res.json({
    countries: [...new Set([...C.COUNTRIES.map((c) => c.name), ...used])].filter(Boolean).sort(),
    industries: C.INDUSTRIES, sizes: C.SIZES, titles: C.TITLES, roles: C.ROLES, engagement: C.ENGAGEMENT,
    sources: C.SOURCES, pipeline: C.PIPELINE, verification: C.VERIFICATION, researchSources: C.RESEARCH_SOURCES,
    fields: C.FIELDS.map(({ key, label, required }) => ({ key, label, required: !!required })),
    exportColumns: C.EXPORT_COLUMNS,
  });
}));

export const status = Router();
// GET /api/status  header info: sample-data flag and blocking issue count
status.get('/', ah(async (req, res) => {
  const [setting, q] = await Promise.all([Setting.findById('app'), issueCounts()]);
  res.json({ sample: !!setting?.sample, blockingIssues: q.blocking, buyers: q.total });
}));

export const stats = Router();
// GET /api/stats/dashboard?range=30|90|365|all&country&source
stats.get('/dashboard', ah(async (req, res) => {
  const range = ['30', '90', '365', 'all'].includes(req.query.range) ? req.query.range : '365';
  res.json(await dashboard({ range, country: req.query.country || '', source: req.query.source || '' }));
}));

export const quality = Router();
// GET /api/quality?type=duplicate
quality.get('/', ah(async (req, res) => {
  const type = ISSUE_TYPES.includes(req.query.type) ? req.query.type : 'duplicate';
  const [summary, list] = await Promise.all([issueCounts(), issueItems(type)]);
  res.json({ ...summary, type, ...list });
}));
// POST /api/quality/remove-duplicates  keeps the oldest copy of each buyer
quality.post('/remove-duplicates', ah(async (req, res) => {
  const ids = [...(await duplicateMap()).keys()];
  const d = await Buyer.deleteMany({ _id: { $in: ids } });
  await logActivity('edit', `Removed ${d.deletedCount} duplicate buyers`);
  res.json({ deleted: d.deletedCount });
}));

export const activity = Router();
activity.get('/', ah(async (req, res) => res.json(await Activity.find().sort({ at: -1 }).limit(Math.min(100, Number(req.query.limit) || 20)))));

export const admin = Router();
// POST /api/admin/reset { mode: sample|empty }
admin.post('/reset', ah(async (req, res) => {
  const mode = req.body?.mode;
  if (!['sample', 'empty'].includes(mode)) throw httpError(400, 'mode must be "sample" or "empty"');
  res.json(await resetDatabase({ sample: mode === 'sample' }));
}));
