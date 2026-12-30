import { Router } from 'express';
import multer from 'multer';
import { ImportLog, logActivity } from '../models/Logs.js';
import { ah, httpError } from '../middleware/errors.js';
import { parseUpload, parseDelimited, parseJson } from '../utils/files.js';
import { autoMap, applyMap, cleanBuyer, validate, isEmail, dupKeys } from '../utils/normalize.js';
import { existingIndex, upsertBuyers } from '../services/buyers.js';

const r = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const MAX_ROWS = 20000;

// POST /api/imports/parse  multipart "file" (csv, tsv, txt, json, xlsx)  or JSON { text, name }
r.post('/parse', upload.single('file'), ah(async (req, res) => {
  let parsed, name;
  if (req.file) {
    name = req.file.originalname;
    parsed = await parseUpload(name, req.file.buffer);
  } else if (req.body?.text) {
    name = req.body.name || 'Pasted data';
    const t = String(req.body.text);
    parsed = /^\s*[[{]/.test(t) ? parseJson(t) : parseDelimited(t);
  } else throw httpError(400, 'Upload a file or paste some rows');
  if (!parsed.rows.length) throw httpError(400, 'No data rows found (the first row must be the column headers)');
  if (parsed.rows.length > MAX_ROWS) throw httpError(413, `Too many rows (${parsed.rows.length}). Split the file into parts of ${MAX_ROWS}.`);
  res.json({ file: name, headers: parsed.headers, rows: parsed.rows, map: autoMap(parsed.headers) });
}));

/** Status of each row: ok | bademail | dup | skip */
async function review(rows, map, verification) {
  const recs = rows.map((row) => cleanBuyer({ ...applyMap(row, map), source: 'Import', verification }));
  const idx = await existingIndex(recs);
  const seen = new Set();
  return recs.map((rec) => {
    const errs = validate(rec);
    let status = 'ok';
    const keys = dupKeys(rec);
    if (errs.length) status = 'skip';
    else if (keys.some((k) => idx.has(k) || seen.has(k))) status = 'dup';
    else if (rec.email && !isEmail(rec.email)) status = 'bademail';
    if (!errs.length) keys.forEach((k) => seen.add(k));
    return { rec, errs, status };
  });
}

// POST /api/imports/run { file, rows, map, mode: skip|update, verification, dryRun }
r.post('/run', ah(async (req, res) => {
  const { file = 'Import', rows = [], map = {}, mode = 'skip', verification = 'Unverified', dryRun = false } = req.body;
  if (!Array.isArray(rows) || !rows.length) throw httpError(400, 'No rows to import');
  if (rows.length > MAX_ROWS) throw httpError(413, 'Too many rows');
  const ver = verification === 'Verified' ? 'Verified' : 'Unverified';
  const pv = await review(rows, map, ver);
  const summary = { ok: 0, bademail: 0, dup: 0, skip: 0 };
  pv.forEach((p) => summary[p.status]++);
  if (dryRun) {
    return res.json({ summary, preview: pv.slice(0, 50).map((p) => ({ status: p.status, error: p.errs[0] || '', ...p.rec })) });
  }
  const r2 = await upsertBuyers(pv.filter((p) => p.status !== 'skip').map((p) => p.rec), { mode: mode === 'update' ? 'update' : 'skip', defaults: { source: 'Import', verification: ver } });
  const skipped = r2.skipped + r2.invalid + summary.skip;
  const log = await ImportLog.create({ file, rows: rows.length, added: r2.added, updated: r2.updated, skipped });
  await logActivity('import', `Imported ${file}: ${r2.added} added, ${r2.updated} updated, ${skipped} skipped`);
  res.json({ ...r2, skipped, log });
}));

r.get('/', ah(async (req, res) => res.json(await ImportLog.find().sort({ at: -1 }).limit(30))));

export default r;
