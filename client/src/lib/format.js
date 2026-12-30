export const DAY = 864e5;
export const fmt = (n) => Number(n || 0).toLocaleString('en-US');
export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export function fmtWhen(iso) {
  const d = (Date.now() - new Date(iso)) / DAY;
  if (d < 1 / 24) return 'just now';
  if (d < 1) return `${Math.round(d * 24)}h ago`;
  if (d < 30) return `${Math.round(d)}d ago`;
  return fmtDate(iso);
}
export const today = () => new Date().toISOString().slice(0, 10);
export const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || '').trim());

export function describeFilter(f) {
  const parts = [];
  if (f.q) parts.push(`"${f.q}"`);
  ['country', 'industry', 'source', 'pipeline', 'verification'].forEach((k) => f[k] && parts.push(f[k]));
  return parts.length ? parts.join(' · ') : 'no filters (all buyers)';
}

// Categorical identity: one fixed color per source (never cycled). Status colors are reserved and always paired with icon + label.
export const SOURCE_COLOR = { API: 'var(--series-1)', Manual: 'var(--series-2)', Import: 'var(--series-3)' };
export const SOURCE_NAME = { API: 'API export', Manual: 'Manual export', Import: 'File import' };
export const VERIF = {
  Verified: { cls: 'good', icon: '✓', color: 'var(--good)' },
  Unverified: { cls: 'warning', icon: '!', color: 'var(--warning)' },
  Invalid: { cls: 'critical', icon: '✕', color: 'var(--critical)' },
};
