import { useState } from 'react';
import { RATES, TYPES, LABEL, info, saveRates } from '../utils/common';
import { packageList } from '../utils/billing';

const SOFT_LIMIT = 30;
const newId = () => 'X' + crypto.randomUUID().slice(0, 8);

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

  const save = () => {
    const next = {};
    for (const t of Object.keys(TYPES)) {
      const d = draft[t];
      const proRata = Number(d.proRata);
      const overtime = Number(d.overtime);
      if (d.proRata === '' || d.overtime === '' || !(proRata >= 0) || !(overtime >= 0)) {
        return setMsg(`${TYPES[t]}: enter valid hourly rates.`);
      }
      const packages = {};
      for (const p of d.packages) {
        const h = Number(p.hours);
        const price = Number(p.price);
        if (!(h > 0) || p.price === '' || !(price >= 0)) return setMsg(`${TYPES[t]}: every package needs hours and a price.`);
        if (packages[h] !== undefined) return setMsg(`${TYPES[t]}: duplicate package (${h} hr).`);
        packages[h] = price;
      }
      if (!Object.keys(packages).length) return setMsg(`${TYPES[t]}: add at least one package.`);
      next[t] = { packages, proRataPerHour: proRata, overtimePerHour: overtime };
    }
    saveRates(next);
    setDraft(toDraft());
    setMsg('Rates saved.');
  };

  return (
    <section style={{ marginTop: 32 }}>
      <h2>Rates and packages</h2>
      <p className="meta">Changes apply to running sessions too, since bills are calculated live.</p>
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
              <input type="number" min="0" step="any" placeholder="Hours" value={p.hours} onChange={(e) => setPkg(t, i, 'hours', e.target.value)} />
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

  const nameTaken = (name, exceptId) =>
    seats.some((s) => s.id !== exceptId && s.name.trim().toLowerCase() === name.trim().toLowerCase());

  const add = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return setError('Name is required.');
    if (nameTaken(name)) return setError('That name is already used.');
    setSeats((prev) => [...prev, { id: newId(), name, type: form.type, status: 'available', session: null }]);
    setForm({ ...form, name: '' });
    setError('');
  };

  const saveEdit = () => {
    const name = editing.name.trim();
    if (!name) return setError('Name is required.');
    if (nameTaken(name, editing.id)) return setError('That name is already used.');
    setSeats((prev) =>
      prev.map((s) => (s.id === editing.id ? { ...s, name, type: s.session ? s.type : editing.type } : s))
    );
    setEditing(null);
    setError('');
  };

  const remove = (s) => {
    if (s.session) return setError(`${s.name} has an active session. End and pay it first.`);
    if (!window.confirm(`Remove ${s.name}? Past sales are kept.`)) return;
    setSeats((prev) => prev.filter((x) => x.id !== s.id));
    setError('');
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