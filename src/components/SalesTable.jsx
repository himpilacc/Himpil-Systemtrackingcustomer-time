import { formatPeso } from '../utils/billing';
import { printReceipt, fmtTime, fmtDate } from '../utils/receipt';

export default function SalesTable({ rows }) {
  return (
    <div className="table-wrap">
      <table className="tbl">
        <thead>
          <tr>
            <th>Date</th><th>Customer</th><th>Seat</th><th>Time in – out</th><th>Package</th>
            <th>Method</th><th className="num">Total</th><th className="no-print" />
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id}>
              <td>{fmtDate(s.timeOut)}</td>
              <td>{s.customer}</td>
              <td>{s.seat}</td>
              <td>{fmtTime(s.timeIn)} – {fmtTime(s.timeOut)}</td>
              <td>{s.packageHours}h</td>
              <td>{s.method === 'cash' ? 'Cash' : `GCash · ${s.ref}`}</td>
              <td className="num">{s.voided ? 'Voided' : formatPeso(s.total)}</td>
              <td className="no-print">
                {!s.voided && <button className="ghost" onClick={() => printReceipt(s)}>Receipt</button>}
              </td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan="8" className="empty">No transactions.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
