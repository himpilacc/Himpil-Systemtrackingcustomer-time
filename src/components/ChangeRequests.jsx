import { useState } from 'react';
import { api, errMsg, fetchRecords } from '../api';
import { formatPeso } from '../utils/billing';
import { fmtTime } from '../utils/receipt';
import { can } from '../utils/auth';
import { REQUEST_TYPES } from '../utils/requests';

const when = (ts) => new Date(ts).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });

const describe = (r) =>
  r.type === 'void'
    ? `Void ${formatPeso(r.currentTotal)}`
    : `Change ${formatPeso(r.currentTotal)} to ${formatPeso(r.newTotal)}`;

const EMPTY = { saleId: '', type: 'void', newTotal: '', reason: '' };

export default function ChangeRequests({ user, sales, setSales, requests, setRequests }) {
  const canApprove = can(user, 'approve');
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const eligible = sales.filter((s) => !s.voided).slice(-50).reverse();

  // Send to the server, then reload the shared records
  const send = async (url, body, done) => {
    if (busy) return false;
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await api.post(url, body);
      setMsg(done);
      const data = await fetchRecords();
      setSales(data.sales);
      setRequests(data.requests);
      return true;
    } catch (e) {
      setError(errMsg(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const sale = sales.find((s) => s.id === form.saleId);
    if (!sale) return setError('Choose a sale.');
    if (!form.reason.trim()) return setError('Please give a reason.');
    let newTotal = null;
    if (form.type === 'price') {
      const pesos = Number(form.newTotal);
      if (form.newTotal === '' || !(pesos >= 0)) return setError('Enter the correct amount in pesos.');
      newTotal = Math.round(pesos * 100);
      if (newTotal === sale.total) return setError('That is the same as the current amount.');
    }
    const ok = await send(
      '/change-requests',
      { sale_id: sale.id, type: form.type, new_total_centavos: newTotal, reason: form.reason.trim() },
      canApprove ? 'Change applied.' : 'Request sent. An admin needs to approve it.'
    );
    if (ok) setForm(EMPTY);
  };

  const decide = (r, approve) => {
    let note = '';
    if (!approve) {
      const answer = window.prompt('Reason for rejecting (optional)');
      if (answer === null) return;
      note = answer.trim();
    }
    send(`/change-requests/${r.id}/decide`, { approve, note: note || null }, approve ? 'Approved.' : 'Rejected.');
  };

  // The server sends staff only their own requests
  const pending = requests.filter((r) => r.status === 'pending').reverse();
  const history = requests.filter((r) => r.status !== 'pending').reverse();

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
        <button type="submit" className="primary" disabled={busy}>
          {canApprove ? 'Apply change' : 'Submit request'}
        </button>
      </form>

      <h3>Waiting for approval ({pending.length})</h3>
      {pending.length === 0 && <p className="meta">Nothing waiting.</p>}
      {pending.map((r) => (
        <div key={r.id} style={{ border: '1px solid #ccc', borderRadius: 8, padding: 12, marginBottom: 8 }}>
          <strong>{describe(r)}</strong> · {r.saleId} · {r.customer}
          <div className="meta">By {r.requestedBy} on {when(r.requestedAt)}</div>
          <div>Reason: {r.reason}</div>
          {canApprove && (
            <>
              <button className="primary" disabled={busy} onClick={() => decide(r, true)}>Approve</button>{' '}
              <button disabled={busy} onClick={() => decide(r, false)}>Reject</button>
            </>
          )}
        </div>
      ))}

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
