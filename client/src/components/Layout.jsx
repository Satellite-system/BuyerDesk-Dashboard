import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useApp } from '../lib/AppContext.jsx';
import { api } from '../lib/api.js';

const THEMES = ['auto', 'light', 'dark'];

function ResetDialog() {
  const { closeModal, changed, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const reset = async (mode) => {
    setBusy(true);
    try { await api.post('/admin/reset', { mode }); changed(); closeModal(); toast(mode === 'sample' ? 'Sample data reloaded' : 'Database cleared'); } catch (e) { toast(e.message); } finally { setBusy(false); }
  };
  return (
    <>
      <p>This replaces everything in the MongoDB database: buyers, import/export history, the API job log and activity.</p>
      <div className="form-actions">
        <button className="btn" type="button" onClick={closeModal}>Cancel</button>
        <button className="btn" type="button" disabled={busy} onClick={() => reset('sample')}>Reload sample data</button>
        <button className="btn primary" type="button" disabled={busy} onClick={() => reset('empty')}>Start with an empty database</button>
      </div>
    </>
  );
}

export default function Layout() {
  const { status, toastMsg, modal, closeModal, openModal, error } = useApp();
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'auto');

  useEffect(() => {
    if (theme === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = theme;
    try { theme === 'auto' ? localStorage.removeItem('buyerdesk.theme') : localStorage.setItem('buyerdesk.theme', theme); } catch { /* ignore */ }
  }, [theme]);

  useEffect(() => {
    if (!modal) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') closeModal(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [modal, closeModal]);

  const link = (to, icon, label, extra) => (
    <NavLink to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : undefined)}>
      <span className="ni">{icon}</span>{label}{extra}
    </NavLink>
  );

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="logo" aria-hidden="true">BD</span>
          <div><strong>BuyerDesk</strong><small>International buyer data</small></div>
        </div>
        <nav id="nav" aria-label="Main">
          {link('/', '◧', 'Overview')}
          <div className="nav-group">Database</div>
          {link('/buyers', '☰', 'Buyer database')}
          {link('/quality', '✓', 'Data quality', status.blockingIssues ? <span className="badge">{status.blockingIssues}</span> : null)}
          <div className="nav-group">Bring buyers in</div>
          {link('/api-export', '⇣', 'API export')}
          {link('/manual', '✎', 'Manual export')}
          {link('/import', '⤒', 'Import file')}
          <div className="nav-group">Send data out</div>
          {link('/export', '⤓', 'Export')}
        </nav>
        <div className="side-foot">
          <button className="btn ghost sm" type="button" onClick={() => setTheme(THEMES[(THEMES.indexOf(theme) + 1) % 3])}>Theme: {theme[0].toUpperCase() + theme.slice(1)}</button>
          <button className="btn ghost sm" type="button" onClick={() => openModal('Reset data', <ResetDialog />)}>Reset data…</button>
        </div>
      </aside>

      <main className="main">
        {error && <div className="banner" style={{ borderColor: 'var(--critical)' }}>✕ Cannot reach the API: {error}. Is the server running (<code>npm run dev</code>)?</div>}
        <Outlet />
        {status.sample && (
          <div className="banner" style={{ marginTop: 16 }}>
            Showing <b>generated sample data</b> (fictional companies, <code>.example</code> emails). Use <b>Reset data…</b> to start with an empty database before loading real data.
          </div>
        )}
      </main>

      {modal && (
        <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && closeModal()}>
          <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
            <header><h2 id="modalTitle">{modal.title}</h2><button className="icon-btn" type="button" aria-label="Close" onClick={closeModal}>✕</button></header>
            {modal.content}
          </div>
        </div>
      )}
      <div id="toast" role="status" aria-live="polite" className={toastMsg ? 'show' : ''}>{toastMsg}</div>
    </div>
  );
}
