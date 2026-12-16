import { useState } from 'react';
import { formatPeso } from '../utils/billing';
import { dayKey } from '../utils/common';
import SalesTable from '../components/SalesTable';

export default function Reports({ sales }) {
  const [date, setDate] = useState(() => dayKey(Date.now()));
  const rows = sales.filter((s) => dayKey(s.timeOut) === date);
  const valid = rows.filter((s) => !s.voided);
  const sum = (f) => valid.filter(f).reduce((a, s) => a + s.total, 0);
  const overtime = valid.reduce((a, s) => a + s.overtimeCentavos, 0);
  const total = sum(() => true);
  return (
    <section>
      <div className="toolbar no-print">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <button className="ghost" onClick={() => window.print()}>Print report</button>
      </div>
      <h3>Daily sales report · {date}</h3>
      <div className="cards">
        <div className="card"><span>Total sales</span><b>{formatPeso(total)}</b></div>
        <div className="card"><span>Cash (expected in drawer)</span><b>{formatPeso(sum((s) => s.method === 'cash'))}</b></div>
        <div className="card"><span>GCash</span><b>{formatPeso(sum((s) => s.method === 'gcash'))}</b></div>
        <div className="card"><span>Sessions</span><b>{valid.length}</b></div>
        <div className="card"><span>Overtime collected</span><b>{formatPeso(overtime)}</b></div>
        <div className="card"><span>Average per session</span><b>{formatPeso(valid.length ? Math.round(total / valid.length) : 0)}</b></div>
      </div>
      <SalesTable rows={rows.slice().reverse()} />
    </section>
  );
}
