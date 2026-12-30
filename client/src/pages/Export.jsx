import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../lib/AppContext.jsx';
import { api, download } from '../lib/api.js';
import { fmt, fmtWhen, today, describeFilter } from '../lib/format.js';
import { PageHeader, Options, ErrorNote } from '../components/ui.jsx';

const OUTREACH = ['company', 'contact', 'title', 'email', 'phone', 'linkedin', 'country', 'city', 'industry', 'roles'];
const DEFAULT_COLS = [...OUTREACH, 'verification', 'pipeline'];

export default function Export() {
  const { meta, buyerFilter, selection, changed, toast, version } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const [scope, setScope] = useState(() => loc.state?.scope || 'all');
  const [narrow, setNarrow] = useState({ country: '', pipeline: '' });
  const [cols, setCols] = useState(DEFAULT_COLS);
  const [format, setFormat] = useState('xlsx');
  const [filename, setFilename] = useState('');
  const [preview, setPreview] = useState(null);
  const [counts, setCounts] = useState({});
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const effectiveScope = scope === 'selected' && !selection.size ? 'all' : scope;
  const body = { scope: effectiveScope, filter: buyerFilter, ids: [...selection], ...narrow, columns: cols };
  const bodyKey = JSON.stringify(body);

  useEffect(() => {
    let live = true;
    if (!cols.length) { setPreview({ count: 0, sample: [] }); return undefined; }
    api.post('/exports/preview', body).then((p) => live && (setPreview(p), setError(''))).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [bodyKey, version]); // eslint-disable-line react-hooks/exhaustive-deps

  // counts shown next to each scope option
  useEffect(() => {
    const c = ['country'];
    Promise.all(['all', 'filtered', 'verified'].map((s) => api.post('/exports/preview', { scope: s, filter: buyerFilter, columns: c }).then((p) => [s, p.count])))
      .then((r) => setCounts(Object.fromEntries(r))).catch(() => {});
    api.get('/exports').then(setHistory).catch(() => {});
  }, [buyerFilter, version]);

  if (!meta) return null;
  const columns = meta.exportColumns.filter((c) => cols.includes(c.key));
  const defName = `buyers_${effectiveScope}${narrow.country ? `_${narrow.country.toLowerCase().replace(/\W+/g, '_')}` : ''}_${today()}`;
  const scopeLabel = { all: 'All buyers', filtered: `Buyer filter: ${describeFilter(buyerFilter)}`, verified: 'Verified only', selected: 'Selected rows' }[effectiveScope]
    + (narrow.country ? ` · ${narrow.country}` : '') + (narrow.pipeline ? ` · ${narrow.pipeline}` : '');

  const doExport = async () => {
    setBusy(true);
    try {
      const r = await download('/exports', { ...body, format, filename: filename || defName, scopeLabel });
      changed();
      toast(`${r.name} downloaded (${fmt(r.rows)} rows)`);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const scopeOpt = (v, label, n, sub, disabled) => (
    <label className="inline-check" style={{ alignItems: 'flex-start', padding: '6px 0' }}>
      <input type="radio" name="scope" checked={effectiveScope === v} disabled={disabled} onChange={() => { setScope(v); setFilename(''); }} />
      <span><b>{label}</b> <span className="muted">({fmt(n)})</span>{sub && <span className="muted" style={{ display: 'block', fontSize: 12 }}>{sub}</span>}</span>
    </label>
  );

  return (
    <>
      <PageHeader title="Export" sub="Send buyer data to Excel, CSV or JSON for campaigns, CRM or sharing">
        <button className="btn" type="button" onClick={() => nav('/buyers')}>Open database</button>
      </PageHeader>
      <ErrorNote error={error} />
      <div className="grid g-1-1">
        <div className="grid" style={{ alignContent: 'start' }}>
          <section className="card">
            <div className="card-head"><div><h2>1 · Which buyers?</h2></div></div>
            {scopeOpt('all', 'All buyers', counts.all ?? 0)}
            {scopeOpt('filtered', 'Current Buyer database filter', counts.filtered ?? 0, describeFilter(buyerFilter))}
            {scopeOpt('verified', 'Verified contacts only', counts.verified ?? 0, 'Recommended for email campaigns')}
            {scopeOpt('selected', 'Selected rows', selection.size, selection.size ? '' : 'Select rows in the Buyer database first', !selection.size)}
            <div className="form-grid" style={{ marginTop: 10 }}>
              <label>Narrow by country<select value={narrow.country} onChange={(e) => { setNarrow({ ...narrow, country: e.target.value }); setFilename(''); }}><Options list={meta.countries} placeholder="Any country" /></select></label>
              <label>Narrow by stage<select value={narrow.pipeline} onChange={(e) => setNarrow({ ...narrow, pipeline: e.target.value })}><Options list={meta.pipeline} placeholder="Any stage" /></select></label>
            </div>
          </section>
          <section className="card">
            <div className="card-head"><div><h2>2 · Columns</h2></div>
              <div className="actions"><button className="btn sm" type="button" onClick={() => setCols(OUTREACH)}>Outreach list</button><button className="btn sm" type="button" onClick={() => setCols(meta.exportColumns.map((c) => c.key))}>Full record</button></div></div>
            <div className="checks">
              {meta.exportColumns.map((c) => (
                <label key={c.key}><input type="checkbox" checked={cols.includes(c.key)} onChange={() => setCols(cols.includes(c.key) ? cols.filter((x) => x !== c.key) : meta.exportColumns.map((x) => x.key).filter((k) => k === c.key || cols.includes(k)))} /> {c.label}</label>
              ))}
            </div>
          </section>
          <section className="card">
            <div className="card-head"><div><h2>3 · Format</h2></div></div>
            <div className="seg-ctl">
              {[['xlsx', 'Excel (.xlsx)'], ['csv', 'CSV'], ['json', 'JSON']].map(([v, l]) => <button key={v} type="button" className={format === v ? 'on' : ''} onClick={() => setFormat(v)}>{l}</button>)}
            </div>
            <label className="field" style={{ marginTop: 12 }}>File name<input value={filename || defName} onChange={(e) => setFilename(e.target.value)} /></label>
          </section>
        </div>
        <div className="grid" style={{ alignContent: 'start' }}>
          <section className="card">
            <div className="card-head">
              <div><h2>Preview</h2><p className="muted">{fmt(preview?.count)} rows × {columns.length} columns</p></div>
              <button className="btn primary" type="button" disabled={busy || !preview?.count || !columns.length} onClick={doExport}>⤓ Export {fmt(preview?.count)} rows</button>
            </div>
            {preview?.count > 0 && columns.length > 0 ? (
              <div className="table-wrap" style={{ maxHeight: 280 }}><table className="data-table compact">
                <thead><tr>{columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
                <tbody>{preview.sample.map((r, i) => <tr key={i}>{columns.map((c) => <td key={c.key} className="ellipsis">{String(r[c.key] ?? '')}</td>)}</tr>)}</tbody>
              </table></div>
            ) : <p className="empty">{preview ? 'Nothing to export with these settings.' : 'Loading…'}</p>}
          </section>
          <section className="card">
            <div className="card-head"><div><h2>Export history</h2></div></div>
            {history.length ? (
              <div className="table-wrap"><table className="data-table compact">
                <thead><tr><th>When</th><th>File</th><th>Scope</th><th className="num">Rows</th></tr></thead>
                <tbody>{history.map((x) => (
                  <tr key={x.id}><td style={{ whiteSpace: 'nowrap' }}>{fmtWhen(x.at)}</td><td className="ellipsis" title={x.file}>{x.file}</td><td className="ellipsis" title={x.scope}>{x.scope}</td><td className="num">{fmt(x.rows)}</td></tr>
                ))}</tbody>
              </table></div>
            ) : <p className="empty">No exports yet.</p>}
          </section>
        </div>
      </div>
    </>
  );
}
