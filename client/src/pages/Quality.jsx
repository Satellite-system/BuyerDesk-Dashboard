import { useEffect, useState } from 'react';
import { useApp } from '../lib/AppContext.jsx';
import { api } from '../lib/api.js';
import { fmt } from '../lib/format.js';
import { BuyerEditor } from '../components/BuyerForm.jsx';
import { PageHeader, SourcePill, Status, Loading, ErrorNote } from '../components/ui.jsx';

const TYPES = [
  { type: 'duplicate', label: 'Duplicates', icon: '✕', cls: 'critical', desc: 'Same email, or same company + contact' },
  { type: 'invalid-email', label: 'Invalid / missing email', icon: '✕', cls: 'critical', desc: 'Will bounce. Fix or remove' },
  { type: 'unverified', label: 'Unverified contacts', icon: '!', cls: 'warning', desc: 'Check before outreach' },
  { type: 'missing-contact', label: 'Thin records', icon: '!', cls: 'warning', desc: 'No phone and no LinkedIn' },
  { type: 'stale', label: 'Stale leads', icon: '!', cls: 'warning', desc: 'New for 60+ days, never contacted' },
];
const LABEL = { duplicate: 'Duplicate', 'invalid-email': 'Bad email', unverified: 'Unverified', 'missing-contact': 'Thin record', stale: 'Stale' };

export default function Quality() {
  const { version, changed, toast, openModal } = useApp();
  const [type, setType] = useState('duplicate');
  const [d, setD] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    api.get('/quality', { type }).then((x) => live && (setD(x), setError(''))).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [type, version]);

  const act = async (fn, msg) => { try { await fn(); changed(); if (msg) toast(msg); } catch (e) { toast(e.message); } };
  const t = TYPES.find((x) => x.type === type);

  return (
    <>
      <PageHeader title="Data quality" sub="Verify contacts and remove bad data before it reaches an export">
        {type === 'duplicate' && d?.total > 0 && (
          <button className="btn danger" type="button" onClick={() => window.confirm(`Remove ${d.total} duplicate records? The oldest copy of each buyer is kept.`)
            && act(() => api.post('/quality/remove-duplicates'), `${d.total} duplicates removed`)}>Remove all {d.total} duplicates</button>
        )}
      </PageHeader>
      <ErrorNote error={error} />
      {!d ? <Loading /> : (
        <>
          <p className="muted" style={{ marginTop: -6 }}>{d.healthyPct}% of records are free of blocking issues. Fix duplicates and bad emails before exporting for outreach.</p>
          <div className="kpis" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
            {TYPES.map((x) => (
              <button key={x.type} type="button" className="kpi" onClick={() => setType(x.type)} aria-pressed={type === x.type}
                style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'inherit', ...(type === x.type ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 1px var(--accent)' } : {}) }}>
                <div className="k-label"><Status cls={x.cls} icon={x.icon} /> {x.label}</div>
                <div className="k-value">{fmt(d.counts[x.type])}</div>
                <div className="k-sub">{x.desc}</div>
              </button>
            ))}
          </div>
          <section className="card" style={{ padding: 0 }}>
            <div className="table-wrap" style={{ border: 0, maxHeight: 'calc(100vh - 330px)' }}>
              <table className="data-table">
                <thead><tr><th>Issue</th><th>Company</th><th>Contact</th><th>Email</th><th>Detail</th><th>Source</th><th style={{ textAlign: 'right' }}>Fix</th></tr></thead>
                <tbody>
                  {d.items.map(({ buyer: b, detail }) => (
                    <tr key={b.id}>
                      <td><Status cls={t.cls} icon={t.icon}>{LABEL[type]}</Status></td>
                      <td><b>{b.company}</b><span className="sub">{b.country}</span></td>
                      <td>{b.contact}</td>
                      <td className="ellipsis">{b.email || '—'}</td>
                      <td className="muted">{detail}</td>
                      <td><SourcePill source={b.source} /></td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {type === 'unverified' && <>
                          <button className="btn sm" type="button" onClick={() => act(() => api.patch(`/buyers/${b.id}`, { verification: 'Verified' }))}>✓ Verified</button>{' '}
                          <button className="btn sm" type="button" onClick={() => act(() => api.patch(`/buyers/${b.id}`, { verification: 'Invalid' }))}>✕ Bounced</button>{' '}
                        </>}
                        {type === 'duplicate' && <><button className="btn sm danger" type="button" onClick={() => act(() => api.del(`/buyers/${b.id}`), 'Duplicate removed')}>Remove</button>{' '}</>}
                        {type === 'stale' && <><button className="btn sm" type="button" onClick={() => act(() => api.post(`/buyers/${b.id}/contact`))}>Log contact</button>{' '}</>}
                        <button className="btn sm" type="button" onClick={() => openModal(b.company, <BuyerEditor id={b.id} />)}>Edit</button>
                      </td>
                    </tr>
                  ))}
                  {!d.items.length && <tr><td colSpan={7} className="empty">✓ Nothing to fix here.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
          {d.total > d.items.length && <p className="hint">Showing the first {d.items.length} of {fmt(d.total)}. Fix these and the next ones will appear.</p>}
        </>
      )}
    </>
  );
}
