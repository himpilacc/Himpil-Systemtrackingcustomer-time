// A reservation lives on the seat: seat.reservation = { customer, phone, arriveAt, createdAt }
export const LATE_MINUTES = 15; // after this many minutes, the card shows "Late"

export const lateMinutes = (r, now) =>
  r?.arriveAt ? Math.max(0, Math.floor((now - r.arriveAt) / 60000)) : 0;

export const isLate = (r, now) => lateMinutes(r, now) >= LATE_MINUTES;

// Time only if it's today, otherwise date and time.
export function arriveText(ts) {
  const d = new Date(ts);
  const sameDay = d.toDateString() === new Date().toDateString();
  return d.toLocaleString('en-PH', sameDay
    ? { hour: 'numeric', minute: '2-digit' }
    : { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

// Value for <input type="datetime-local">
export function toLocalInput(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}