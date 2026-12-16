import { useState, useEffect } from 'react';
import { api, mapSeat, errMsg } from '../api';
import { formatPeso } from '../utils/billing';
import { LABEL, info } from '../utils/common';
import SeatCard from './SeatCard';
import Panel from './Panel';

// Seconds between time-in and time-out of a session the server already ended
const frozenOf = (session) =>
  Math.max(0, Math.floor((session.endedAt - session.startedAt) / 1000));

// The live floor: sales strip, seat grid, and the start / reserve / end / pay panel.
// Used by both the admin and staff dashboards.
export default function Floor({ seats, setSeats, setSales, user, now }) {
  const [filter, setFilter] = useState('all');
  const [panel, setPanel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const state = (s) => info(s, now).state;
  const count = (f) => seats.filter((s) => f === 'all' || state(s) === f).length;
  const shown = seats.filter((s) => filter === 'all' || state(s) === filter);

  // Today's totals come from the server, refreshed every time the seats reload
  const [today, setToday] = useState(null);
  useEffect(() => {
    let stale = false;
    api.get('/reports/today')
      .then(({ data }) => { if (!stale) setToday(data); })
      .catch((e) => console.error('sales totals failed:', e));
    return () => { stale = true; };
  }, [seats]);
  const money = (v) => (today ? formatPeso(v) : '–');

  const seat = panel && seats.find((s) => s.id === panel.id);

  // If the open panel shows a running session that the server has ended, go to payment
  useEffect(() => {
    if (panel?.step === 'live' && seat?.session?.state === 'ended' && seat.session.endedAt) {
      setPanel({ id: seat.id, step: 'pay', frozen: frozenOf(seat.session) });
    }
  }, [panel, seat]);

  // The GCash QR in use, loaded fresh each time a payment screen opens
  // (undefined = loading, null = the owner has not added one yet)
  const [qr, setQr] = useState(undefined);
  const payStep = panel?.step === 'pay';
  const payId = panel?.id;
  useEffect(() => {
    if (!payStep) return undefined;
    let stale = false;
    setQr(undefined);
    api.get('/payment-qr/active')
      .then(({ data }) => { if (!stale) setQr(data || null); })
      .catch(() => { if (!stale) setQr(null); });
    return () => { stale = true; };
  }, [payStep, payId]);

  const pick = (s) => {
    if (busy) return;
    setError('');
    const ended = s.session?.state === 'ended' && s.session.endedAt;
    if (ended) return setPanel({ id: s.id, step: 'pay', frozen: frozenOf(s.session) });
    setPanel({ id: s.id, step: s.session ? 'live' : s.status === 'reserved' ? 'reserved' : 'start' });
  };
  const goStep = (step) => { setError(''); setPanel((p) => ({ ...p, step })); };
  const closePanel = () => { if (!busy) { setError(''); setPanel(null); } };

  // Reload seats (with sessions and reservations) from the server
  const reload = async () => {
    const { data } = await api.get('/seats');
    const list = (Array.isArray(data) ? data : data.data).map(mapSeat);
    setSeats(list);
    return list;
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
      if (!s) throw new Error('Seat not found');
      const { data: stay } = await api.post('/stays', { seat_id: s.apiId, customer_name: customer, package_hours: packageHours });
      // Show the running timer right away from the server's reply (its time-in),
      // then refresh every seat in the background.
      setSeats(seats.map((x) => (x.id === id ? {
        ...x,
        status: 'occupied',
        reservation: null,
        session: {
          stayId: stay.id,
          customer: stay.customer_name,
          packageHours: stay.package_hours,
          startedAt: Date.parse(stay.started_at),
          endedAt: null,
          state: 'active',
          totalCentavos: null,
        },
      } : x)));
      setPanel(null);
      reload().catch(() => {});
    });

  // Time-out happens here: the clock runs until the payment is recorded
  const confirm = (s, bill, method, extra) =>
    run(async () => {
      let session = s.session;
      let ended = null; // server stay after ending it now
      if (session.state !== 'ended') {
        try {
          const { data } = await api.post(`/stays/${session.stayId}/end`);
          ended = data;
        } catch (e) {
          // Already ended elsewhere: carry on with the saved bill
          if (e.response?.status !== 409) throw e;
          const list = await reload();
          const fresh = list.find((x) => x.id === s.id);
          if (!fresh?.session || fresh.session.state !== 'ended') throw e;
          session = fresh.session;
        }
      }
      const startedMs = ended ? Date.parse(ended.started_at) : session.startedAt;
      const endedMs = ended ? Date.parse(ended.ended_at) : session.endedAt;
      const total = Number(ended ? ended.total_centavos : session.totalCentavos);
      const frozen = Math.max(0, Math.floor((endedMs - startedMs) / 1000));

      // The bill can grow by a few seconds before the click lands: ask for the final amount
      if (method === 'cash' && extra.cash < total) {
        await reload();
        setPanel({ id: s.id, step: 'pay', frozen });
        setError(`Time moved on while you were paying. The final total is ${formatPeso(total)}. Enter at least that amount.`);
        return;
      }

      const body = { method };
      if (method === 'cash') body.cash_received = extra.cash / 100; // the API expects pesos
      else {
        body.gcash_ref = extra.ref;
        if (extra.qrId) body.qr_id = extra.qrId; // the QR the customer was shown
      }
      const { data } = await api.post(`/stays/${session.stayId}/pay`, body);
      const p = data.payment;
      const st = data.stay;
      const sale = {
        id: p.receipt_no,
        seat: s.name,
        customer: session.customer,
        packageHours: session.packageHours,
        timeIn: Date.parse(st.started_at),
        timeOut: Date.parse(st.ended_at),
        elapsed: frozen,
        packageCentavos: st.package_centavos,
        overtimeCentavos: st.overtime_centavos,
        total: p.amount_centavos,
        method,
        ref: p.gcash_ref,
        qrId: p.payment_qr_id ?? null,
        qrLabel: extra.qrLabel ?? null,
        cash: extra.cash,
        change: method === 'cash' ? extra.cash - p.amount_centavos : 0,
        staff: user.name,
      };
      setSales((a) => [...a, sale]);
      setPanel({ id: s.id, step: 'done', sale });
      await reload();
    });

  const reserve = (id, r) =>
    run(async () => {
      const s = seats.find((x) => x.id === id);
      if (!s) throw new Error('Seat not found');
      await api.post(`/seats/${s.apiId}/reserve`, {
        customer_name: r.customer,
        phone: r.phone || null,
        arrive_at: new Date(r.arriveAt).toISOString(),
      });
      await reload();
      setPanel(null);
    });

  const cancelReservation = (id) =>
    run(async () => {
      const s = seats.find((x) => x.id === id);
      await api.post(`/reservations/${s.reservation.id}/cancel`);
      await reload();
      setPanel(null);
    });

  const groups = [['Seats', 'seat'], ['Rooms', 'room']];

  return (
    <>
      <section className="strip" aria-label="Today's sales">
        <div><span>Sales today</span><b>{money(today?.total_centavos)}</b></div>
        <div><span>Cash</span><b>{money(today?.cash_centavos)}</b></div>
        <div><span>GCash</span><b>{money(today?.gcash_centavos)}</b></div>
        <div><span>Sessions done</span><b>{today?.sessions ?? '–'}</b></div>
      </section>

      <nav className="tabs" aria-label="Filter seats">
        {['all', 'available', 'occupied', 'overtime', 'reserved'].map((f) => (
          <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : LABEL[f]} <span>{count(f)}</span>
          </button>
        ))}
      </nav>

      {error && !panel && <p className="empty" role="alert">{error}</p>}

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
          qr={qr} busy={busy} error={error}
          onClose={closePanel} onStart={start} onConfirm={confirm}
          onReserve={reserve} onCancelReserve={cancelReservation} onStep={goStep} />
      )}
    </>
  );
}
