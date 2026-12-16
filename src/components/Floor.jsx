import { useState } from 'react';
import { formatPeso } from '../utils/billing';
import { LABEL, dayKey, info } from '../utils/common';
import SeatCard from './SeatCard';
import Panel from './Panel';

// The live floor: sales strip, seat grid, and the start / reserve / end / pay panel.
// Used by both the admin and staff dashboards.
export default function Floor({ seats, setSeats, sales, setSales, user, now }) {
  const [filter, setFilter] = useState('all');
  const [panel, setPanel] = useState(null);

  const state = (s) => info(s, now).state;
  const count = (f) => seats.filter((s) => f === 'all' || state(s) === f).length;
  const shown = seats.filter((s) => filter === 'all' || state(s) === filter);
  const today = sales.filter((x) => dayKey(x.timeOut) === dayKey(now));
  const sum = (m) => today.filter((x) => !m || x.method === m).reduce((a, x) => a + x.total, 0);

  const patch = (id, change) => setSeats((all) => all.map((s) => (s.id === id ? { ...s, ...change } : s)));
  const seat = panel && seats.find((s) => s.id === panel.id);

  const pick = (s) =>
    setPanel({ id: s.id, step: s.session ? 'live' : s.status === 'reserved' ? 'reserved' : 'start' });
  const goStep = (step) => setPanel((p) => ({ ...p, step }));

  const start = (id, customer, packageHours) => {
    patch(id, { status: 'occupied', reservation: null, session: { customer, packageHours, startedAt: Date.now() } });
    setPanel(null);
  };
  const reserve = (id, reservation) => {
    patch(id, { status: 'reserved', reservation });
    setPanel(null);
  };
  const cancelReservation = (id) => {
    patch(id, { status: 'available', reservation: null });
    setPanel(null);
  };
  const end = (id) => {
    const s = seats.find((x) => x.id === id).session;
    setPanel({ id, step: 'pay', frozen: Math.floor((Date.now() - s.startedAt) / 1000) });
  };
  const confirm = (s, bill, method, extra) => {
    const sale = {
      id: `R${Date.now().toString(36).toUpperCase()}`,
      seat: s.name,
      customer: s.session.customer,
      packageHours: s.session.packageHours,
      timeIn: s.session.startedAt,
      timeOut: s.session.startedAt + extra.frozen * 1000,
      elapsed: extra.frozen,
      packageCentavos: bill.packageCentavos,
      overtimeCentavos: bill.overtimeCentavos,
      total: bill.totalCentavos,
      method,
      ref: extra.ref,
      cash: extra.cash,
      change: extra.change,
      staff: user.name,
    };
    setSales((a) => [...a, sale]);
    patch(s.id, { status: 'available', session: null });
    setPanel({ id: s.id, step: 'done', sale });
  };

  const groups = [['Seats', 'seat'], ['Rooms', 'room']];

  return (
    <>
      <section className="strip" aria-label="Today's sales">
        <div><span>Sales today</span><b>{formatPeso(sum())}</b></div>
        <div><span>Cash</span><b>{formatPeso(sum('cash'))}</b></div>
        <div><span>GCash</span><b>{formatPeso(sum('gcash'))}</b></div>
        <div><span>Sessions done</span><b>{today.length}</b></div>
      </section>

      <nav className="tabs" aria-label="Filter seats">
        {['all', 'available', 'occupied', 'overtime', 'reserved'].map((f) => (
          <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : LABEL[f]} <span>{count(f)}</span>
          </button>
        ))}
      </nav>

      <main>
        {groups.map(([title, kind]) => {
          const list = shown.filter((s) => (kind === 'seat' ? s.type === 'seat' : s.type !== 'seat'));
          if (!list.length) return null;
          return (
            <section key={kind}>
              <h3>{title}</h3>
              <div className="grid">
                {list.map((s) => <SeatCard key={s.id} seat={s} now={now} onPick={pick} />)}
              </div>
            </section>
          );
        })}
        {!shown.length && <p className="empty">No seats match this filter.</p>}
      </main>

      {seat && (
        <Panel key={seat.id + panel.step} seat={seat} step={panel.step} frozen={panel.frozen} sale={panel.sale} now={now}
          onClose={() => setPanel(null)} onStart={start} onEnd={end} onConfirm={confirm}
          onReserve={reserve} onCancelReserve={cancelReservation} onStep={goStep} />
      )}
    </>
  );
}