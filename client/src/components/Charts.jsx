import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { fmt } from '../lib/format.js';

// ---------- tooltip ----------
const TipCtx = createContext(null);
export const useTip = () => useContext(TipCtx);

export function TipProvider({ children }) {
  const [tip, setTip] = useState(null);
  const ref = useRef();
  const api = useRef({
    show: (e, content) => setTip({ x: e.clientX, y: e.clientY, content }),
    hide: () => setTip(null),
  }).current;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !tip) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    let x = tip.x + 14, y = tip.y + 14;
    if (x + w > window.innerWidth - 8) x = tip.x - w - 14;
    if (y + h > window.innerHeight - 8) y = tip.y - h - 14;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  });
  return (
    <TipCtx.Provider value={api}>
      {children}
      {tip && <div className="viz-tip" role="tooltip" ref={ref} style={{ display: 'block' }}>{tip.content}</div>}
    </TipCtx.Provider>
  );
}

const TipRow = ({ label, value, swatch, total }) => (
  <div className={`tip-row${total ? ' total' : ''}`}><span>{swatch && <i style={{ background: swatch }} />}{label}</span><b>{value}</b></div>
);

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceScale(max, ticks = 4) {
  if (max <= 0) return { max: 1, step: 1 };
  const raw = max / ticks, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  return { max: Math.ceil(max / step) * step, step };
}

