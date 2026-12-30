import { useEffect, useState } from 'react';
import { useApp } from '../lib/AppContext.jsx';
import { api } from '../lib/api.js';
import { fmt, fmtWhen } from '../lib/format.js';
import { PageHeader, Options, Status, ErrorNote } from '../components/ui.jsx';

const TEMPLATE = 'Company,Contact name,Job title,Email,Phone,LinkedIn URL,Website,Country,City,Industry,Company size,Hiring roles,Engagement type,Notes\r\n'
  + 'Example Corp,Jane Doe,Talent Acquisition Lead,jane.doe@examplecorp.example,+1 555-0100,,https://examplecorp.example,United States,Dallas,IT Services,201-1000,Java Developer; Data Engineer,C2C,\r\n';

export default function Import() {
  const { meta, changed, toast, version } = useApp();
  const [parsed, setParsed] = useState(null); // { file, headers, rows, map }
  const [opts, setOpts] = useState({ mode: 'skip', verification: 'Unverified' });
  const [review, setReview] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [paste, setPaste] = useState('');
  const [over, setOver] = useState(false);
  const [history, setHistory] = useState([]);

  useEffect(() => { api.get('/imports').then(setHistory).catch(() => {}); }, [version]);

  // re-validate on the server whenever the mapping or options change
  useEffect(() => {
    if (!parsed) return undefined;
    let live = true;
    api.post('/imports/run', { rows: parsed.rows, map: parsed.map, ...opts, dryRun: true })
      .then((r) => live && setReview(r)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [parsed, opts]);

  const load = async (body) => {
    setError(''); setBusy(true);
    try { setParsed(await api.post('/imports/parse', body)); setReview(null); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const loadFile = (file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    load(fd);
  };

  const doImport = async () => {
    setBusy(true);
    try {
      const r = await api.post('/imports/run', { file: parsed.file, rows: parsed.rows, map: parsed.map, ...opts });
      setParsed(null); setReview(null); changed();
      toast(`Import done: ${r.added} added, ${r.updated} updated, ${r.skipped} skipped`);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const downloadTemplate = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + TEMPLATE], { type: 'text/csv' }));
    a.download = 'buyer_import_template.csv';
    a.click();
  };

  if (!meta) return null;
  const s = review?.summary || { ok: 0, bademail: 0, dup: 0, skip: 0 };
  const willAdd = s.ok + s.bademail;
  const STATUS = {
    ok: <Status cls="good" icon="✓">Ready</Status>,
    bademail: <Status cls="critical" icon="✕">Invalid email (flagged)</Status>,
    dup: <Status cls="warning" icon="!">Duplicate ({opts.mode === 'update' ? 'will update' : 'will skip'})</Status>,
  };

  return (
    <>
      <PageHeader title="Import file" sub="Bring in buyer lists from Excel, CSV or JSON with column mapping and duplicate checks">
        <button className="btn" type="button" onClick={downloadTemplate}>Download CSV template</button>
      </PageHeader>
      <div className="steps"><span className={!parsed ? 'on' : ''}>1 · Upload</span><span className={parsed ? 'on' : ''}>2 · Map columns & review</span><span>3 · Import</span></div>
      <ErrorNote error={error} />

      {!parsed ? (
        <div className="grid g-1-1">
          <section className="card">
            <div className="card-head"><div><h2>Upload a buyer list</h2><p className="muted">Excel (.xlsx), CSV, TSV or JSON, up to 10 MB. Or paste rows below.</p></div></div>
            <div className={`drop${over ? ' over' : ''}`}
              onDragEnter={(e) => { e.preventDefault(); setOver(true); }} onDragOver={(e) => { e.preventDefault(); setOver(true); }}
              onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); loadFile(e.dataTransfer.files[0]); }}>
              <p style={{ fontSize: 26, margin: 0 }}>⤒</p>
              <p><b>Drop a file here</b> or <label className="link-btn" style={{ cursor: 'pointer', textDecoration: 'underline' }}>browse<input type="file" hidden accept=".xlsx,.csv,.tsv,.txt,.json" onChange={(e) => loadFile(e.target.files[0])} /></label></p>
              <p className="muted" style={{ fontSize: 12.5 }}>{busy ? 'Reading file…' : 'Columns are matched automatically. You can fix the mapping in the next step.'}</p>
            </div>
            <label className="field" style={{ marginTop: 14 }}>Or paste rows copied from Excel / Google Sheets (first row = headers)
              <textarea rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'Company\tContact\tEmail\tCountry…'} />
            </label>
            <div className="form-actions"><button className="btn primary" type="button" disabled={!paste.trim() || busy} onClick={() => load({ text: paste, name: 'Pasted data' })}>Use pasted data</button></div>
          </section>
          <section className="card">
            <div className="card-head"><div><h2>What happens on import</h2></div></div>
            <ul className="tips">
              <li><b>Required:</b> company, country, and an email or contact name. Rows without them are skipped.</li>
              <li><b>Duplicates</b> are detected by email, or company + contact name. Choose to skip them or update the existing record.</li>
              <li><b>Invalid emails</b> are imported but flagged “Invalid” so they show up in Data quality.</li>
              <li>Country names and codes are normalised (USA, US, UK, UAE → full names).</li>
              <li>Roles can be separated by commas, semicolons or “|”.</li>
            </ul>
          </section>
        </div>
      ) : (
        <>
          <section className="card">
            <div className="card-head">
              <div><h2>Map columns · {parsed.file}</h2><p className="muted">{fmt(parsed.rows.length)} rows, {parsed.headers.length} columns found. Matched automatically. Change any that are wrong.</p></div>
              <button className="btn" type="button" onClick={() => { setParsed(null); setReview(null); }}>Choose another file</button>
            </div>
            <div className="map-grid">
              {meta.fields.map((f) => (
                <label key={f.key} className="field">{f.label}{f.required ? ' *' : ''}
                  <select value={parsed.map[f.key] || ''} onChange={(e) => setParsed({ ...parsed, map: { ...parsed.map, [f.key]: e.target.value } })}>
                    <Options list={parsed.headers} placeholder="— not mapped —" />
                  </select>
                </label>
              ))}
            </div>
          </section>
          <section className="card mt">
            <div className="card-head"><div><h2>Review</h2><p className="muted">Showing the first {Math.min(50, parsed.rows.length)} of {fmt(parsed.rows.length)} rows</p></div></div>
            <div className="summary-line">
              <span><Status cls="good" icon="✓" /> Ready <b>{fmt(s.ok)}</b></span>
              <span><Status cls="critical" icon="✕" /> Invalid email, imported & flagged <b>{fmt(s.bademail)}</b></span>
              <span><Status cls="warning" icon="!" /> Duplicates <b>{fmt(s.dup)}</b></span>
              <span>Skipped, missing required fields <b>{fmt(s.skip)}</b></span>
            </div>
            <div className="table-wrap" style={{ maxHeight: 380 }}>
              <table className="data-table compact">
                <thead><tr><th>#</th><th>Status</th><th>Company</th><th>Contact</th><th>Email</th><th>Country</th><th>Industry</th><th>Roles</th></tr></thead>
                <tbody>{(review?.preview || []).map((p, i) => (
                  <tr key={i} className={p.status === 'skip' || p.status === 'bademail' ? 'row-bad' : p.status === 'dup' ? 'row-warn' : ''}>
                    <td className="muted">{i + 1}</td>
                    <td>{p.status === 'skip' ? <Status cls="critical" icon="✕">{p.error}</Status> : STATUS[p.status]}</td>
                    <td>{p.company}</td><td>{p.contact}</td><td>{p.email}</td><td>{p.country}</td><td>{p.industry}</td><td className="ellipsis">{p.roles.join(', ')}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="form-grid" style={{ marginTop: 14 }}>
              <div className="field">Duplicates
                <label className="inline-check"><input type="radio" name="dupMode" checked={opts.mode === 'skip'} onChange={() => setOpts({ ...opts, mode: 'skip' })} /> Skip, keep the existing record</label>
                <label className="inline-check"><input type="radio" name="dupMode" checked={opts.mode === 'update'} onChange={() => setOpts({ ...opts, mode: 'update' })} /> Update the existing record with non-empty values</label>
              </div>
              <label>Mark new contacts as
                <select value={opts.verification} onChange={(e) => setOpts({ ...opts, verification: e.target.value })}><Options list={['Unverified', 'Verified']} /></select>
                <span className="hint">Choose Verified only if the list was already checked.</span>
              </label>
            </div>
            <div className="form-actions">
              <button className="btn primary" type="button" disabled={busy || !review || !(willAdd + (opts.mode === 'update' ? s.dup : 0))} onClick={doImport}>
                Import {fmt(willAdd)} new{opts.mode === 'update' && s.dup ? ` + update ${fmt(s.dup)}` : ''}
              </button>
            </div>
          </section>
        </>
      )}

      <section className="card mt">
        <div className="card-head"><div><h2>Import history</h2></div></div>
        {history.length ? (
          <div className="table-wrap"><table className="data-table compact">
            <thead><tr><th>When</th><th>File</th><th className="num">Rows</th><th className="num">Added</th><th className="num">Updated</th><th className="num">Skipped</th></tr></thead>
            <tbody>{history.map((m) => (
              <tr key={m.id}><td>{fmtWhen(m.at)}</td><td>{m.file}</td><td className="num">{fmt(m.rows)}</td><td className="num">{fmt(m.added)}</td><td className="num">{fmt(m.updated)}</td><td className="num">{fmt(m.skipped)}</td></tr>
            ))}</tbody>
          </table></div>
        ) : <p className="empty">No imports yet.</p>}
      </section>
    </>
  );
}
