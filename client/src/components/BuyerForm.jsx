import { useEffect, useState } from 'react';
import { useApp } from '../lib/AppContext.jsx';
import { api } from '../lib/api.js';
import { fmtDate } from '../lib/format.js';
import { Options, SourcePill, ErrorNote } from './ui.jsx';

export const EMPTY_BUYER = {
  company: '', website: '', contact: '', title: '', email: '', phone: '', linkedin: '', country: '', city: '',
  industry: '', size: '', engagement: '', roles: '', pipeline: 'New', verification: 'Unverified', researchSources: [], notes: '',
};
export const toForm = (b) => ({ ...EMPTY_BUYER, ...b, roles: (b.roles || []).join(', '), researchSources: b.researchSources || [] });

/** Controlled buyer form used for manual entry and editing. */
export function BuyerForm({ value, onChange, onBlurKey, status = true, research = true }) {
  const { meta } = useApp();
  if (!meta) return null;
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  const input = (k, label, props = {}) => (
    <label>{label}<input name={k} value={value[k] ?? ''} onChange={set(k)} onBlur={onBlurKey ? () => onBlurKey(k) : undefined} {...props} /></label>
  );
  const toggleRs = (s) => onChange({ ...value, researchSources: value.researchSources.includes(s) ? value.researchSources.filter((x) => x !== s) : [...value.researchSources, s] });
  return (
    <div className="form-grid">
      {input('company', 'Company *', { required: true, autoComplete: 'off' })}
      {input('website', 'Company website', { type: 'url', placeholder: 'https://' })}
      {input('contact', 'Contact name', { placeholder: 'Decision maker' })}
      {input('title', 'Job title', { list: 'titleList', placeholder: 'e.g. Talent Acquisition Lead' })}
      {input('email', 'Business email', { type: 'email', placeholder: 'name@company.com' })}
      {input('phone', 'Phone', { type: 'tel', placeholder: '+1 …' })}
      {input('linkedin', 'LinkedIn URL', { type: 'url', placeholder: 'https://www.linkedin.com/in/…' })}
      {input('country', 'Country *', { list: 'countryList', required: true })}
      {input('city', 'City')}
      <label>Industry<select value={value.industry} onChange={set('industry')}><Options list={meta.industries} placeholder="—" /></select></label>
      <label>Company size<select value={value.size} onChange={set('size')}><Options list={meta.sizes} placeholder="—" /></select></label>
      <label>Engagement type<select value={value.engagement} onChange={set('engagement')}><Options list={meta.engagement} placeholder="—" /></select></label>
      <label className="full">Hiring roles / requirements<input value={value.roles} onChange={set('roles')} placeholder="Java Developer, Data Engineer" /></label>
      {status && <>
        <label>Pipeline stage<select value={value.pipeline} onChange={set('pipeline')}><Options list={meta.pipeline} /></select></label>
        <label>Verification<select value={value.verification} onChange={set('verification')}><Options list={meta.verification} /></select></label>
      </>}
      {research && (
        <div className="field full">Where did you find this buyer?
          <div className="checks">
            {meta.researchSources.map((s) => (
              <label key={s}><input type="checkbox" checked={value.researchSources.includes(s)} onChange={() => toggleRs(s)} /> {s}</label>
            ))}
          </div>
        </div>
      )}
      <label className="full">Notes<textarea rows={2} value={value.notes} onChange={set('notes')} /></label>
      <datalist id="titleList">{meta.titles.map((t) => <option key={t} value={t} />)}</datalist>
      <datalist id="countryList">{meta.countries.map((c) => <option key={c} value={c} />)}</datalist>
    </div>
  );
}

/** Edit dialog for one buyer (opened from any table). */
export function BuyerEditor({ id }) {
  const { closeModal, changed, toast } = useApp();
  const [buyer, setBuyer] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get(`/buyers/${id}`).then((b) => { setBuyer(b); setForm(toForm(b)); }).catch((e) => setError(e.message));
  }, [id]);

  const run = async (fn, msg) => {
    setBusy(true); setError('');
    try { await fn(); changed(); closeModal(); toast(msg); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  if (!form) return error ? <ErrorNote error={error} /> : <p className="empty">Loading…</p>;
  return (
    <>
      <p className="muted" style={{ marginTop: -6 }}><SourcePill source={buyer.source} /> &nbsp;Added {fmtDate(buyer.addedAt)} · Last contacted {fmtDate(buyer.lastContacted)}</p>
      <BuyerForm value={form} onChange={setForm} />
      <ErrorNote error={error} />
      <div className="form-actions">
        <button className="btn danger" type="button" style={{ marginRight: 'auto' }} disabled={busy}
          onClick={() => window.confirm(`Delete ${buyer.company}?`) && run(() => api.del(`/buyers/${id}`), 'Buyer deleted')}>Delete</button>
        <button className="btn" type="button" disabled={busy} onClick={() => run(() => api.post(`/buyers/${id}/contact`), `Contact logged for ${buyer.company}`)}>Log contact today</button>
        <button className="btn" type="button" onClick={closeModal}>Cancel</button>
        <button className="btn primary" type="button" disabled={busy} onClick={() => run(() => api.patch(`/buyers/${id}`, form), 'Saved')}>Save changes</button>
      </div>
    </>
  );
}
