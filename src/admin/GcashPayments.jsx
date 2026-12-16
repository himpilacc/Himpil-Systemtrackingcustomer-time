import { useMemo, useState } from 'react';
import { formatPeso } from '../utils/billing';
import { fmtDate, fmtTime } from '../utils/receipt';
import './GcashPayments.css';

// YYYY-MM-DD in the shop's local time, to compare with the date boxes
const day = (ts) => new Date(ts).toLocaleDateString('en-CA');

export default function GcashPayments({ sales }) {
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const all = useMemo(() => sales.filter((s) => s.method === 'gcash').slice().reverse(), [sales]);

  const text = q.trim().toLowerCase();
  const rows = all.filter((s) => {
    const d = day(s.timeOut);
    if (from && d < from) return false;
    if (to && d > to) return false;
    return !text || s.customer.toLowerCase().includes(text) || String(s.ref ?? '').toLowerCase().includes(text);
  });

  const counted = rows.filter((s) => !s.voided);
  const total = counted.reduce((a, s) => a + s.total, 0);
  const wrongRange = from && to && from > to;
  const filtered = q || from || to;

  return (
    <section className="gp">
      <h2>GCash payments</h2>

      <div className="gp-filters">
        <label>
          Customer or reference
          <input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label>
          From
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <button type="button" className="gp-btn" disabled={!filtered} onClick={() => { setQ(''); setFrom(''); setTo(''); }}>
          Clear
        </button>
      </div>

      {wrongRange && <p className="gp-warn" role="alert">The “From” date is after the “To” date, so nothing can match.</p>}

      <p className="meta">
        {counted.length} payment(s) · {formatPeso(total)} total · last 90 days only
      </p>

      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Date</th><th>Customer</th><th>Seat</th><th>Reference no.</th>
              <th>QR shown</th><th>Recorded by</th><th className="num">Amount</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td>{fmtDate(s.timeOut)}<br /><span className="meta">{fmtTime(s.timeOut)}</span></td>
                <td>{s.customer}<br /><span className="meta">{s.id}</span></td>
                <td>{s.seat}</td>
                <td>{s.ref || '–'}</td>
                <td>{s.qrLabel || '–'}</td>
                <td>{s.staff || '–'}</td>
                <td className="num">{s.voided ? 'Voided' : formatPeso(s.total)}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan="7" className="empty">
                  {all.length ? 'No GCash payments match.' : 'No GCash payments yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
