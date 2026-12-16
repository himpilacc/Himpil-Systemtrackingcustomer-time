import { useState } from 'react';
import { formatPeso } from '../utils/billing';
import { fmtTime } from '../utils/receipt';
import { can } from '../utils/auth';
import { REQUEST_TYPES, newRequest, applyChange } from '../utils/requests';

const when = (ts) => new Date(ts).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });

const describe = (r) =>
  r.type === 'void'
    ? `Void ${formatPeso(r.currentTotal)}`
    : `Change ${formatPeso(r.currentTotal)} to ${formatPeso(r.newTotal)}`;

export default function ChangeRequests({ user, sales, setSales, requests, setRequests }) {
  const canApprove = can(user, 'approve');
  const [form, setForm] = useState({ saleId: '', type: 'void', newTotal: '', reason: '' });
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const eligible = sales.filter((s) => !s.voided).slice(-50).reverse();
  const pendingSaleIds = new Set(requests.filter((r) => r.status === 'pending').map((r) => r.saleId));

  const submit = (e) => {
    e.preventDefault();
    setMsg('');
    const sale = sales.find((s) => s.id === form.saleId);
    if (!sale) return setError('Choose a sale.');
    if (pendingSaleIds.has(sale.id)) return setError('This sale already has a pending request.');
    if (!form.reason.trim()) return setError('Please give a reason.');
    let newTotal = 0;
    if (form.type === 'price') {
      const pesos = Number(form.newTotal);
      if (form.newTotal === '' || !(pesos >= 0)) return setError('Enter the correct amount in pesos.');
      newTotal = Math.round(pesos * 100);
      if (newTotal === sale.total) return setError('That is the same as the current amount.');
    }
        const req = newRequest({ sale, type: form.type, newTotal, reason: form.reason, user });
    if (canApprove) {
      // Admin fixes it directly: applied now and logged as approved.
      setSales((prev) => prev.map((s) => (s.id === sale.id ? applyChange(s, req, user) : s)));
      setRequests((prev) => [
        ...prev,
        { ...req, status: 'approved', decidedBy: user.name, decidedAt: Date.now(), note: 'Made by admin directly' },
      ]);
      setMsg('Change applied.');
    } else {
      setRequests((prev) => [...prev, req]);
      setMsg('Request sent. An admin needs to approve it.');
    }
    setForm({ saleId: '', type: 'void', newTotal: '', reason: '' });
    setError('');
  };

  const decide = (r, approve) => {
    if (!canApprove) return; // staff can never approve
    let note = '';
    if (!approve) {
      const answer = window.prompt('Reason for rejecting (optional)');
      if (answer === null) return;
      note = answer.trim();
    }
    let outcome = approve ? 'approved' : 'rejected';
    if (approve) {
      const target = sales.find((s) => s.id === r.saleId);
      if (!target || target.voided) {
        outcome = 'rejected';
        note = 'That sale is no longer available.';
      } else {
        setSales((prev) => prev.map((s) => (s.id === r.saleId ? applyChange(s, r, user) : s)));
      }
    }
    setRequests((prev) =>
      prev.map((x) => (x.id === r.id ? { ...x, status: outcome, decidedBy: user.name, decidedAt: Date.now(), note } : x))
    );
  };

  const pending = requests.filter((r) => r.status === 'pending').reverse();
  const history = requests
    .filter((r) => r.status !== 'pending' && (canApprove || r.requestedById === user.id))
    .reverse();
  const mine = requests.filter((r) => r.status === 'pending' && r.requestedById === user.id).reverse();

  return (
    <section>
      <h2>{canApprove ? 'Approvals' : 'Change requests'}</h2>

            <h3>{canApprove ? 'Fix a sale' : 'New request'}</h3>
      {error && <p role="alert" style={{ color: 'crimson' }}>{error}</p>}
      {msg && <p role="status">{msg}</p>}
      <form onSubmit={submit} style={{ display: 'grid', gap: 8, maxWidth: 480, marginBottom: 24 }}>
        <label>Sale
          <select value={form.saleId} onChange={(e) => setForm({ ...form, saleId: e.target.value })}>
            <option value="">Choose a sale...</option>
            {eligible.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id} · {s.customer} · {formatPeso(s.total)} · {fmtTime(s.timeOut)}
              </option>
            ))}
          </select>
        </label>
        <label>What needs to change
          <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            {Object.entries(REQUEST_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        {form.type === 'price' && (
          <label>Correct amount (₱)
            <input type="number" min="0" step="any" value={form.newTotal} onChange={(e) => setForm({ ...form, newTotal: e.target.value })} />
          </label>
        )}
        <label>Reason
          <input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
        </label>
        {canApprove ? 'Apply change' : 'Submit request'}
      </form>

      {canApprove ? (
        <>
          <h3>Waiting for approval ({pending.length})</h3>
          {pending.length === 0 && <p className="meta">Nothing waiting.</p>}
          {pending.map((r) => (
            <div key={r.id} style={{ border: '1px solid #ccc', borderRadius: 8, padding: 12, marginBottom: 8 }}>
              <strong>{describe(r)}</strong> · {r.saleId} · {r.customer}
              <div className="meta">By {r.requestedBy} on {when(r.requestedAt)}</div>
              <div>Reason: {r.reason}</div>
              <button className="primary" onClick={() => decide(r, true)}>Approve</button>{' '}
              <button onClick={() => decide(r, false)}>Reject</button>
            </div>
          ))}
        </>
      ) : (
        mine.length > 0 && (
          <>
            <h3>Waiting for approval</h3>
            {mine.map((r) => (
              <p key={r.id}>{describe(r)} · {r.saleId} · {r.customer} · requested {when(r.requestedAt)}</p>
            ))}
          </>
        )
      )}

      <h3>{canApprove ? 'Past decisions' : 'Your past requests'}</h3>
      {history.length === 0 && <p className="meta">None yet.</p>}
      {history.map((r) => (
        <p key={r.id}>
          <strong>{r.status === 'approved' ? 'Approved' : 'Rejected'}</strong> · {describe(r)} · {r.saleId} · {r.customer}
          <br />
          <span className="meta">
            Requested by {r.requestedBy}, decided by {r.decidedBy} on {when(r.decidedAt)}
            {r.note ? ` · ${r.note}` : ''}
          </span>
        </p>
      ))}
    </section>
  );
}