import { useState } from 'react';
import { api, mapSeat, errMsg } from '../api';
import { formatPeso } from '../utils/billing';
import { LABEL, dayKey, info } from '../utils/common';
import SeatCard from './SeatCard';
import Panel from './Panel';

// The live floor: sales strip, seat grid, and the start / reserve / end / pay panel.
// Used by both the admin and staff dashboards.
export default function Floor({ seats, setSeats, sales, setSales, user, now }) {
  const [filter, setFilter] = useState('all');
  const [panel, setPanel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const state = (s) => info(s, now).state;
  const count = (f) => seats.filter((s) => f === 'all' || state(s) === f).length;
  const shown = seats.filter((s) => filter === 'all' || state(s) === filter);
  const today = sales.filter((x) => dayKey(x.timeOut) === dayKey(now));
  const sum = (m) => today.filter((x) => !m || x.method === m).reduce((a, x) => a + x.total, 0);

  const patch = (id, change) => setSeats((all) => all.map((s) => (s.id === id ? { ...s, ...change } : s)));
  const seat = panel && seats.find((s) => s.id === panel.id);

  const pick = (s) => {
    setError('');
    setPanel({ id: s.id, step: s.session ? 'live' : s.status === 'reserved' ? 'reserved' : 'start' });
  };
  const goStep = (step) => setPanel((p) => ({ ...p, step }));

  // Reload seats from the server; keep browser-only reservations on free seats
  const reload = async () => {
    const { data } = await api.get('/seats');
    const list = Array.isArray(data) ? data : data.data;
    setSeats((old) =>
      list.map(mapSeat).map((n) => {
        const o = old.find((x) => x.id === n.id);
        return o?.reservation && !n.session ? { ...n, status: 'reserved', reservation: o.reservation } : n;
      })
    );
  };

  // Run one server action at a time, show its error, refresh seats on a conflict
  const run = async (fn) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(errMsg(e));
      if (e.response?.status === 409) await reload().catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const start = (id, customer, packageHours) =>
    run(async () => {
      const s = seats.find((x) => x.id === id);
      await api.post('/stays', { seat_id: s.apiId, customer_name: customer, package_hours: packageHours });
      await reload();
      setPanel(null);
    });

  const end = (id) =>
    run(async () => {
      const s = seats.find((x) => x.id === id).session;
      const { data: stay } = await api.post(`/stays/${s.stayId}/end`);
      await reload();
      const frozen = Math.floor((Date.parse(stay.ended_at) - Date.parse(stay.started_at)) / 1000);
      setPanel({ id, step: 'pay', frozen });
    });

  const confirm = (s, bill, method, extra) =>
    run(async () => {
      const body = { method };
      if (method === 'cash') body.cash_received = extra.cash; // the API expects pesos
      else body.gcash_ref = extra.ref;
      const { data } = await api.post(`/stays/${s.session.stayId}/pay`, body);
      const p = data.payment;
      const st = data.stay;
      const sale = {
        id: p.receipt_no,
        seat: s.name,
        customer: s.session.customer,
        packageHours: s.session.packageHours,
        timeIn: Date.parse(st.started_at),
        timeOut: Date.parse(st.ended_at),
        elapsed: extra.frozen,
        packageCentavos: st.package_centavos,
        overtimeCentavos: st.overtime_centavos,
        total: p.amount_centavos,
        method,
        ref: p.gcash_ref,
        cash: extra.cash,
        change: extra.change,
        staff: user.name,
      };
      setSales((a) => [...a, sale]);
      await reload();
      setPanel({ id: s.id, step: 'done', sale });
    });

  // Reservations are still browser-only (no API endpoint yet)
  const reserve = (id, reservation) => {
    patch(id, { status: 'reserved', reservation });
    setPanel(null);
  };
  const cancelReservation = (id) => {
    patch(id, { status: 'available', reservation: null });
    setPanel(null);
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

      {error && <p className="empty" role="alert">{error}</p>}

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