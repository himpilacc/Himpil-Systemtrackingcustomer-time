import { useState } from 'react';
import { calculateBill, formatPeso, packageList } from '../utils/billing';
import { printReceipt, fmtTime } from '../utils/receipt';
import { RATES, clock, info } from '../utils/common';
import { arriveText, isLate, lateMinutes, toLocalInput } from '../utils/reservations';
import './PayQr.css';
import './PanelUi.css';

// Button with a spinner and a lock while its own action runs.
// Defined outside Panel so it is not rebuilt on every clock tick (that swallowed clicks).
function Btn({ name, label, busyLabel, onClick, className = 'primary', busy, acting, setActing }) {
  return (
    <button className={className} disabled={busy} aria-busy={busy && acting === name}
      onClick={() => { setActing(name); onClick(); }}>
      {busy && acting === name ? (<><span className="spin" aria-hidden="true" />{busyLabel}</>) : label}
    </button>
  );
}

export default function Panel({
  seat, step, frozen, sale, now, qr, busy, error,
  onClose, onStart, onConfirm, onReserve, onCancelReserve, onStep,
}) {
  const rates = RATES[seat.type];
  const pkgs = packageList(rates);
  const r = seat.reservation;
  const [customer, setCustomer] = useState(r?.customer ?? '');
  const [pkg, setPkg] = useState(String(pkgs[0]?.hours ?? 1));
  const [method, setMethod] = useState('cash');
  const [cash, setCash] = useState('');
  const [ref, setRef] = useState('');
  const [big, setBig] = useState(false);
  const [rName, setRName] = useState('');
  const [rPhone, setRPhone] = useState('');
  const [rWhen, setRWhen] = useState(() => toLocalInput(Date.now() + 30 * 60000));
  const [formError, setFormError] = useState('');
  const [acting, setActing] = useState('');

  const msg = formError || error;
  const errBox = msg ? <p className="form-error" role="alert">{msg}</p> : null;
  const clear = () => setFormError('');

  let body = null;

  if (step === 'start') {
    const submitStart = () => {
      const name = customer.trim();
      if (!name) return setFormError('Customer name is required.');
      if (name.length < 2) return setFormError('Customer name is too short.');
      if (name.length > 100) return setFormError('Customer name is too long (100 characters max).');
      if (!pkgs.some((p) => String(p.hours) === pkg)) return setFormError('Choose a package.');
      clear();
      onStart(seat.id, name, Number(pkg));
    };
    body = (
      <>
        {seat.status === 'reserved' && r && (
          <p className="meta">Reserved by {r.customer} for {arriveText(r.arriveAt)}.</p>
        )}
        {errBox}
        <label>Customer name
          <input className={formError && !customer.trim() ? 'bad' : ''} value={customer} maxLength={100} disabled={busy}
            onChange={(e) => { setCustomer(e.target.value); clear(); }} autoFocus />
        </label>
        <label>Package
          <select value={pkg} disabled={busy} onChange={(e) => { setPkg(e.target.value); clear(); }}>
            {pkgs.map((p) => (
              <option key={p.hours} value={String(p.hours)}>
                {p.hours} hour{p.hours > 1 ? 's' : ''} – ₱{p.price}
              </option>
            ))}
          </select>
        </label>
        <p className="meta">Time-in is recorded automatically when you start.</p>
        <Btn busy={busy} acting={acting} setActing={setActing} name="start" label="Start session" busyLabel="Starting…" onClick={submitStart} />
        {seat.status !== 'reserved' && (
          <button className="ghost" disabled={busy} onClick={() => onStep('reserve')}>Reserve instead</button>
        )}
        {seat.status === 'reserved' && (
          <button className="ghost" disabled={busy} onClick={() => onStep('reserved')}>Back</button>
        )}
      </>
    );
  }

  if (step === 'reserve') {
    const submitReserve = () => {
      const arriveAt = new Date(rWhen).getTime();
      const name = rName.trim();
      const phone = rPhone.trim();
      if (!name) return setFormError('Customer name is required.');
      if (name.length < 2) return setFormError('Customer name is too short.');
      if (phone && !/^[0-9+\-\s()]{7,20}$/.test(phone)) return setFormError('Enter a valid phone number, or leave it empty.');
      if (!rWhen || !Number.isFinite(arriveAt)) return setFormError('Choose the arrival time.');
      if (arriveAt < Date.now() - 5 * 60000) return setFormError('That time has already passed.');
      if (arriveAt > Date.now() + 30 * 86400000) return setFormError('Arrival time is too far ahead (30 days max).');
      clear();
      onReserve(seat.id, { customer: name, phone, arriveAt, createdAt: Date.now() });
    };
    body = (
      <>
        {errBox}
        <label>Customer name
          <input value={rName} maxLength={100} disabled={busy} onChange={(e) => { setRName(e.target.value); clear(); }} autoFocus />
        </label>
        <label>Phone (optional)
          <input type="tel" value={rPhone} maxLength={20} disabled={busy} onChange={(e) => { setRPhone(e.target.value); clear(); }} />
        </label>
        <label>Arriving at
          <input type="datetime-local" value={rWhen} disabled={busy} onChange={(e) => { setRWhen(e.target.value); clear(); }} />
        </label>
        <Btn busy={busy} acting={acting} setActing={setActing} name="reserve" label={`Reserve ${seat.name}`} busyLabel="Reserving…" onClick={submitReserve} />
        <button className="ghost" disabled={busy} onClick={() => onStep('start')}>Back</button>
      </>
    );
  }

  if (step === 'reserved') {
    const late = r && isLate(r, now);
    body = (
      <>
        {errBox}
        <dl>
          <dt>Customer</dt><dd>{r?.customer ?? '–'}</dd>
          {r?.phone && (<><dt>Phone</dt><dd>{r.phone}</dd></>)}
          <dt>Arriving</dt><dd>{r?.arriveAt ? arriveText(r.arriveAt) : '–'}</dd>
        </dl>
        {late && (
          <p className="change" style={{ color: 'crimson' }}>
            Late by {lateMinutes(r, now)} min. You can cancel to release the seat.
          </p>
        )}
        <button className="primary" disabled={busy} onClick={() => onStep('start')}>Start session</button>
        <Btn busy={busy} acting={acting} setActing={setActing} name="cancel" className="ghost" label="Cancel reservation" busyLabel="Cancelling…"
          onClick={() => {
            if (window.confirm(`Cancel the reservation for ${seat.name}?`)) onCancelReserve(seat.id);
            else setActing('');
          }} />
      </>
    );
  }

  if ((step === 'live' || step === 'pay') && !seat.session) {
    body = <p className="meta">Updating…</p>;
  } else if (step === 'live') {
    const i = info(seat, now);
    body = (
      <>
        {errBox}
        <p className="big-timer">{clock(i.elapsed)}</p>
        <dl>
          <dt>Customer</dt><dd>{seat.session.customer}</dd>
          <dt>Time in</dt><dd>{fmtTime(seat.session.startedAt)}</dd>
          <dt>Package</dt><dd>{seat.session.packageHours} hour(s)</dd>
          <dt>Bill so far</dt><dd>{formatPeso(i.bill.totalCentavos)}</dd>
        </dl>
        <p className="meta">The timer keeps running until the payment is recorded.</p>
        <button className="primary" disabled={busy} onClick={() => onStep('pay')}>Pay now (time out)</button>
      </>
    );
  } else if (step === 'pay') {
    // Running session: bill and time follow the clock. Ended session: the saved bill.
    const live = seat.session.state !== 'ended';
    const used = live
      ? info(seat, now).elapsed
      : frozen ?? Math.max(0, Math.floor((seat.session.endedAt - seat.session.startedAt) / 1000));
    const calc = calculateBill({ elapsedSeconds: used, packageHours: seat.session.packageHours, rates });
    const serverTotal = Number(seat.session.totalCentavos);
    const bill = !live && Number.isFinite(serverTotal) && serverTotal > 0 ? { ...calc, totalCentavos: serverTotal } : calc;
    const cashC = cash === '' ? null : Math.round(Number(cash) * 100);
    const cashOk = cashC !== null && Number.isFinite(cashC) && cashC >= bill.totalCentavos;
    const change = cashOk ? cashC - bill.totalCentavos : null;

    const submitPay = () => {
      if (method === 'cash') {
        if (cash === '') return setFormError('Enter the cash received.');
        if (!Number.isFinite(cashC) || cashC <= 0) return setFormError('Enter a valid cash amount.');
        if (cashC < bill.totalCentavos) return setFormError(`Cash received is less than the total (${formatPeso(bill.totalCentavos)}).`);
        if (cashC > 10000000) return setFormError('That cash amount looks too large. Check it.');
      } else {
        const code = ref.trim();
        if (!code) return setFormError('Enter the GCash reference number.');
        if (code.length < 6) return setFormError('The reference number is too short.');
        if (code.length > 60) return setFormError('The reference number is too long.');
        if (!window.confirm('Did you check that this GCash payment arrived? Record it only after you see it in GCash.')) { setActing(''); return; }
      }
      clear();
      onConfirm(seat, bill, method, {
        ref: ref.trim(),
        cash: method === 'cash' ? cashC : null,
        change: method === 'cash' ? change : 0,
        qrId: method === 'gcash' && qr ? qr.id : null,
        qrLabel: method === 'gcash' && qr ? qr.label : null,
      });
    };

    body = (
      <>
        {errBox}
        {live && <p className="meta">Still running. The bill below updates until you record the payment.</p>}
        <dl>
          <dt>Time in</dt><dd>{fmtTime(seat.session.startedAt)}</dd>
          <dt>Time out</dt><dd>{live ? 'When paid' : fmtTime(seat.session.startedAt + used * 1000)}</dd>
          <dt>Time used</dt><dd>{clock(used)}</dd>
          <dt>Package</dt><dd>{formatPeso(bill.packageCentavos)}</dd>
          <dt>Overtime</dt><dd>{formatPeso(bill.overtimeCentavos)}</dd>
          <dt className="total">Total</dt><dd className="total">{formatPeso(bill.totalCentavos)}</dd>
        </dl>
        <div className="seg">
          <button className={method === 'cash' ? 'on' : ''} disabled={busy} onClick={() => { setMethod('cash'); clear(); }}>Cash</button>
          <button className={method === 'gcash' ? 'on' : ''} disabled={busy} onClick={() => { setMethod('gcash'); clear(); }}>GCash</button>
        </div>
        {method === 'cash' ? (
          <>
            <label>Cash received (₱)
              <input type="number" min="0" step="0.01" inputMode="decimal" value={cash} disabled={busy}
                onChange={(e) => { setCash(e.target.value); clear(); }} />
            </label>
            <p className="change">Change: {change === null ? '–' : formatPeso(change)}</p>
          </>
        ) : (
          <>
            <div className="payqr">
              {qr === undefined && <p className="meta">Loading the QR…</p>}
              {qr === null && (
                <p className="meta">
                  No GCash QR has been set yet. The owner can add one under Payment QR.
                  You can still record the payment below.
                </p>
              )}
              {qr && (
                <>
                  <img src={qr.image} alt={`GCash QR: ${qr.label}`} onClick={() => setBig(true)} />
                  <p className="payqr-amt">Amount to pay: {formatPeso(bill.totalCentavos)}</p>
                  <p className="meta">
                    Tap the QR to enlarge it. Check that the payment arrived in GCash before you record it.
                  </p>
                </>
              )}
            </div>
            <label>GCash reference number
              <input value={ref} maxLength={60} disabled={busy} onChange={(e) => { setRef(e.target.value); clear(); }} />
            </label>
          </>
        )}
        <Btn busy={busy} acting={acting} setActing={setActing} name="pay" label="Record payment" busyLabel="Recording…" onClick={submitPay} />
        {big && qr && (
          <div className="payqr-overlay" onClick={() => setBig(false)} role="dialog" aria-label="GCash QR">
            <b>{formatPeso(bill.totalCentavos)}</b>
            <img src={qr.image} alt={`GCash QR: ${qr.label}`} />
            <span>Tap anywhere to close</span>
          </div>
        )}
      </>
    );
  }

  if (step === 'done' && sale) {
    body = (
      <>
        <p className="change">Paid {formatPeso(sale.total)} · {sale.method === 'cash' ? 'Cash' : 'GCash'}</p>
        <dl>
          <dt>Receipt</dt><dd>{sale.id}</dd>
          <dt>Customer</dt><dd>{sale.customer}</dd>
          <dt>Time in</dt><dd>{fmtTime(sale.timeIn)}</dd>
          <dt>Time out</dt><dd>{fmtTime(sale.timeOut)}</dd>
          {sale.method === 'cash' && (<><dt>Change given</dt><dd>{formatPeso(sale.change)}</dd></>)}
        </dl>
        <button className="primary" onClick={() => printReceipt(sale)}>Print receipt</button>
        <button className="ghost" onClick={onClose}>Done</button>
      </>
    );
  }

  return (
    <aside className="panel no-print">
      <header>
        <h2>{seat.name}</h2>
        <button className="ghost" onClick={onClose} disabled={busy} aria-label="Close">Close</button>
      </header>
      {body}
    </aside>
  );
}