// ---------- stacked columns (change over time, by series) ----------
export function StackedColumns({ categories, fullCategories, series, height = 300 }) {
  const [ref, width] = useWidth();
  const tip = useTip();
  const [hover, setHover] = useState(null);
  const W = Math.max(320, width || 640), H = height;
  const m = { t: 12, r: 8, b: 28, l: 36 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const n = categories.length || 1;
  const totals = categories.map((_, i) => series.reduce((a, s) => a + s.values[i], 0));
  const { max, step } = niceScale(Math.max(...totals, 1));
  const band = iw / n, bw = Math.max(4, Math.min(36, band * 0.62));
  const y = (v) => m.t + ih - (v / max) * ih;
  const GAP = 2, R = 4;
  const ticks = [];
  for (let v = 0; v <= max + 1e-9; v += step) ticks.push(v);
  const labelEvery = Math.ceil(n / Math.max(1, Math.floor(iw / 44)));

  return (
    <div ref={ref}>
      <div className="legend">{series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label="Stacked column chart">
        {ticks.map((v) => (
          <g key={v}>
            <line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} className={v === 0 ? 'axis-base' : 'grid'} />
            <text x={m.l - 6} y={y(v) + 4} textAnchor="end" className="tick">{fmt(v)}</text>
          </g>
        ))}
        {categories.map((c, i) => {
          const cx = m.l + band * i + band / 2, x = cx - bw / 2;
          let acc = 0;
          const segs = series.map((s) => ({ s, v: s.values[i] })).filter((d) => d.v > 0);
          return (
            <g key={i}>
              {segs.map((d, j) => {
                const y0 = y(acc), y1 = y(acc + d.v);
                acc += d.v;
                const top = j === segs.length - 1;
                const h = Math.max(0, y0 - y1 - (top ? 0 : GAP));
                const yt = top ? y1 : y1 + GAP;
                if (h <= 0) return null;
                const cls = `seg${hover != null && hover !== i ? ' dim' : ''}`;
                if (!top) return <rect key={j} x={x} y={yt} width={bw} height={h} fill={d.s.color} className={cls} />;
                const r = Math.min(R, h, bw / 2);
                return <path key={j} className={cls} fill={d.s.color} d={`M${x},${yt + h}V${yt + r}Q${x},${yt} ${x + r},${yt}H${x + bw - r}Q${x + bw},${yt} ${x + bw},${yt + r}V${yt + h}Z`} />;
              })}
              {(i % labelEvery === 0 || i === n - 1) && <text x={cx} y={H - 8} textAnchor="middle" className="tick">{c}</text>}
              <rect
                x={m.l + band * i} y={m.t} width={band} height={ih} className="hit"
                onMouseMove={(e) => {
                  setHover(i);
                  tip.show(e, <>
                    <strong>{fullCategories?.[i] || c}</strong>
                    {[...series].reverse().map((s) => <TipRow key={s.name} label={s.name} value={fmt(s.values[i])} swatch={s.color} />)}
                    <TipRow label="Total" value={fmt(totals[i])} total />
                  </>);
                }}
                onMouseLeave={() => { setHover(null); tip.hide(); }}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ---------- horizontal bars (magnitude by category) ----------
export function HBar({ rows, color = 'var(--series-1)', onClick, valueText, metric = 'Buyers', note }) {
  const tip = useTip();
  if (!rows.length) return <p className="empty">No data for this filter.</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="hbar">
      {rows.map((r) => (
        <div
          key={r.label}
          className={`hbar-row${onClick ? ' clickable' : ''}`}
          role={onClick ? 'button' : undefined}
          tabIndex={onClick ? 0 : undefined}
          onClick={onClick ? () => { tip.hide(); onClick(r); } : undefined}
          onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(r); } } : undefined}
          onMouseMove={(e) => tip.show(e, <><strong>{r.label}</strong><TipRow label={metric} value={fmt(r.value)} />{note && <div className="tip-note">{note(r)}</div>}</>)}
          onMouseLeave={tip.hide}
        >
          <span className="hbar-label" title={r.label}>{r.label}</span>
          <span className="hbar-track"><span className="hbar-fill" style={{ width: `${Math.max(0.5, (r.value / max) * 100)}%`, background: color }} /></span>
          <span className="hbar-value">{valueText ? valueText(r) : fmt(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

// ---------- 100% split bar (status share), icon + label + count ----------
export function SplitBar({ segments }) {
  const tip = useTip();
  const total = segments.reduce((a, s) => a + s.value, 0) || 1;
  const share = (s) => Math.round((s.value / total) * 100);
  return (
    <>
      <div className="split">
        {segments.filter((s) => s.value > 0).map((s) => (
          <span
            key={s.label} className="split-seg" style={{ flex: `${s.value} 1 0`, background: s.color }}
            onMouseMove={(e) => tip.show(e, <><strong>{s.icon} {s.label}</strong><TipRow label="Buyers" value={fmt(s.value)} /><TipRow label="Share" value={`${share(s)}%`} /></>)}
            onMouseLeave={tip.hide}
          />
        ))}
      </div>
      <div className="split-legend">
        {segments.map((s) => (
          <div key={s.label}>
            <span className="status-ico" style={{ color: s.color }}>{s.icon}</span>
            <div><b>{fmt(s.value)}</b> <small>{share(s)}%</small><div className="muted">{s.label}</div></div>
          </div>
        ))}
      </div>
    </>
  );
}

// ---------- table view (accessible alternative for every chart) ----------
export function DataTable({ cols, rows }) {
  return (
    <div className="table-wrap">
      <table className="data-table compact">
        <thead><tr>{cols.map((c) => <th key={c.key} className={c.num ? 'num' : undefined}>{c.label}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c.key} className={c.num ? 'num' : undefined}>{c.num ? fmt(r[c.key]) : r[c.key]}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function ChartCard({ title, sub, table, children, id }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <section className={`card${showTable ? ' show-table' : ''}`} id={id}>
      <div className="card-head">
        <div><h2>{title}</h2>{sub && <p className="muted">{sub}</p>}</div>
        {table && <button type="button" className="btn ghost sm" onClick={() => setShowTable((v) => !v)}>{showTable ? 'Chart' : 'Table'}</button>}
      </div>
      <div className="chart-view">{children}</div>
      {table && <div className="table-view">{table}</div>}
    </section>
  );
}
