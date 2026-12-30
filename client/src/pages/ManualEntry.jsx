import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/AppContext.jsx';
import { api } from '../lib/api.js';
import { fmt, fmtDate, fmtWhen } from '../lib/format.js';
import { BuyerForm, BuyerEditor, EMPTY_BUYER } from '../components/BuyerForm.jsx';
import { PageHeader, VerifPill, ErrorNote } from '../components/ui.jsx';

export default function ManualEntry() {
  const { changed, toast, openModal, version } = useApp();
  const nav = useNavigate();
  const [form, setForm] = useState(EMPTY_BUYER);
  const [dup, setDup] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState({ items: [], total: 0 });

  useEffect(() => { api.get('/buyers', { source: 'Manual', limit: 8 }).then(setRecent).catch(() => {}); }, [version]);

  const checkDup = async (k) => {
    if (!['email', 'company', 'contact'].includes(k)) return;
    try { setDup((await api.post('/buyers/check-duplicate', form)).duplicate); } catch { /* ignore */ }
  };

  const save = async (again) => {
    setBusy(true); setError('');
    try {
      let saved;
      try {
        saved = await api.post('/buyers', { ...form, source: 'Manual' });
      } catch (e) {
        if (e.status !== 409) throw e;
        const d = e.data?.duplicate;
        if (!window.confirm(`${d.company} (${d.contact || d.email}) is already in the database. Save anyway as a separate record?`)) return;
        saved = await api.post('/buyers?force=1', { ...form, source: 'Manual' });
      }
      changed();
      toast(`${saved.company} saved`);
      setDup(null);
      if (again) setForm(EMPTY_BUYER); else nav('/buyers');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="Manual export" sub="Add buyers you found by hand on LinkedIn, job boards and company websites">
        <button className="btn" type="button" onClick={() => nav('/buyers')}>Open database</button>
      </PageHeader>
      <div className="grid g-1-1">
        <section className="card">
          <div className="card-head"><div><h2>Add a buyer you researched</h2><p className="muted">Saved with source “Manual”. Fields marked * are required, plus an email or a contact name.</p></div></div>
          <form onSubmit={(e) => { e.preventDefault(); save(false); }} autoComplete="off">
            <BuyerForm value={form} onChange={setForm} onBlurKey={checkDup} />
          </form>
          <ErrorNote error={error} />
          {dup && (
            <p className="hint"><span className="st warning"><b>!</b></span> Possible duplicate of{' '}
              <button className="link-btn" type="button" onClick={() => openModal(dup.company, <BuyerEditor id={dup.id} />)}>{dup.company} · {dup.contact || dup.email}</button> (added {fmtDate(dup.addedAt)})
            </p>
          )}
          <div className="form-actions">
            <button className="btn" type="button" onClick={() => { setForm(EMPTY_BUYER); setDup(null); setError(''); }}>Clear</button>
            <button className="btn" type="button" disabled={busy} onClick={() => save(true)}>Save & add another</button>
            <button className="btn primary" type="button" disabled={busy} onClick={() => save(false)}>Save buyer</button>
          </div>
        </section>
        <div className="grid" style={{ alignContent: 'start' }}>
          <section className="card">
            <div className="card-head"><div><h2>Manual research checklist</h2><p className="muted">How to find one good buyer by hand</p></div></div>
            <ol className="tips">
              <li><b>Pick a target country and industry</b> that hires the roles your bench covers.</li>
              <li><b>Find companies with open requirements</b> on job boards and company careers pages.</li>
              <li><b>Identify the decision maker</b> (HR, Talent Acquisition, Vendor Manager, hiring manager) on LinkedIn.</li>
              <li><b>Get the business email and phone</b> from the company website or contact page.</li>
              <li><b>Verify before saving.</b> Check that the email domain matches the company website and the person still works there.</li>
              <li><b>Record what they hire for</b> and the engagement type (C2C, W2, full-time).</li>
            </ol>
          </section>
          <section className="card">
            <div className="card-head"><div><h2>Recently added by hand</h2></div><span className="muted">{fmt(recent.total)} total</span></div>
            {recent.items.length ? (
              <div className="table-wrap"><table className="data-table compact"><tbody>
                {recent.items.map((b) => (
                  <tr key={b.id} className="clickable" onClick={() => openModal(b.company, <BuyerEditor id={b.id} />)}>
                    <td><b>{b.company}</b><span className="sub">{b.contact} · {b.country}</span></td><td><VerifPill value={b.verification} /></td>
                    <td className="muted" style={{ whiteSpace: 'nowrap' }}>{fmtWhen(b.addedAt)}</td>
                  </tr>
                ))}
              </tbody></table></div>
            ) : <p className="empty">Nothing yet.</p>}
          </section>
        </div>
      </div>
    </>
  );
}
