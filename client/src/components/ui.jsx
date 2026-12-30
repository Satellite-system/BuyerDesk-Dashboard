import { SOURCE_COLOR, VERIF } from '../lib/format.js';

export const SourcePill = ({ source }) => (
  <span className="pill"><span className="dot" style={{ background: SOURCE_COLOR[source] || 'var(--axis)' }} />{source}</span>
);

export function VerifPill({ value }) {
  const x = VERIF[value] || VERIF.Unverified;
  return <span className={`st ${x.cls}`}><b>{x.icon}</b>{value}</span>;
}

export const StagePill = ({ value }) => <span className={`stage ${value}`}>{value}</span>;

/** Status mark: icon + label, never color alone. */
export const Status = ({ cls, icon, children }) => <span className={`st ${cls}`}><b>{icon}</b>{children}</span>;

export function Options({ list = [], placeholder }) {
  return (
    <>
      {placeholder != null && <option value="">{placeholder}</option>}
      {list.map((o) => {
        const v = typeof o === 'object' ? o.value : o;
        const l = typeof o === 'object' ? o.label : o;
        return <option key={v} value={v}>{l}</option>;
      })}
    </>
  );
}

export function PageHeader({ title, sub, children }) {
  return (
    <header className="topbar">
      <div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>
      <div className="actions">{children}</div>
    </header>
  );
}

export const Loading = () => <p className="empty">Loading…</p>;
export const ErrorNote = ({ error }) => (error ? <p className="errors">✕ {error}</p> : null);
