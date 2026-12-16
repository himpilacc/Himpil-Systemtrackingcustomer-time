import { useState } from 'react';
import { api, mapSeat, errMsg } from '../api';
import { RATES, TYPES, LABEL, info, saveRates } from '../utils/common';
import { packageList } from '../utils/billing';

const SOFT_LIMIT = 30;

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
    try {
      await api.put('/rates', { rates: next });
      saveRates(next);
      setDraft(toDraft());
      setMsg('Rates saved.');
    } catch (e) {
      setMsg(errMsg(e));
    }
  };

  return (
    <section style={{ marginTop: 32 }}>
      <h2>Rates and packages</h2>
      <p className="meta">Changes apply to running sessions too, since bills are calculated when a session ends.</p>
      {Object.keys(TYPES).map((t) => (
        <div key={t} style={{ marginBottom: 20 }}>
          <h3>{TYPES[t]}</h3>
          <label>Pro-rata per hour, under 1 hour (₱)
            <input type="number" min="0" value={draft[t].proRata} onChange={(e) => setField(t, 'proRata', e.target.value)} />
          </label>
          <label>Overtime per hour (₱)
            <input type="number" min="0" value={draft[t].overtime} onChange={(e) => setField(t, 'overtime', e.target.value)} />
          </label>
          <p><strong>Packages</strong></p>
          {draft[t].packages.map((p, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
              <input type="number" min="1" placeholder="Hours" value={p.hours} onChange={(e) => setPkg(t, i, 'hours', e.target.value)} />
              <input type="number" min="0" placeholder="Price (₱)" value={p.price} onChange={(e) => setPkg(t, i, 'price', e.target.value)} />
              <button type="button" className="ghost" onClick={() => delPkg(t, i)}>Remove</button>
            </div>
          ))}
          <button type="button" className="ghost" onClick={() => addPkg(t)}>Add package</button>
        </div>
      ))}
      {msg && <p role="status">{msg}</p>}
      <button className="primary" onClick={save}>Save rates</button>
    </section>
  );
}

export default function SeatManager({ seats, setSeats, now }) {
  const [form, setForm] = useState({ name: '', type: 'seat' });
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');

  // Send to the server, then reload the seats
  const run = async (fn) => {
    try {
      setError('');
      await fn();
      const { data } = await api.get('/seats');
      setSeats(data.map(mapSeat));
      return true;
    } catch (e) {
      setError(errMsg(e));
      return false;
    }
  };

  const add = async (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return setError('Name is required.');
    if (await run(() => api.post('/seats', { name, type: form.type }))) setForm({ ...form, name: '' });
  };

  const saveEdit = async () => {
    const name = editing.name.trim();
    if (!name) return setError('Name is required.');
    if (await run(() => api.put(`/seats/${editing.id}`, { name, type: editing.type }))) setEditing(null);
  };

  const remove = (s) => {
    if (s.session) return setError(`${s.name} has an active session. End and pay it first.`);
    if (!window.confirm(`Remove ${s.name}? Past sales are kept.`)) return;
    run(() => api.delete(`/seats/${s.apiId}`));
  };

  const typeOptions = Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>);

  return (
    <section>
      <h2>Seats and rooms</h2>
      <p className="meta">
        {seats.length} total{seats.length > SOFT_LIMIT ? ` (over the planned maximum of ${SOFT_LIMIT})` : ' (planned: 20 to 30)'}
      </p>
      {error && <p role="alert" style={{ color: 'crimson' }}>{error}</p>}

      <form onSubmit={add} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <input placeholder="Name, e.g. Seat 24" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{typeOptions}</select>
        <button className="primary" type="submit">Add</button>
      </form>

      <table>
        <thead><tr><th>Name</th><th>Type</th><th>Status</th><th /></tr></thead>
        <tbody>
          {seats.map((s) => {
            const isEditing = editing?.id === s.id;
            const state = s.session ? info(s, now).state : s.status;
            return (
              <tr key={s.id}>
                <td>
                  {isEditing
                    ? <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                    : s.name}
                </td>
                <td>
                  {isEditing
                    ? <select value={editing.type} disabled={!!s.session} onChange={(e) => setEditing({ ...editing, type: e.target.value })}>{typeOptions}</select>
                    : (TYPES[s.type] ?? s.type)}
                </td>
                <td>{LABEL[state] ?? state}</td>
                <td>
                  {isEditing ? (
                    <>
                      <button onClick={saveEdit}>Save</button>
                      <button onClick={() => { setEditing(null); setError(''); }}>Cancel</button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => { setEditing({ id: s.id, name: s.name, type: s.type }); setError(''); }}>Edit</button>
                      <button onClick={() => remove(s)}>Remove</button>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <RatesEditor />
    </section>
  );
}
