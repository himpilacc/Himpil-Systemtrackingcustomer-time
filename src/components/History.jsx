import { useState } from 'react';
import { formatPeso } from '../utils/billing';
import SalesTable from './SalesTable';

export default function History({ sales }) {
  const [q, setQ] = useState('');
  const rows = sales.filter((s) => s.customer.toLowerCase().includes(q.trim().toLowerCase())).slice().reverse();
  const visits = rows.filter((s) => !s.voided);
  const spent = visits.reduce((a, s) => a + s.total, 0);
  return (
    <section>
      <div className="toolbar">
        <input placeholder="Search customer name" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="meta">{visits.length} visit(s) · {formatPeso(spent)} total</span>
      </div>
      <SalesTable rows={rows} />
    </section>
  );
}
