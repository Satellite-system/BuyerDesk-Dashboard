import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/AppContext.jsx';
import { api } from '../lib/api.js';
import { fmt, fmtWhen } from '../lib/format.js';
import { PageHeader, Options, VerifPill, Status, ErrorNote } from '../components/ui.jsx';

const INITIAL = { provider: 'demo', countries: ['United States'], industry: '', title: '', size: '', limit: '50', verifiedOnly: false, url: '', header: 'Authorization', key: '', path: '' };

export default function ApiExport() {
  const { meta, changed, toast, version } = useApp();
  const nav = useNavigate();
  const [cfg, setCfg] = useState(INITIAL);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ p: 0, msg: '' });
  const [error, setError] = useState('');
  const [result, setResult] = useState(null); // { job, records }
  const [picked, setPicked] = useState(new Set());
  const [jobs, setJobs] = useState([]);
  const timer = useRef();

  useEffect(() => { api.get('/api-export/jobs').then(setJobs).catch(() => {}); }, [version]);
  const set = (k) => (e) => setCfg({ ...cfg, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const toggleCountry = (c) => setCfg({ ...cfg, countries: cfg.countries.includes(c) ? cfg.countries.filter((x) => x !== c) : [...cfg.countries, c] });

  const run = async () => {
    setError(''); setResult(null); setRunning(true);
    const steps = cfg.provider === 'demo'
      ? ['Authenticating…', ...Array.from({ length: Math.ceil(Number(cfg.limit) / 25) }, (_, i, a) => `Fetching page ${i + 1} of ${a.length}…`), 'Checking for duplicates…']
      : ['Requesting endpoint…', 'Reading response…', 'Mapping fields…'];
    let i = 0;
    setProgress({ p: 8, msg: steps[0] });
    timer.current = setInterval(() => { i = Math.min(i + 1, steps.length - 1); setProgress({ p: Math.min(92, 8 + (i / steps.length) * 90), msg: steps[i] }); }, 300);
    try {
      const r = await api.post('/api-export/run', { ...cfg, limit: Number(cfg.limit) });
      setResult(r);
      setPicked(new Set(r.records.filter((x) => !x.duplicate && !x.errors.length).map((x) => x.tempId)));
    } catch (e) {
      setError(e.message);
    } finally {
      clearInterval(timer.current);
      setRunning(false);
      changed();
    }
  };

  const save = async () => {
    try {
      const records = result.records.filter((x) => picked.has(x.tempId));
      const r = await api.post(`/api-export/${result.job.id}/save`, { records });
      setResult(null);
      changed();
      toast(`${r.added} buyers added to the database${r.skipped ? `, ${r.skipped} duplicates skipped` : ''}`);
    } catch (e) { setError(e.message); }
  };

  if (!meta) return null;
  const recs = result?.records || [];
  const dups = recs.filter((x) => x.duplicate).length;
  const bad = recs.filter((x) => x.errors.length).length;

  return (
    <>
      <PageHeader title="API export" sub="Pull buyer records from a data provider by country, industry and decision-maker title">
        <button className="btn" type="button" onClick={() => nav('/buyers')}>Open database</button>
      </PageHeader>
      <div className="grid g-1-1">
        <section className="card">
          <div className="card-head"><div><h2>1 · API source</h2><p className="muted">Where buyer records are pulled from. Requests are made by the server.</p></div></div>
          <div className="seg-ctl" style={{ marginBottom: 12 }}>
            <button type="button" className={cfg.provider === 'demo' ? 'on' : ''} onClick={() => setCfg({ ...cfg, provider: 'demo' })}>Demo Buyer API</button>
            <button type="button" className={cfg.provider === 'custom' ? 'on' : ''} onClick={() => setCfg({ ...cfg, provider: 'custom' })}>Custom REST endpoint</button>
          </div>
          {cfg.provider === 'demo' ? (
            <p className="hint" style={{ marginTop: 0 }}>A built-in simulated data provider. It returns realistic fictional companies for the filters on the right, including some that are already in your database, so you can try de-duplication safely.</p>
          ) : (
            <>
              <div className="form-grid">
                <label className="full">Endpoint URL (GET, returns JSON)<input type="url" value={cfg.url} onChange={set('url')} placeholder="https://api.provider.com/v1/companies?country=US&limit=50" /></label>
                <label>Auth header<input value={cfg.header} onChange={set('header')} placeholder="Authorization" /></label>
                <label>API key / token<input type="password" value={cfg.key} onChange={set('key')} placeholder="Bearer …" autoComplete="off" /></label>
                <label className="full">Path to records in the response<input value={cfg.path} onChange={set('path')} placeholder="e.g. data.items (leave empty to auto-detect)" /></label>
              </div>
              <p className="hint">The key is sent with this one request and never stored. Field names are matched automatically (company, email, country…).</p>
            </>
          )}
        </section>
        <section className="card">
          <div className="card-head"><div><h2>2 · Who are you looking for?</h2><p className="muted">{cfg.provider === 'demo' ? 'Filters sent to the API' : 'For custom APIs, put filters in the endpoint URL'}</p></div></div>
          {cfg.provider === 'demo' ? (
            <>
              <div className="field" style={{ marginBottom: 12 }}>Target countries
                <div className="chips">
                  {meta.countries.slice(0, 14).map((c) => (
                    <button key={c} type="button" className={`chip-toggle${cfg.countries.includes(c) ? ' on' : ''}`} aria-pressed={cfg.countries.includes(c)} onClick={() => toggleCountry(c)}>{c}</button>
                  ))}
                </div>
              </div>
              <div className="form-grid">
                <label>Industry<select value={cfg.industry} onChange={set('industry')}><Options list={meta.industries} placeholder="Any industry" /></select></label>
                <label>Decision-maker title contains<input value={cfg.title} onChange={set('title')} placeholder="e.g. Talent, HR, Vendor" /></label>
                <label>Company size<select value={cfg.size} onChange={set('size')}><Options list={meta.sizes} placeholder="Any size" /></select></label>
                <label>Records to pull<select value={cfg.limit} onChange={set('limit')}><Options list={['25', '50', '100', '200']} /></select></label>
                <label className="inline-check full"><input type="checkbox" checked={cfg.verifiedOnly} onChange={set('verifiedOnly')} /> Only contacts with provider-verified emails</label>
              </div>
            </>
          ) : <p className="muted">The request is sent exactly as written in the endpoint URL.</p>}
          <div className="form-actions">
            <button className="btn primary" type="button" disabled={running} onClick={run}>⇣ {running ? 'Running…' : 'Run API export'}</button>
          </div>
          {running && <div><div className="progress"><span style={{ width: `${progress.p}%` }} /></div><p className="hint">{progress.msg}</p></div>}
          <ErrorNote error={error} />
        </section>
      </div>

      {result && (
        <section className="card mt">
          <div className="card-head">
            <div><h2>3 · Review and save</h2><p className="muted">Untick anything you don't want. Records already in your database are unticked.</p></div>
            <div className="actions">
              <button className="btn" type="button" onClick={() => setResult(null)}>Discard</button>
              <button className="btn primary" type="button" disabled={!picked.size} onClick={save}>Save {picked.size} to database</button>
            </div>
          </div>
          <div className="summary-line">
            <span>Fetched <b>{fmt(recs.length)}</b></span><span>New <b>{fmt(recs.length - dups - bad)}</b></span>
            <span><Status cls="warning" icon="!" /> Already in database <b>{fmt(dups)}</b></span>
            <span><Status cls="good" icon="✓" /> Verified emails <b>{fmt(recs.filter((x) => x.verification === 'Verified').length)}</b></span>
            {bad > 0 && <span><Status cls="critical" icon="✕" /> Unusable <b>{bad}</b></span>}
          </div>
          <div className="table-wrap" style={{ maxHeight: 420 }}>
            <table className="data-table compact">
              <thead><tr>
                <th className="chk"><input type="checkbox" aria-label="Select all" checked={picked.size > 0 && picked.size === recs.filter((x) => !x.errors.length).length}
                  onChange={(e) => setPicked(new Set(e.target.checked ? recs.filter((x) => !x.errors.length).map((x) => x.tempId) : []))} /></th>
                <th>Company</th><th>Contact</th><th>Email</th><th>Country</th><th>Industry</th><th>Hiring for</th><th>Verification</th><th>Check</th>
              </tr></thead>
              <tbody>{recs.map((x) => (
                <tr key={x.tempId} className={x.errors.length ? 'row-bad' : x.duplicate ? 'row-warn' : ''}>
                  <td className="chk"><input type="checkbox" disabled={!!x.errors.length} checked={picked.has(x.tempId)}
                    onChange={() => { const s = new Set(picked); s.has(x.tempId) ? s.delete(x.tempId) : s.add(x.tempId); setPicked(s); }} /></td>
                  <td><b>{x.company}</b></td><td>{x.contact}<span className="sub">{x.title}</span></td><td>{x.email}</td><td>{x.country}</td><td>{x.industry}</td>
                  <td className="ellipsis">{x.roles.join(', ')}</td><td><VerifPill value={x.verification} /></td>
                  <td>{x.errors.length ? <Status cls="critical" icon="✕">{x.errors[0]}</Status> : x.duplicate ? <Status cls="warning" icon="!">Already in database</Status> : <Status cls="good" icon="✓">New</Status>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}

      <section className="card mt">
        <div className="card-head"><div><h2>API job log</h2><p className="muted">Every pull, with what was saved and what was a duplicate</p></div></div>
        {jobs.length ? (
          <div className="table-wrap"><table className="data-table compact">
            <thead><tr><th>When</th><th>Provider</th><th>Query</th><th className="num">Fetched</th><th className="num">Saved</th><th className="num">Duplicates</th><th>Status</th></tr></thead>
            <tbody>{jobs.map((j) => (
              <tr key={j.id}>
                <td style={{ whiteSpace: 'nowrap' }}>{fmtWhen(j.at)}</td><td>{j.provider}</td><td className="ellipsis" title={j.query}>{j.query}</td>
                <td className="num">{fmt(j.fetched)}</td><td className="num">{fmt(j.saved)}</td><td className="num">{fmt(j.duplicates)}</td>
                <td title={j.error || ''}>{j.status === 'Completed' ? <Status cls="good" icon="✓">Completed</Status> : j.status === 'Failed' ? <Status cls="critical" icon="✕">Failed</Status> : <Status cls="warning" icon="!">Not saved yet</Status>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <p className="empty">No API jobs yet.</p>}
      </section>
    </>
  );
}
