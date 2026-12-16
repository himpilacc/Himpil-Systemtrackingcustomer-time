import { useState } from 'react';
import { api, errMsg, fetchRecords } from '../api';
import { formatPeso } from '../utils/billing';
import { can } from '../utils/auth';
import { REQUEST_TYPES } from '../utils/requests';
import './ChangeRequests.css';

const when = (ts) => new Date(ts).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });

const describe = (r) =>
  r.type === 'void'
    ? `Void ${formatPeso(r.currentTotal)}`
    : `Change ${formatPeso(r.currentTotal)} to ${formatPeso(r.newTotal)}`;

const EMPTY = { saleId: '', type: 'void', newTotal: '', reason: '' };

function Btn({ busy, label, busyLabel, solid, danger, ...rest }) {
  return (
    <button
      className={`cr-btn${solid ? ' solid' : ''}${danger ? ' danger' : ''}`}
      {...rest}
    >
      {busy && <span className="cr-spin" />}
      {busy ? busyLabel : label}
    </button>
  );
}

export default function ChangeRequests({ user, sales, setSales, requests, setRequests }) {
  const canApprove = can(user, 'approve');
  const [form, setForm] = useState(EMPTY);
  const [alert, setAlert] = useState(null); // { kind: 'good' | 'bad', text }
  const [busyKey, setBusyKey] = useState(''); // 'submit' | 'approve-<id>' | 'reject-<id>'

  const busy = busyKey !== '';
  const eligible = sales.filter((s) => !s.voided).slice(-50).reverse();

  const change = (patch) => {
    setForm({ ...form, ...patch });
    setAlert(null);
  };

  // Send to the server, then reload the shared records
  const send = async (key, url, body, done) => {
    if (busy) return false;
    setBusyKey(key);
    setAlert(null);
    try {
      await api.post(url, body);
      const data = await fetchRecords();
      setSales(data.sales);
      setRequests(data.requests);
      setAlert({ kind: 'good', text: done });
      return true;
    } catch (e) {
      setAlert({ kind: 'bad', text: errMsg(e) });
      return false;
    } finally {
      setBusyKey('');
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const sale = sales.find((s) => s.id === form.saleId);
    if (!sale) return setAlert({ kind: 'bad', text: 'Choose a sale first.' });

    const reason = form.reason.trim();
    if (!reason) return setAlert({ kind: 'bad', text: 'Please give a reason.' });
    if (reason.length < 3) return setAlert({ kind: 'bad', text: 'The reason is too short. Please explain what happened.' });

    let newTotal = null;
    if (form.type === 'price') {
      const pesos = Number(form.newTotal);
      if (form.newTotal === '' || !Number.isFinite(pesos) || pesos < 0) {
        return setAlert({ kind: 'bad', text: 'Enter the correct amount in pesos.' });
      }
      newTotal = Math.round(pesos * 100);
      if (newTotal === sale.total) {
        return setAlert({ kind: 'bad', text: 'That is the same as the current amount.' });
      }
    }

    if (form.type === 'void' && canApprove) {
      const ok = window.confirm(
        `Void sale ${sale.id} (${sale.customer}, ${formatPeso(sale.total)})?\n\nIt will no longer count in the totals.`
      );
      if (!ok) return;
    }

    const ok = await send(
      'submit',
      '/change-requests',
      { sale_id: sale.id, type: form.type, new_total_centavos: newTotal, reason },
      canApprove ? 'Change applied.' : 'Request sent. An admin needs to approve it.'
    );
    if (ok) setForm(EMPTY);
  };

  const decide = (r, approve) => {
    if (busy) return;
    let note = '';
    if (approve) {
      if (!window.confirm(`Approve this request?\n\n${describe(r)} for ${r.customer} (${r.saleId})`)) return;
    } else {
      const answer = window.prompt('Reason for rejecting (optional)');
      if (answer === null) return;
      note = answer.trim();
    }
    send(
      `${approve ? 'approve' : 'reject'}-${r.id}`,
      `/change-requests/${r.id}/decide`,
      { approve, note: note || null },
      approve ? 'Request approved.' : 'Request rejected.'
    );
  };

  // The server sends staff only their own requests
  const pending = requests.filter((r) => r.status === 'pending').reverse();
  const history = requests.filter((r) => r.status !== 'pending').reverse();

  return (
    <section className="cr">
      <h2>{canApprove ? 'Approvals' : 'Change requests'}</h2>

      <h3>{canApprove ? 'Fix a sale' : 'New request'}</h3>
      <form className="cr-card" onSubmit={submit} noValidate>
        <div className="cr-grid">
          <label className="cr-wide">
            Sale
            <select value={form.saleId} disabled={busy} onChange={(e) => change({ saleId: e.target.value })}>
              <option value="">Choose a sale...</option>
              {eligible.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} · {s.customer} · {formatPeso(s.total)} · {when(s.timeOut)}
                </option>
              ))}
            </select>
          </label>

          <label>
            What needs to change
            <select value={form.type} disabled={busy} onChange={(e) => change({ type: e.target.value })}>
              {Object.entries(REQUEST_TYPES).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>

          {form.type === 'price' && (
            <label>
              Correct amount (₱)
              <input
                type="number" inputMode="decimal" min="0" step="any"
                value={form.newTotal} disabled={busy}
                onChange={(e) => change({ newTotal: e.target.value })}
              />
            </label>
          )}

          <label className="cr-wide">
            Reason
            <input
              value={form.reason} maxLength={200} disabled={busy}
              placeholder="What happened?"
              onChange={(e) => change({ reason: e.target.value })}
            />
          </label>
        </div>

        {alert && <div role="alert" className={`cr-alert ${alert.kind}`}>{alert.text}</div>}

        <Btn
          type="submit" solid className="cr-full"
          disabled={busy}
          busy={busyKey === 'submit'}
          busyLabel={canApprove ? 'Applying…' : 'Sending…'}
          label={canApprove ? 'Apply change' : 'Submit request'}
        />
      </form>

      <h3>Waiting for approval ({pending.length})</h3>
      {pending.length === 0 && <p className="cr-empty">Nothing waiting.</p>}
      {pending.map((r) => (
        <div key={r.id} className="cr-card">
          <div className="cr-row">
            <div className="cr-who">
              <strong>{describe(r)}</strong>
              <span>{r.saleId} · {r.customer}</span>
              <span>By {r.requestedBy} on {when(r.requestedAt)}</span>
              <span>Reason: {r.reason}</span>
            </div>
            <span className="cr-tag">Pending</span>
          </div>
          {canApprove && (
            <div className="cr-actions">
              <Btn
                solid disabled={busy}
                busy={busyKey === `approve-${r.id}`} busyLabel="Approving…" label="Approve"
                onClick={() => decide(r, true)}
              />
              <Btn
                danger disabled={busy}
                busy={busyKey === `reject-${r.id}`} busyLabel="Rejecting…" label="Reject"
                onClick={() => decide(r, false)}
              />
            </div>
          )}
        </div>
      ))}

      <h3>{canApprove ? 'Past decisions' : 'Your past requests'}</h3>
      {history.length === 0 && <p className="cr-empty">None yet.</p>}
      {history.map((r) => (
        <div key={r.id} className="cr-card">
          <div className="cr-row">
            <div className="cr-who">
              <strong>{describe(r)}</strong>
              <span>{r.saleId} · {r.customer}</span>
              <span>
                Requested by {r.requestedBy}, decided by {r.decidedBy} on {when(r.decidedAt)}
                {r.note ? ` · ${r.note}` : ''}
              </span>
            </div>
            <span className={`cr-tag ${r.status === 'approved' ? 'good' : 'bad'}`}>
              {r.status === 'approved' ? 'Approved' : 'Rejected'}
            </span>
          </div>
        </div>
      ))}
    </section>
  );
}
