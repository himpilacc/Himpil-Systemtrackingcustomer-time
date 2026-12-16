import { LABEL, clock, info } from '../utils/common';
import { arriveText, isLate, lateMinutes } from '../utils/reservations';

export default function SeatCard({ seat, now, onPick }) {
  const i = info(seat, now);
  const r = seat.reservation;
  const late = i.state === 'reserved' && isLate(r, now);
  return (
    <button className={`seat ${i.state}`} onClick={() => onPick(seat)} aria-label={`${seat.name}, ${LABEL[i.state]}`}>
      <span className="seat-name">{seat.name}</span>
      {seat.session ? (
        <>
          <span className="timer">{clock(i.elapsed)}</span>
          <span className="meta">{seat.session.customer} · {LABEL[i.state]}</span>
          <span className="bar"><i style={{ width: `${i.pct}%` }} /></span>
        </>
      ) : (
        <>
          {r && (
            <span className="meta">
              {r.customer} · {arriveText(r.arriveAt)}
            </span>
          )}
          <span className="idle">
            {LABEL[i.state]}
            {late && <b style={{ color: 'crimson' }}> · Late {lateMinutes(r, now)} min</b>}
          </span>
        </>
      )}
    </button>
  );
}