import { Router } from 'express';
import Buyer from '../models/Buyer.js';
import { ExportLog, logActivity } from '../models/Logs.js';
import { ah, httpError } from '../middleware/errors.js';
import { buildFilter, toObjectIds } from '../services/buyers.js';
import { toCsv, toXlsx } from '../utils/files.js';
import { EXPORT_COLUMNS } from '../constants.js';

const r = Router();

/** Body: { scope: all|filtered|verified|selected, filter, ids, country, pipeline, columns, format, filename } */
function whereFor(body) {
  const { scope = 'all', filter = {}, ids = [], country, pipeline } = body;
  let where = {};
  if (scope === 'filtered') where = buildFilter(filter);
  else if (scope === 'verified') where = { verification: 'Verified' };
  else if (scope === 'selected') where = { _id: { $in: toObjectIds(ids) } };
  if (country) where.country = country;
  if (pipeline) where.pipeline = pipeline;
  return where;
}
const columnsFor = (keys) => {
  const cols = EXPORT_COLUMNS.filter((c) => (keys || []).includes(c.key));
  if (!cols.length) throw httpError(400, 'Choose at least one column');
  return cols;
};
const toRow = (b, cols) => Object.fromEntries(cols.map((c) => {
  const v = b[c.key];
  if (Array.isArray(v)) return [c.key, v.join('; ')];
  if (v instanceof Date) return [c.key, v.toISOString().slice(0, 10)];
  return [c.key, v ?? ''];
}));

// POST /api/exports/preview -> { count, sample }
r.post('/preview', ah(async (req, res) => {
  const cols = columnsFor(req.body.columns);
  const where = whereFor(req.body);
  const [count, docs] = await Promise.all([Buyer.countDocuments(where), Buyer.find(where).sort({ addedAt: -1 }).limit(6).lean()]);
  res.json({ count, sample: docs.map((b) => toRow(b, cols)) });
}));

// POST /api/exports -> file download (xlsx | csv | json), logged to history
r.post('/', ah(async (req, res) => {
  const { format = 'xlsx', scopeLabel = 'All buyers' } = req.body;
  if (!['xlsx', 'csv', 'json'].includes(format)) throw httpError(400, 'Unknown format');
  const cols = columnsFor(req.body.columns);
  const docs = await Buyer.find(whereFor(req.body)).sort({ addedAt: -1 }).lean();
  const rows = docs.map((b) => toRow(b, cols));
  const base = String(req.body.filename || `buyers_${new Date().toISOString().slice(0, 10)}`).trim().replace(/[\\/:*?"<>|\r\n]+/g, '_').replace(/\.(xlsx|csv|json)$/i, '') || 'buyers';
  const name = `${base}.${format}`;

  await ExportLog.create({ format, rows: rows.length, scope: String(scopeLabel).slice(0, 200), file: name });
  await logActivity('export', `Exported ${rows.length} buyers as ${format.toUpperCase()} (${scopeLabel})`);

  res.setHeader('Content-Disposition', `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`);
  res.setHeader('X-Export-Rows', String(rows.length));
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Export-Rows');
  if (format === 'xlsx') {
    res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(Buffer.from(await toXlsx(rows, cols)));
  } else if (format === 'csv') {
    res.type('text/csv; charset=utf-8').send(toCsv(rows, cols));
  } else {
    res.type('application/json').send(JSON.stringify(rows, null, 2));
  }
}));

r.get('/', ah(async (req, res) => res.json(await ExportLog.find().sort({ at: -1 }).limit(30))));

export default r;
