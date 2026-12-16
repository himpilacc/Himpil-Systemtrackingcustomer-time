import { useState } from 'react';
import { api, mapSeat, errMsg } from '../api';
import { RATES, TYPES, LABEL, info, saveRates } from '../utils/common';
import { packageList } from '../utils/billing';
import './StaffAccounts.css';
import './SeatManager.css';

const SOFT_LIMIT = 30;

// A spinner and text while the server is working
const working = (text) => <><span className="acc-spin" aria-hidden="true" />{text}</>;

const toDraft = () =>
  Object.fromEntries(
    Object.keys(TYPES).map((t) => [
      t,
      {
        proRata: String(RATES[t]?.proRataPerHour ?? RATES[t]?.overtimePerHour ?? 50),
        overtime: String(RATES[t]?.overtimePerHour ?? 50),
        packages: packageList(RATES[t]).map((p) => ({ hours: String(p.hours), price: String(p.price) })),
      },
    ])
  );

const whole = (v) => v !== '' && Number.isInteger(Number(v)) && Number(v) >= 0;

function RatesEditor() {
  const [draft, setDraft] = useState(toDraft);
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState(false);
  const [saving, setSaving] = useState(false);

  const setField = (t, field, value) => setDraft((d) => ({ ...d, [t]: { ...d[t], [field]: value } }));
  const setPkg = (t, i, field, value) =>
    setDraft((d) => ({
      ...d,
      [t]: { ...d[t], packages: d[t].packages.map((p, j) => (j === i ? { ...p, [field]: value } : p)) },
    }));
  const addPkg = (t) =>
    setDraft((d) => ({ ...d, [t]: { ...d[t], packages: [...d[t].packages, { hours: '', price: '' }] } }));
  const delPkg = (t, i) =>
    setDraft((d) => ({ ...d, [t]: { ...d[t], packages: d[t].packages.filter((_, j) => j !== i) } }));

  const save = async () => {
    setOk(false);
    setMsg('');
    const next = {};
    for (const t of Object.keys(TYPES)) {
      const d = draft[t];
      if (!whole(d.proRata) || !whole(d.overtime)) return setMsg(`${TYPES[t]}: enter hourly rates in whole pesos.`);
      const packages = {};
      for (const p of d.packages) {
        const h = Number(p.hours);
        if (!whole(p.hours) || h < 1 || !whole(p.price)) return setMsg(`${TYPES[t]}: packages need whole hours and pesos.`);
        if (packages[h] !== undefined) return setMsg(`${TYPES[t]}: duplicate package (${h} hr).`);
        packages[h] = Number(p.price);
      }
      if (!Object.keys(packages).length) return setMsg(`${TYPES[t]}: add at least one package.`);
      next[t] = { packages, proRataPerHour: Number(d.proRata), overtimePerHour: Number(d.overtime) };
    }
    if (!window.confirm('Save the new rates? They apply to running sessions too.')) return;
    setSaving(true);
    try {
      await api.put('/rates', { rates: next });
      saveRates(next);
      setDraft(toDraft());
      setOk(true);
      setMsg('Rates saved.');
    } catch (e) {
      setMsg(errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rates">
      <h2>Rates and packages</h2>
      <p className="meta">Changes apply to running sessions too, since bills are calculated when a session ends.</p>
      {Object.keys(TYPES).map((t) => (
        <div key={t} className="acc-card">
          <h3>{TYPES[t]}</h3>
          <div className="acc-grid">
            <label>Pro-rata per hour, under 1 hour (₱)
              <input type="number" min="0" value={draft[t].proRata} onChange={(e) => setField(t, 'proRata', e.target.value)} />
            </label>
            <label>Overtime per hour (₱)
              <input type="number" min="0" value={draft[t].overtime} onChange={(e) => setField(t, 'overtime', e.target.value)} />
            </label>
          </div>
          <p><strong>Packages</strong></p>
          {draft[t].packages.map((p, i) => (
            <div key={i} className="pkg-row">
              <label>Hours
                <input type="number" min="1" value={p.hours} onChange={(e) => setPkg(t, i, 'hours', e.target.value)} />
              </label>
              <label>Price (₱)
                <input type="number" min="0" value={p.price} onChange={(e) => setPkg(t, i, 'price', e.target.value)} />
              </label>
              <button type="button" className="acc-btn" disabled={saving} onClick={() => delPkg(t, i)}>Remove</button>
            </div>
          ))}
          <button type="button" className="acc-btn" disabled={saving} onClick={() => addPkg(t)}>Add package</button>
        </div>
      ))}
      {msg && <p className={`acc-alert ${ok ? 'good' : 'bad'}`} role="status">{msg}</p>}
      <button className="acc-btn solid" disabled={saving} onClick={save}>{saving ? working('Saving…') : 'Save rates'}</button>
    </section>
  );
}

export default function SeatManager({ seats, setSeats, now }) {
  const [form, setForm] = useState({ name: '', type: 'seat' });
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(''); // '', 'add', 'save' or a seat id

  const fail = (text) => { setMsg(''); setError(text); };

  // Returns what is wrong with a seat name, or '' if it is fine
  const check = (name, exceptId) => {
    const n = name.trim().toLowerCase();
    if (!n) return 'Please enter a name.';
    if (n.length > 50) return 'The name is too long (50 characters at most).';
    if (seats.some((s) => s.id !== exceptId && s.name.trim().toLowerCase() === n)) return 'That name is already used.';
    return '';
  };

  // Send to the server, then reload the seats
  const run = async (key, fn, done) => {
    if (busy) return false;
    setBusy(key);
    setError('');
    setMsg('');
    try {
      await fn();
      const { data } = await api.get('/seats');
      setSeats(data.map(mapSeat));
      setMsg(done);
      return true;
    } catch (e) {
      setError(errMsg(e));
      return false;
    } finally {
      setBusy('');
    }
  };

  const add = async (e) => {
    e.preventDefault();
    const name = form.name.trim();
    const problem = check(name);
    if (problem) return fail(problem);
    if (await run('add', () => api.post('/seats', { name, type: form.type }), `${name} added.`)) setForm({ ...form, name: '' });
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    const name = editing.name.trim();
    const problem = check(name, editing.id);
    if (problem) return fail(problem);
    if (await run('save', () => api.put(`/seats/${editing.id}`, { name, type: editing.type }), 'Changes saved.')) setEditing(null);
  };

  const remove = (s) => {
    setMsg('');
    if (s.session) return fail(`${s.name} has an active session. End and pay it first.`);
    const extra = s.reservation ? ' Its reservation will be cancelled.' : '';
    if (!window.confirm(`Remove ${s.name}? Past sales are kept.${extra}`)) return;
    run(s.id, () => api.delete(`/seats/${s.apiId}`), `${s.name} removed.`);
  };

  const typeOptions = Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>);
  const tone = { available: 'good', overtime: 'bad', occupied: 'busy', reserved: 'warn' };

  return (
    <section className="acc seats">
      <h2>Seats and rooms</h2>
      <p className="meta">
        {seats.length} total{seats.length > SOFT_LIMIT ? ` (over the planned maximum of ${SOFT_LIMIT})` : ' (planned: 20 to 30)'}
      </p>
      {error && <p className="acc-alert bad" role="alert">{error}</p>}
      {msg && <p className="acc-alert good" role="status">{msg}</p>}
      {busy !== '' && <p className="meta">Please wait. This can take a minute if the server was asleep.</p>}

      <form className="acc-card acc-grid" onSubmit={add} noValidate>
        <label>Name
          <input placeholder="e.g. Seat 24" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </label>
        <label>Type
          <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{typeOptions}</select>
        </label>
        <button className="acc-btn solid" type="submit" disabled={!!busy}>{busy === 'add' ? working('Adding…') : 'Add'}</button>
      </form>

      {seats.map((s) => {
        const state = s.session ? info(s, now).state : s.status;

        if (editing?.id === s.id) {
          return (
            <form key={s.id} className="acc-card acc-grid" onSubmit={saveEdit} noValidate>
              <label>Name
                <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              </label>
              <label>Type
                <select value={editing.type} disabled={!!s.session} onChange={(e) => setEditing({ ...editing, type: e.target.value })}>{typeOptions}</select>
              </label>
              <div className="acc-actions">
                <button className="acc-btn solid" type="submit" disabled={!!busy}>{busy === 'save' ? working('Saving…') : 'Save'}</button>
                <button className="acc-btn" type="button" disabled={!!busy} onClick={() => { setEditing(null); setError(''); }}>Cancel</button>
              </div>
            </form>
          );
        }

        return (
          <div key={s.id} className="acc-card acc-row seat-row">
            <div className="acc-who">
              <strong>{s.name}</strong>
              <span>{TYPES[s.type] ?? s.type}</span>
            </div>
            <span className={`acc-tag ${tone[state] ?? ''}`}>{LABEL[state] ?? state}</span>
            <div className="acc-actions">
              <button className="acc-btn" disabled={!!busy} onClick={() => { setEditing({ id: s.id, name: s.name, type: s.type }); setError(''); setMsg(''); }}>Edit</button>
              <button className="acc-btn" disabled={!!busy} onClick={() => remove(s)}>{busy === s.id ? working('Removing…') : 'Remove'}</button>
            </div>
          </div>
        );
      })}

      <RatesEditor />
    </section>
  );
}
