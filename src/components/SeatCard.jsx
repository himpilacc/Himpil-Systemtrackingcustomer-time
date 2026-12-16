import { LABEL, clock, info } from '../utils/common';
import { arriveText, isLate, lateMinutes } from '../utils/reservations';

export default function SeatCard({ seat, now, onPick }) {
  const i = info(seat, now);
  const r = seat.reservation;
  const late = i.state === 'reserved' && isLate(r, now);
  // Ended on the server but not paid yet: show a frozen time, not a running timer
  const ended = seat.session?.state === 'ended' && seat.session.endedAt;
  const frozen = ended ? Math.max(0, Math.floor((seat.session.endedAt - seat.session.startedAt) / 1000)) : 0;
  return (
    <button
      className={`seat ${ended ? 'occupied' : i.state}`}
      onClick={() => onPick(seat)}
      aria-label={`${seat.name}, ${ended ? 'Awaiting payment' : LABEL[i.state]}`}
    >
      <span className="seat-name">{seat.name}</span>
      {seat.session ? (
        <>
          <span className="timer">{ended ? clock(frozen) : clock(i.elapsed)}</span>
          <span className="meta">{seat.session.customer} · {ended ? 'Awaiting payment' : LABEL[i.state]}</span>
          {!ended && <span className="bar"><i style={{ width: `${i.pct}%` }} /></span>}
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
