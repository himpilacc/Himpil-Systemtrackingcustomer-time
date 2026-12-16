import { useState } from 'react';
import { calculateBill, computeChange, formatPeso, packageList } from '../utils/billing';
import { printReceipt, fmtTime } from '../utils/receipt';
import { RATES, clock, info } from '../utils/common';
import { arriveText, isLate, lateMinutes, toLocalInput } from '../utils/reservations';
import './PayQr.css';

export default function Panel({
  seat, step, frozen, sale, now, qr,
  onClose, onStart, onEnd, onConfirm, onReserve, onCancelReserve, onStep,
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
  const [rError, setRError] = useState('');

  let body = null;

  if (step === 'start') {
    body = (
      <>
        {seat.status === 'reserved' && r && (
          <p className="meta">Reserved by {r.customer} for {arriveText(r.arriveAt)}.</p>
        )}
        <label>Customer name
          <input value={customer} onChange={(e) => setCustomer(e.target.value)} autoFocus />
        </label>
        <label>Package
          <select value={pkg} onChange={(e) => setPkg(e.target.value)}>
            {pkgs.map((p) => (
              <option key={p.hours} value={String(p.hours)}>
                {p.hours} hour{p.hours > 1 ? 's' : ''} – ₱{p.price}
              </option>
            ))}
          </select>
        </label>
        <p className="meta">Time-in is recorded automatically when you start.</p>
        <button className="primary" disabled={!customer.trim()} onClick={() => onStart(seat.id, customer.trim(), Number(pkg))}>
          Start session
        </button>
        {seat.status !== 'reserved' && (
          <button className="ghost" onClick={() => onStep('reserve')}>Reserve instead</button>
        )}
        {seat.status === 'reserved' && (
          <button className="ghost" onClick={() => onStep('reserved')}>Back</button>
        )}
      </>
    );
  }

  if (step === 'reserve') {
    const submitReserve = () => {
      const arriveAt = new Date(rWhen).getTime();
      if (!rName.trim()) return setRError('Customer name is required.');
      if (!Number.isFinite(arriveAt)) return setRError('Choose the arrival time.');
      if (arriveAt < Date.now() - 5 * 60000) return setRError('That time has already passed.');
      onReserve(seat.id, { customer: rName.trim(), phone: rPhone.trim(), arriveAt, createdAt: Date.now() });
    };
    body = (
      <>
        {rError && <p role="alert" style={{ color: 'crimson' }}>{rError}</p>}
        <label>Customer name
          <input value={rName} onChange={(e) => { setRName(e.target.value); setRError(''); }} autoFocus />
        </label>
        <label>Phone (optional)
          <input type="tel" value={rPhone} onChange={(e) => setRPhone(e.target.value)} />
        </label>
        <label>Arriving at
          <input type="datetime-local" value={rWhen} onChange={(e) => { setRWhen(e.target.value); setRError(''); }} />
        </label>
        <button className="primary" onClick={submitReserve}>Reserve {seat.name}</button>
        <button className="ghost" onClick={() => onStep('start')}>Back</button>
      </>
    );
  }

  if (step === 'reserved') {
    const late = r && isLate(r, now);
    body = (
      <>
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
        <button className="primary" onClick={() => onStep('start')}>Start session</button>
        <button
          className="ghost"
          onClick={() => { if (window.confirm(`Cancel the reservation for ${seat.name}?`)) onCancelReserve(seat.id); }}
        >
          Cancel reservation
        </button>
      </>
    );
  }

  if (step === 'live') {
    const i = info(seat, now);
    body = (
      <>
        <p className="big-timer">{clock(i.elapsed)}</p>
        <dl>
          <dt>Customer</dt><dd>{seat.session.customer}</dd>
          <dt>Time in</dt><dd>{fmtTime(seat.session.startedAt)}</dd>
          <dt>Package</dt><dd>{seat.session.packageHours} hour(s)</dd>
          <dt>Bill so far</dt><dd>{formatPeso(i.bill.totalCentavos)}</dd>
        </dl>
        <button className="primary" onClick={() => onEnd(seat.id)}>End session (time out)</button>
      </>
    );
  }

  if (step === 'pay') {
    const bill = calculateBill({ elapsedSeconds: frozen, packageHours: seat.session.packageHours, rates });
    let change = null;
    if (method === 'cash' && cash !== '') {
      try { change = computeChange(bill.totalCentavos, cash); } catch { change = null; }
    }
    const ok = method === 'cash' ? change !== null : ref.trim().length > 0;
    body = (
      <>
        <dl>
          <dt>Time in</dt><dd>{fmtTime(seat.session.startedAt)}</dd>
          <dt>Time out</dt><dd>{fmtTime(seat.session.startedAt + frozen * 1000)}</dd>
          <dt>Time used</dt><dd>{clock(frozen)}</dd>
          <dt>Package</dt><dd>{formatPeso(bill.packageCentavos)}</dd>
          <dt>Overtime</dt><dd>{formatPeso(bill.overtimeCentavos)}</dd>
          <dt className="total">Total</dt><dd className="total">{formatPeso(bill.totalCentavos)}</dd>
        </dl>
        <div className="seg">
          <button className={method === 'cash' ? 'on' : ''} onClick={() => setMethod('cash')}>Cash</button>
          <button className={method === 'gcash' ? 'on' : ''} onClick={() => setMethod('gcash')}>GCash</button>
        </div>
        {method === 'cash' ? (
          <>
            <label>Cash received (₱)
              <input type="number" min="0" value={cash} onChange={(e) => setCash(e.target.value)} />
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
              <input value={ref} onChange={(e) => setRef(e.target.value)} />
            </label>
          </>
        )}
        <button
          className="primary"
          disabled={!ok}
          onClick={() => onConfirm(seat, bill, method, {
            frozen,
            ref: ref.trim(),
            cash: method === 'cash' ? Math.round(Number(cash) * 100) : null,
            change: method === 'cash' ? change : 0,
            qrId: method === 'gcash' && qr ? qr.id : null,
            qrLabel: method === 'gcash' && qr ? qr.label : null,
          })}
        >
          Record payment
        </button>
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
        <button className="ghost" onClick={onClose} aria-label="Close">Close</button>
      </header>
      {body}
    </aside>
  );
}
