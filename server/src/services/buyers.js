import mongoose from 'mongoose';
import Buyer from '../models/Buyer.js';
import { FIELDS, PIPELINE, VERIFICATION } from '../constants.js';
import { cleanBuyer, validate, dupKeys, emailKeyOf, nameKeyOf, escapeRegex } from '../utils/normalize.js';

/** Build a MongoDB filter from the buyer-database query string. */
export function buildFilter(f = {}) {
  const m = {};
  for (const k of ['country', 'industry', 'source', 'pipeline', 'verification']) if (f[k]) m[k] = String(f[k]);
  const q = String(f.q || '').trim();
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    m.$or = ['company', 'contact', 'email', 'title', 'city', 'country', 'roles'].map((k) => ({ [k]: rx }));
  }
  return m;
}

export const toObjectIds = (ids = []) => ids.filter((id) => mongoose.isValidObjectId(id)).map((id) => new mongoose.Types.ObjectId(id));

const SORTABLE = ['company', 'contact', 'country', 'industry', 'source', 'pipeline', 'verification', 'addedAt'];

/** Paged, sorted list. Stage and verification sort by their workflow order, not alphabetically. */
export async function listBuyers(query) {
  const match = buildFilter(query);
  const sort = SORTABLE.includes(query.sort) ? query.sort : 'addedAt';
  const dir = Number(query.dir) === 1 ? 1 : -1;
  const limit = Math.min(200, Math.max(1, Number(query.limit) || 25));
  const page = Math.max(1, Number(query.page) || 1);
  let sortKey = '_sortText';
  let add = { _sortText: { $toLower: `$${sort}` } };
  if (sort === 'addedAt') { sortKey = 'addedAt'; add = {}; }
  if (sort === 'pipeline') add = { _rank: { $indexOfArray: [PIPELINE, '$pipeline'] } };
  if (sort === 'verification') add = { _rank: { $indexOfArray: [VERIFICATION, '$verification'] } };
  if (add._rank) sortKey = '_rank';
  const [res] = await Buyer.aggregate([
    { $match: match },
    ...(Object.keys(add).length ? [{ $addFields: add }] : []),
    { $sort: { [sortKey]: dir, _id: dir } },
    { $facet: { items: [{ $skip: (page - 1) * limit }, { $limit: limit }], total: [{ $count: 'n' }] } },
  ]);
  const total = res.total[0]?.n || 0;
  const items = res.items.map(({ _id, _rank, _sortText, __v, emailKey, nameKey, ...b }) => ({ id: String(_id), ...b }));
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)), limit };
}

/** Find an existing buyer that matches by email, or company + contact. */
export async function findDuplicate(b, excludeId) {
  const or = [];
  const e = emailKeyOf(b), n = nameKeyOf(b);
  if (e) or.push({ emailKey: e });
  if (n) or.push({ nameKey: n });
  if (!or.length) return null;
  const q = { $or: or };
  if (excludeId) q._id = { $ne: excludeId };
  return Buyer.findOne(q).sort({ addedAt: 1 });
}

/** Index of existing buyers for a batch of records, keyed like dupKeys(). */
export async function existingIndex(records) {
  const ek = [...new Set(records.map(emailKeyOf).filter(Boolean))];
  const nk = [...new Set(records.map(nameKeyOf).filter(Boolean))];
  const idx = new Map();
  if (!ek.length && !nk.length) return idx;
  const docs = await Buyer.find({ $or: [{ emailKey: { $in: ek } }, { nameKey: { $in: nk } }] }).sort({ addedAt: 1 });
  for (const d of docs) {
    if (d.emailKey && !idx.has('e:' + d.emailKey)) idx.set('e:' + d.emailKey, d);
    if (d.nameKey && !idx.has('n:' + d.nameKey)) idx.set('n:' + d.nameKey, d);
  }
  return idx;
}

/**
 * Insert many records with de-duplication.
 * mode 'skip': keep existing records. mode 'update': fill existing records with non-empty incoming values.
 */
export async function upsertBuyers(records, { mode = 'skip', defaults = {} } = {}) {
  const res = { added: 0, updated: 0, skipped: 0, invalid: 0 };
  const clean = records.map((r) => cleanBuyer(r, defaults));
  const valid = clean.filter((b) => (validate(b).length ? (res.invalid++, false) : true));
  const idx = await existingIndex(valid);
  const toInsert = [];
  const toSave = new Set();
  for (const b of valid) {
    const keys = dupKeys(b);
    const hit = keys.map((k) => idx.get(k)).find(Boolean);
    if (hit) {
      if (mode === 'update' && hit instanceof Buyer) {
        for (const f of FIELDS) {
          const v = b[f.key];
          if (Array.isArray(v) ? v.length : v) hit[f.key] = v;
        }
        toSave.add(hit);
        res.updated++;
      } else res.skipped++;
      continue;
    }
    toInsert.push(b);
    keys.forEach((k) => idx.set(k, b));
    res.added++;
  }
  if (toInsert.length) await Buyer.insertMany(toInsert);
  for (const d of toSave) await d.save();
  return res;
}
