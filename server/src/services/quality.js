import Buyer from '../models/Buyer.js';
import { DAY } from '../constants.js';

export const ISSUE_TYPES = ['duplicate', 'invalid-email', 'unverified', 'missing-contact', 'stale'];

/** Map of duplicate buyer id -> { of, ofAddedAt, by }. The oldest record in each group is the original. */
export async function duplicateMap() {
  const out = new Map();
  for (const [field, by] of [['emailKey', 'email'], ['nameKey', 'company + contact']]) {
    const groups = await Buyer.aggregate([
      { $match: { [field]: { $ne: null } } },
      { $sort: { addedAt: 1, _id: 1 } },
      { $group: { _id: `$${field}`, ids: { $push: '$_id' }, first: { $first: '$addedAt' }, n: { $sum: 1 } } },
      { $match: { n: { $gt: 1 } } },
    ]);
    for (const g of groups) {
      g.ids.slice(1).forEach((id) => {
        const k = String(id);
        if (!out.has(k)) out.set(k, { of: String(g.ids[0]), ofAddedAt: g.first, by });
      });
    }
  }
  return out;
}

const queries = (now = Date.now()) => ({
  'invalid-email': { emailKey: null },
  unverified: { verification: 'Unverified', emailKey: { $ne: null } },
  'missing-contact': { phone: '', linkedin: '' },
  stale: { pipeline: 'New', addedAt: { $lt: new Date(now - 60 * DAY) } },
});

export async function issueCounts() {
  const q = queries();
  const [dups, invalid, unverified, missing, stale, total] = await Promise.all([
    duplicateMap(),
    Buyer.countDocuments(q['invalid-email']),
    Buyer.countDocuments(q.unverified),
    Buyer.countDocuments(q['missing-contact']),
    Buyer.countDocuments(q.stale),
    Buyer.countDocuments(),
  ]);
  const blockingIds = new Set([...dups.keys()]);
  (await Buyer.find(q['invalid-email']).select('_id').lean()).forEach((d) => blockingIds.add(String(d._id)));
  return {
    counts: { duplicate: dups.size, 'invalid-email': invalid, unverified, 'missing-contact': missing, stale },
    blocking: dups.size + invalid,
    healthyPct: total ? Math.round(((total - blockingIds.size) / total) * 100) : 100,
    total,
  };
}

const days = (d) => Math.round((Date.now() - new Date(d)) / DAY);
const fmt = (d) => new Date(d).toLocaleDateString('en-GB');

/** Items for one issue type, with a human-readable detail. */
export async function issueItems(type, limit = 100) {
  if (type === 'duplicate') {
    const dups = await duplicateMap();
    const docs = await Buyer.find({ _id: { $in: [...dups.keys()] } }).sort({ addedAt: -1 });
    return { total: docs.length, items: docs.slice(0, limit).map((b) => { const d = dups.get(String(b._id)); return { type, buyer: b.toJSON(), detail: `Same ${d.by} as record added ${fmt(d.ofAddedAt)}`, of: d.of }; }) };
  }
  const q = queries()[type];
  if (!q) throw Object.assign(new Error('Unknown issue type'), { status: 400 });
  const [total, docs] = await Promise.all([Buyer.countDocuments(q), Buyer.find(q).sort({ addedAt: type === 'stale' ? 1 : -1 }).limit(limit)]);
  const detail = (b) => ({
    'invalid-email': b.email ? `"${b.email}" is not a valid address` : 'No email address',
    unverified: 'Verify the contact before outreach',
    'missing-contact': 'No phone and no LinkedIn profile',
    stale: `Not contacted in ${days(b.addedAt)} days`,
  })[type];
  return { total, items: docs.map((b) => ({ type, buyer: b.toJSON(), detail: detail(b) })) };
}
