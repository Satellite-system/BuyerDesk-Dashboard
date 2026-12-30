import { Router } from 'express';
import Buyer from '../models/Buyer.js';
import { logActivity } from '../models/Logs.js';
import { ah, httpError } from '../middleware/errors.js';
import { listBuyers, buildFilter, findDuplicate, toObjectIds } from '../services/buyers.js';
import { cleanBuyer, validate, isEmail } from '../utils/normalize.js';
import { PIPELINE } from '../constants.js';

const r = Router();

// GET /api/buyers?q&country&industry&source&pipeline&verification&sort&dir&page&limit
r.get('/', ah(async (req, res) => res.json(await listBuyers(req.query))));

// POST /api/buyers/check-duplicate { email, company, contact, excludeId }
r.post('/check-duplicate', ah(async (req, res) => {
  const dup = await findDuplicate(cleanBuyer(req.body), req.body.excludeId);
  res.json({ duplicate: dup ? dup.toJSON() : null });
}));

// POST /api/buyers/bulk { ids? | filter?, action: verify|stage|delete, stage? }
r.post('/bulk', ah(async (req, res) => {
  const { ids, filter, action, stage } = req.body;
  const where = Array.isArray(ids) ? { _id: { $in: toObjectIds(ids) } } : buildFilter(filter || {});
  if (!Array.isArray(ids) && !filter) throw httpError(400, 'ids or filter is required');
  let result;
  if (action === 'verify') {
    const total = await Buyer.countDocuments(where);
    const u = await Buyer.updateMany({ ...where, emailKey: { $ne: null } }, { verification: 'Verified' });
    result = { updated: u.modifiedCount, matched: total, skipped: total - u.matchedCount };
  } else if (action === 'stage') {
    if (!PIPELINE.includes(stage)) throw httpError(400, 'Unknown stage');
    const u = await Buyer.updateMany(where, { pipeline: stage });
    if (stage !== 'New') await Buyer.updateMany({ ...where, lastContacted: null }, { lastContacted: new Date() });
    result = { updated: u.modifiedCount };
  } else if (action === 'delete') {
    const d = await Buyer.deleteMany(where);
    await logActivity('edit', `Deleted ${d.deletedCount} buyers`);
    result = { deleted: d.deletedCount };
  } else throw httpError(400, 'Unknown action');
  res.json(result);
}));

// POST /api/buyers  (manual entry). 409 with the existing record on duplicate unless ?force=1
r.post('/', ah(async (req, res) => {
  const b = cleanBuyer(req.body, { source: 'Manual' });
  const errs = validate(b);
  if (b.email && !isEmail(b.email)) errs.push('Email address looks invalid');
  if (errs.length) throw httpError(400, errs.join(' · '));
  if (req.query.force !== '1') {
    const dup = await findDuplicate(b);
    if (dup) throw httpError(409, 'This buyer is already in the database', { data: { duplicate: dup.toJSON() } });
  }
  const doc = await Buyer.create(b);
  await logActivity(doc.source === 'Manual' ? 'manual' : 'edit', `Added ${doc.company} (${doc.country})${doc.source === 'Manual' ? ' by manual research' : ''}`);
  res.status(201).json(doc);
}));

r.get('/:id', ah(async (req, res) => {
  const doc = await Buyer.findById(req.params.id);
  if (!doc) throw httpError(404, 'Buyer not found');
  res.json(doc);
}));

r.patch('/:id', ah(async (req, res) => {
  const doc = await Buyer.findById(req.params.id);
  if (!doc) throw httpError(404, 'Buyer not found');
  const next = cleanBuyer({ ...doc.toObject(), ...req.body });
  const errs = validate(next);
  if (errs.length) throw httpError(400, errs.join(' · '));
  const { addedAt, ...rest } = next; // addedAt is not editable
  doc.set(rest);
  if (!req.body.lastContacted && !doc.lastContacted && next.pipeline !== 'New') doc.lastContacted = new Date();
  await doc.save();
  res.json(doc);
}));

// POST /api/buyers/:id/contact  log an outreach today
r.post('/:id/contact', ah(async (req, res) => {
  const doc = await Buyer.findById(req.params.id);
  if (!doc) throw httpError(404, 'Buyer not found');
  doc.lastContacted = new Date();
  if (doc.pipeline === 'New') doc.pipeline = 'Contacted';
  await doc.save();
  res.json(doc);
}));

r.delete('/:id', ah(async (req, res) => {
  const doc = await Buyer.findByIdAndDelete(req.params.id);
  if (!doc) throw httpError(404, 'Buyer not found');
  await logActivity('edit', `Deleted ${doc.company}`);
  res.json({ deleted: 1 });
}));

export default r;
