import ExcelJS from 'exceljs';

// ---------- reading ----------
function detectDelimiter(text) {
  const line = text.split(/\r?\n/).find((l) => l.trim()) || '';
  const counts = [['\t', (line.match(/\t/g) || []).length], [',', (line.match(/,/g) || []).length], [';', (line.match(/;/g) || []).length]];
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] ? counts[0][0] : ',';
}

/** RFC-4180 style CSV/TSV parser (quotes, escaped quotes, newlines in quotes). */
export function parseDelimited(text, delim) {
  text = String(text).replace(/^\uFEFF/, '');
  delim = delim || detectDelimiter(text);
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; } else field += ch;
    } else if (ch === '"' && field === '') q = true;
    else if (ch === delim) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return toTable(rows);
}

function toTable(rows) {
  if (!rows.length) return { headers: [], rows: [] };
  const headers = rows[0].map((h, i) => String(h ?? '').trim() || `Column ${i + 1}`);
  const out = rows.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, String(r[i] ?? '').trim()])));
  return { headers, rows: out };
}

export const pluck = (data, path) => (!path ? data : path.split('.').filter(Boolean).reduce((o, k) => (o == null ? o : o[k]), data));

export function fromObjects(list) {
  const headers = [];
  list.forEach((o) => Object.keys(o || {}).forEach((k) => { if (!headers.includes(k)) headers.push(k); }));
  const rows = list.map((o) => Object.fromEntries(headers.map((h) => {
    const v = o?.[h];
    return [h, v == null ? '' : Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v)];
  })));
  return { headers, rows };
}

/** JSON array of objects, or an object holding one (optionally at "data.items"). */
export function parseJson(text, path) {
  let data = pluck(JSON.parse(text), path);
  if (!Array.isArray(data)) {
    const arr = data && typeof data === 'object' && Object.values(data).find(Array.isArray);
    if (!arr) throw new Error('No list of records found in the JSON');
    data = arr;
  }
  return fromObjects(data);
}

const cellText = (v) => {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if (v.richText) return v.richText.map((t) => t.text).join('');
    if ('text' in v) return String(v.text);
    if ('result' in v) return cellText(v.result);
    if (v.error) return '';
  }
  return String(v);
};

export async function parseXlsx(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets.find((s) => s.actualRowCount > 0);
  if (!ws) return { headers: [], rows: [] };
  const rows = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const vals = [];
    for (let c = 1; c <= ws.actualColumnCount; c++) vals.push(cellText(row.getCell(c).value).trim());
    if (vals.some(Boolean)) rows.push(vals);
  });
  return toTable(rows);
}

/** Parse an uploaded file buffer by extension/content. */
export async function parseUpload(name, buffer) {
  if (/\.xlsx$/i.test(name)) return parseXlsx(buffer);
  if (/\.xls$/i.test(name)) throw new Error('Old .xls files are not supported. Save as .xlsx or CSV.');
  const text = buffer.toString('utf8');
  if (/\.json$/i.test(name) || /^\s*[[{]/.test(text)) return parseJson(text);
  return parseDelimited(text);
}

// ---------- writing ----------
const flat = (v) => (Array.isArray(v) ? v.join('; ') : v instanceof Date ? v.toISOString().slice(0, 10) : v == null ? '' : String(v));

export function toCsv(rows, cols) {
  const q = (v) => {
    let s = flat(v);
    if (/^[=@]/.test(s) || /^[+\-][^\d\s]/.test(s)) s = "'" + s; // spreadsheet formula injection guard
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return '\uFEFF' + [cols.map((c) => q(c.label)).join(','), ...rows.map((r) => cols.map((c) => q(r[c.key])).join(','))].join('\r\n');
}

export async function toXlsx(rows, cols, sheetName = 'Buyers') {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'BuyerDesk';
  const ws = wb.addWorksheet(sheetName, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = cols.map((c) => ({
    header: c.label,
    key: c.key,
    width: Math.min(60, Math.max(c.label.length, ...rows.slice(0, 300).map((r) => flat(r[c.key]).length)) + 2),
  }));
  rows.forEach((r) => ws.addRow(Object.fromEntries(cols.map((c) => [c.key, flat(r[c.key])]))));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B64BE' } };
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return wb.xlsx.writeBuffer();
}
