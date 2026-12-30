import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp, EMPTY_FILTER } from '../lib/AppContext.jsx';
import { api } from '../lib/api.js';
import { fmt, fmtDate } from '../lib/format.js';
import { BuyerEditor } from '../components/BuyerForm.jsx';
import { PageHeader, Options, SourcePill, VerifPill, StagePill, ErrorNote } from '../components/ui.jsx';

const PAGE_SIZE = 25;

export default function Buyers() {
  const { meta, version, changed, toast, openModal, buyerFilter: f, setBuyerFilter: setF, selection, setSelection } = useApp();
  const nav = useNavigate();
  const [sort, setSort] = useState({ key: 'addedAt', dir: -1 });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState(f.q);
  const [allMatching, setAllMatching] = useState(false);

  // debounce the search box
  useEffect(() => { const t = setTimeout(() => { if (q !== f.q) { setF({ ...f, q }); setPage(1); } }, 250); return () => clearTimeout(t); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let live = true;
    api.get('/buyers', { ...f, sort: sort.key, dir: sort.dir, page, limit: PAGE_SIZE })
      .then((x) => live && (setData(x), setError(''))).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [f, sort, page, version]);

  const setFilter = (k, v) => { setF({ ...f, [k]: v }); setPage(1); setAllMatching(false); };
  const items = data?.items || [];
  const allOnPage = items.length > 0 && items.every((b) => selection.has(b.id));
  const toggle = (id) => { const s = new Set(selection); s.has(id) ? s.delete(id) : s.add(id); setSelection(s); setAllMatching(false); };
  const togglePage = () => { const s = new Set(selection); items.forEach((b) => (allOnPage ? s.delete(b.id) : s.add(b.id))); setSelection(s); setAllMatching(false); };
  const clearSel = () => { setSelection(new Set()); setAllMatching(false); };
  const selCount = allMatching ? data?.total || 0 : selection.size;
  const target = () => (allMatching ? { filter: f } : { ids: [...selection] });

  const bulk = async (body, msg) => {
    try {
      const r = await api.post('/buyers/bulk', { ...target(), ...body });
      if (body.action === 'delete') clearSel();
      changed();
      toast(msg(r));
    } catch (e) { toast(e.message); }
  };

  const th = (key, label) => (
    <th className="sortable" aria-sort={sort.key === key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}
      onClick={() => setSort(sort.key === key ? { key, dir: -sort.dir } : { key, dir: 1 })}>
      {label}{sort.key === key ? (sort.dir > 0 ? ' ▲' : ' ▼') : ''}
    </th>
  );
  const sel = (key, ph, list) => <select aria-label={ph} value={f[key]} onChange={(e) => setFilter(key, e.target.value)}><Options list={list} placeholder={ph} /></select>;

  return (
    <>
      <PageHeader title="Buyer database" sub="Every buyer company and decision maker in one place. Click a row to edit.">
        <button className="btn" type="button" onClick={() => nav('/import')}>⤒ Import</button>
        <button className="btn" type="button" onClick={() => nav('/export', { state: { scope: 'filtered' } })}>⤓ Export filtered</button>
        <button className="btn primary" type="button" onClick={() => nav('/manual')}>+ Add buyer</button>
      </PageHeader>
      {meta && (
        <div className="filters">
          <input className="grow" type="search" placeholder="Search company, contact, email, city, role…" aria-label="Search buyers" value={q} onChange={(e) => setQ(e.target.value)} />
          {sel('country', 'All countries', meta.countries)}
          {sel('industry', 'All industries', meta.industries)}
          {sel('source', 'All sources', meta.sources)}
          {sel('pipeline', 'All stages', meta.pipeline)}
          {sel('verification', 'Any verification', meta.verification)}
          <button className="btn ghost sm" type="button" onClick={() => { setF(EMPTY_FILTER); setQ(''); setPage(1); }}>Clear</button>
        </div>
      )}
      <ErrorNote error={error} />

      {selCount > 0 && meta && (
        <div className="bulkbar">
          <b>{fmt(selCount)} selected</b>
          {!allMatching && data && data.total > selection.size && <button className="link-btn" type="button" onClick={() => setAllMatching(true)}>Select all {fmt(data.total)} matching</button>}
          <span style={{ flex: 1 }} />
          <button className="btn sm" type="button" onClick={() => bulk({ action: 'verify' }, (r) => `${r.updated} marked verified${r.skipped ? `, ${r.skipped} skipped (no valid email)` : ''}`)}>✓ Mark verified</button>
          <select aria-label="Move to stage" value="" onChange={(e) => e.target.value && bulk({ action: 'stage', stage: e.target.value }, () => `Moved to ${e.target.value}`)}>
            <Options list={meta.pipeline} placeholder="Move to stage…" />
          </select>
          <button className="btn sm" type="button" onClick={() => nav('/export', { state: { scope: allMatching ? 'filtered' : 'selected' } })}>⤓ Export selected</button>
          <button className="btn sm danger" type="button" onClick={() => window.confirm(`Delete ${selCount} buyers? This cannot be undone.`) && bulk({ action: 'delete' }, (r) => `${r.deleted} buyers deleted`)}>Delete</button>
          <button className="btn sm ghost" type="button" onClick={clearSel}>Clear</button>
        </div>
      )}

      <section className="card" style={{ padding: 0 }}>
        <div className="table-wrap" style={{ border: 0, maxHeight: 'calc(100vh - 290px)' }}>
          <table className="data-table nowrap">
            <thead><tr>
              <th className="chk"><input type="checkbox" checked={allOnPage} onChange={togglePage} aria-label="Select page" /></th>
              {th('company', 'Company')}{th('contact', 'Contact')}<th>Email</th>{th('country', 'Country')}{th('industry', 'Industry')}<th>Hiring for</th>
              {th('source', 'Source')}{th('pipeline', 'Stage')}{th('verification', 'Verification')}{th('addedAt', 'Added')}
            </tr></thead>
            <tbody>
              {items.map((b) => (
                <tr key={b.id} className="clickable" onClick={() => openModal(b.company, <BuyerEditor id={b.id} />)}>
                  <td className="chk" onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={allMatching || selection.has(b.id)} onChange={() => toggle(b.id)} aria-label={`Select ${b.company}`} /></td>
                  <td><b>{b.company}</b><span className="sub">{b.size ? `${b.size} employees` : ''}</span></td>
                  <td>{b.contact}<span className="sub">{b.title}</span></td>
                  <td className="ellipsis" title={b.email}>{b.email || <span className="muted">—</span>}</td>
                  <td>{b.country}<span className="sub">{b.city}</span></td>
                  <td>{b.industry}</td>
                  <td className="ellipsis" title={(b.roles || []).join(', ')}>{(b.roles || []).join(', ')}</td>
                  <td><SourcePill source={b.source} /></td><td><StagePill value={b.pipeline} /></td><td><VerifPill value={b.verification} /></td>
                  <td>{fmtDate(b.addedAt)}</td>
                </tr>
              ))}
              {data && !items.length && <tr><td colSpan={11} className="empty">No buyers match these filters.</td></tr>}
              {!data && !error && <tr><td colSpan={11} className="empty">Loading…</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {data && (
        <div className="pager">
          <span>{fmt(data.total)} buyer{data.total === 1 ? '' : 's'} · page {data.page} of {data.pages}</span>
          <span className="btns">
            <button className="btn sm" type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Prev</button>
            <button className="btn sm" type="button" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next ›</button>
          </span>
        </div>
      )}
    </>
  );
}
