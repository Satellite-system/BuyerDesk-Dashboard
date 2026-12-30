import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../lib/AppContext.jsx';
import { api } from '../lib/api.js';
import { fmt, pct, fmtWhen, SOURCE_COLOR, SOURCE_NAME, VERIF } from '../lib/format.js';
import { StackedColumns, HBar, SplitBar, DataTable, ChartCard } from '../components/Charts.jsx';
import { BuyerEditor } from '../components/BuyerForm.jsx';
import { PageHeader, Options, SourcePill, VerifPill, Loading, ErrorNote } from '../components/ui.jsx';

const RANGES = [['30', '30 days'], ['90', '90 days'], ['365', '12 months'], ['all', 'All time']];
const RANGE_LABEL = { 30: 'last 30 days', 90: 'last 90 days', 365: 'last 12 months', all: 'all time' };
const ICON = { import: '⤒', export: '⤓', api: '⇣', manual: '✎', edit: '•' };

export default function Dashboard() {
  const { meta, version, openModal } = useApp();
  const nav = useNavigate();
  const [f, setF] = useState({ range: '365', country: '', source: '' });
  const [d, setD] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    api.get('/stats/dashboard', f).then((x) => live && (setD(x), setError(''))).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [f, version]);

  const header = (
    <PageHeader title="Overview" sub="Buyers collected from API pulls, manual research and file imports across countries">
      <button className="btn" type="button" onClick={() => nav('/import')}>⤒ Import file</button>
      <button className="btn" type="button" onClick={() => nav('/api-export')}>⇣ Run API export</button>
      <button className="btn primary" type="button" onClick={() => nav('/export')}>⤓ Export buyers</button>
    </PageHeader>
  );
  if (error) return <>{header}<ErrorNote error={error} /></>;
  if (!d || !meta) return <>{header}<Loading /></>;

  const k = d.kpis;
  const rangeLabel = RANGE_LABEL[f.range];
  const delta = k.prevAdded ? Math.round(((k.added - k.prevAdded) / k.prevAdded) * 100) : null;
  const series = d.trend.series.map((s) => ({ name: SOURCE_NAME[s.key], color: SOURCE_COLOR[s.key], values: s.values }));
  const verif = d.verification.map((v) => ({ ...v, color: VERIF[v.label].color, icon: VERIF[v.label].icon }));

  return (
    <>
      {header}
      <div className="filters" role="group" aria-label="Dashboard filters">
        <div className="seg-ctl">
          {RANGES.map(([v, l]) => <button key={v} type="button" className={f.range === v ? 'on' : ''} onClick={() => setF({ ...f, range: v })}>{l}</button>)}
        </div>
        <select aria-label="Country" value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })}><Options list={meta.countries} placeholder="All countries" /></select>
        <select aria-label="Source" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}><Options list={meta.sources.map((s) => ({ value: s, label: SOURCE_NAME[s] }))} placeholder="All sources" /></select>
        {(f.country || f.source) && <button className="btn ghost sm" type="button" onClick={() => setF({ ...f, country: '', source: '' })}>Clear filters</button>}
      </div>

      <div className="kpis">
        <Link className="kpi" to="/buyers"><div className="k-label">Buyers in database</div><div className="k-value">{fmt(k.total)}</div><div className="k-sub">across {k.countries} countries</div></Link>
        <div className="kpi"><div className="k-label">Added · {rangeLabel}</div><div className="k-value">{fmt(k.added)}</div>
          <div className="k-sub">{delta == null ? '\u00a0' : <><span className={delta >= 0 ? 'up' : 'down'}>{delta >= 0 ? '▲' : '▼'} {Math.abs(delta)}%</span> vs previous period</>}</div></div>
        <div className="kpi"><div className="k-label">Verified contacts</div><div className="k-value">{pct(k.verified, k.added)}%</div><div className="k-sub">{fmt(k.verified)} of {fmt(k.added)} added</div></div>
        <div className="kpi"><div className="k-label">Clients won</div><div className="k-value">{fmt(k.clients)}</div><div className="k-sub">{pct(k.clients, k.contacted)}% of {fmt(k.contacted)} contacted</div></div>
        <div className="kpi"><div className="k-label">Records exported</div><div className="k-value">{fmt(k.exportedRows)}</div><div className="k-sub">{k.exportFiles} export file{k.exportFiles === 1 ? '' : 's'}</div></div>
        <Link className="kpi" to="/quality"><div className="k-label">Needs fixing</div><div className="k-value">{fmt(k.blockingIssues)}</div>
          <div className="k-sub">{k.blockingIssues ? <><span className="down">✕</span> invalid emails + duplicates</> : <><span className="up">✓</span> no blocking issues</>}</div></Link>
      </div>

      <div className="grid g-2-1">
        <ChartCard title="Buyers added over time, by source" sub={`API export vs manual research vs file import · ${rangeLabel}`}
          table={<DataTable cols={[{ key: 'p', label: d.weekly ? 'Week' : 'Month' }, ...series.map((s, i) => ({ key: `s${i}`, label: s.name, num: true })), { key: 't', label: 'Total', num: true }]}
            rows={d.trend.buckets.map((b, i) => ({ p: b.full, ...Object.fromEntries(series.map((s, j) => [`s${j}`, s.values[i]])), t: series.reduce((a, s) => a + s.values[i], 0) }))} />}>
          <StackedColumns categories={d.trend.buckets.map((b) => b.label)} fullCategories={d.trend.buckets.map((b) => b.full)} series={series} />
        </ChartCard>
        <div className="grid" style={{ alignContent: 'start' }}>
          <ChartCard title="Contact verification" sub="Verify before outreach: unverified emails hurt deliverability"
            table={<DataTable cols={[{ key: 'label', label: 'Status' }, { key: 'value', label: 'Buyers', num: true }]} rows={verif} />}>
            <SplitBar segments={verif} />
          </ChartCard>
          <ChartCard title="Which source performs best" sub="Quality and conversion of buyers added in the period">
            <div className="table-wrap">
              <table className="data-table compact">
                <thead><tr><th>Source</th><th className="num">Added</th><th className="num">Verified</th><th className="num">Replied</th><th className="num">Clients</th></tr></thead>
                <tbody>{d.sources.map((s) => (
                  <tr key={s.source}><td><SourcePill source={s.source} /></td><td className="num">{fmt(s.added)}</td><td className="num">{pct(s.verified, s.added)}%</td><td className="num">{pct(s.replied, s.added)}%</td><td className="num">{fmt(s.clients)}</td></tr>
                ))}</tbody>
              </table>
            </div>
            <p className="hint">Replied = Responded, Meeting or Client stage. API pulls give volume; manual research usually gives better-verified contacts.</p>
          </ChartCard>
        </div>
      </div>

      <div className="grid g-3 mt">
        <ChartCard title="Buyers by country" sub="Click a country to filter the dashboard"
          table={<DataTable cols={[{ key: 'label', label: 'Country' }, { key: 'value', label: 'Buyers', num: true }, { key: 'v', label: 'Verified' }]} rows={d.countries.map((c) => ({ ...c, v: `${pct(c.verified, c.value)}%` }))} />}>
          <HBar rows={d.countries.slice(0, 10)} note={(r) => `${pct(r.verified, r.value)}% verified`} onClick={(r) => setF({ ...f, country: f.country === r.label ? '' : r.label })} />
        </ChartCard>
        <ChartCard title="Outreach pipeline" sub="Where buyers added in the period stand now"
          table={<DataTable cols={[{ key: 'label', label: 'Stage' }, { key: 'value', label: 'Buyers', num: true }]} rows={d.pipeline} />}>
          <HBar rows={d.pipeline} valueText={(r) => `${fmt(r.value)} · ${pct(r.value, k.added)}%`} />
        </ChartCard>
        <ChartCard title="In-demand roles" sub="Requirements buyers are hiring for"
          table={<DataTable cols={[{ key: 'label', label: 'Role' }, { key: 'value', label: 'Buyers hiring', num: true }]} rows={d.roles} />}>
          <HBar rows={d.roles.slice(0, 8)} metric="Buyers hiring" />
        </ChartCard>
      </div>

      <div className="grid g-2 mt">
        <section className="card">
          <div className="card-head"><div><h2>Recent activity</h2><p className="muted">Imports, API pulls, exports and edits</p></div></div>
          <ul className="feed">
            {d.activity.length ? d.activity.map((a) => (
              <li key={a.id}><span className="ic">{ICON[a.type] || '•'}</span><div>{a.text}<time>{fmtWhen(a.at)}</time></div></li>
            )) : <li className="muted">No activity yet.</li>}
          </ul>
        </section>
        <section className="card">
          <div className="card-head"><div><h2>Latest buyers</h2><p className="muted">Most recently added records</p></div><button className="btn ghost sm" type="button" onClick={() => nav('/buyers')}>Open database</button></div>
          {d.latest.length ? (
            <div className="table-wrap"><table className="data-table compact"><tbody>
              {d.latest.map((b) => (
                <tr key={b.id} className="clickable" onClick={() => openModal(b.company, <BuyerEditor id={b.id} />)}>
                  <td><b>{b.company}</b><span className="sub">{b.contact} · {b.country}</span></td><td><SourcePill source={b.source} /></td><td><VerifPill value={b.verification} /></td>
                </tr>
              ))}
            </tbody></table></div>
          ) : <p className="empty">No buyers yet.</p>}
        </section>
      </div>
    </>
  );
}
