import { useState } from 'react';
import { formatPeso } from '../utils/billing';
import { dayKey } from '../utils/common';
import { downloadReport } from '../utils/exportReport';
import SalesTable from '../components/SalesTable';
import './Reports.css';

const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };

// First and last day (YYYY-MM-DD) of the chosen day, Monday-Sunday week or month
function rangeFor(period, date, month) {
  if (period === 'daily') return date ? { start: date, end: date } : null;
  if (period === 'weekly') {
    if (!date) return null;
    const d = parseKey(date);
    const s = new Date(d);
    s.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const e = new Date(s);
    e.setDate(s.getDate() + 6);
    return { start: keyOf(s), end: keyOf(e) };
  }
  if (!/^\d{4}-\d{2}$/.test(month)) return null;
  const [y, m] = month.split('-').map(Number);
  return { start: `${month}-01`, end: keyOf(new Date(y, m, 0)) };
}

const TITLE = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };

export default function Reports({ sales }) {
  const [period, setPeriod] = useState('daily');
  const [date, setDate] = useState(() => dayKey(Date.now()));
  const [month, setMonth] = useState(() => dayKey(Date.now()).slice(0, 7));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null); // { ok, text }

  const range = rangeFor(period, date, month);
  const rows = range ? sales.filter((s) => { const k = dayKey(s.timeOut); return k >= range.start && k <= range.end; }) : [];
  const valid = rows.filter((s) => !s.voided);
  const sum = (f) => valid.filter(f).reduce((a, s) => a + s.total, 0);
  const overtime = valid.reduce((a, s) => a + s.overtimeCentavos, 0);
  const total = sum(() => true);

  // Sales are only loaded for the last 90 days
  const oldest = new Date();
  oldest.setDate(oldest.getDate() - 89);
  const incomplete = range && range.start < keyOf(oldest);

  const download = async () => {
    if (busy) return;
    if (!range) return setNote({ ok: false, text: period === 'monthly' ? 'Choose a month first.' : 'Choose a date first.' });
    if (!rows.length) return setNote({ ok: false, text: 'There are no sales in this period to download.' });
    setBusy(true);
    setNote(null);
    try {
      const name = await downloadReport({ rows, period, start: range.start, end: range.end });
      setNote({ ok: true, text: `Downloaded ${name}.` });
    } catch (e) {
      console.error('report export failed:', e);
      setNote({ ok: false, text: 'Could not create the spreadsheet. Try again, or reload the page.' });
    } finally {
      setBusy(false);
    }
  };

  const heading = range
    ? `${TITLE[period]} sales report · ${range.start === range.end ? range.start : `${range.start} to ${range.end}`}`
    : `${TITLE[period]} sales report`;

  return (
    <section className="rp">
      <div className="rp-bar no-print">
        <label className="rp-field">
          <span className="rp-label">Report</span>
          <select className="rp-input rp-select" value={period} disabled={busy}
            onChange={(e) => { setPeriod(e.target.value); setNote(null); }}>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly (Mon–Sun)</option>
            <option value="monthly">Monthly</option>
          </select>
        </label>
        <label className="rp-field">
          <span className="rp-label">{period === 'monthly' ? 'Month' : period === 'weekly' ? 'Any day in the week' : 'Date'}</span>
          {period === 'monthly' ? (
            <input className="rp-input" type="month" value={month} disabled={busy} onChange={(e) => { setMonth(e.target.value); setNote(null); }} />
          ) : (
            <input className="rp-input" type="date" value={date} disabled={busy} onChange={(e) => { setDate(e.target.value); setNote(null); }} />
          )}
        </label>
        <div className="rp-actions">
          <button className="primary" disabled={busy} aria-busy={busy} onClick={download}>
            {busy ? (<><span className="rp-spin" aria-hidden="true" />Preparing…</>) : 'Download spreadsheet'}
          </button>
          <button className="ghost" disabled={busy} onClick={() => window.print()}>Print report</button>
        </div>
      </div>

      {note && <p className={note.ok ? 'rp-ok no-print' : 'rp-err no-print'} role={note.ok ? 'status' : 'alert'}>{note.text}</p>}
      {incomplete && (
        <p className="rp-err no-print" role="alert">
          Sales are only kept for the last 90 days, so this report may be missing older sales.
        </p>
      )}

      <h3 className="rp-title">{heading}</h3>
      <div className="rp-cards">
        <div className="rp-card rp-main"><span>Total sales</span><b>{formatPeso(total)}</b></div>
        <div className="rp-card"><span>Cash (expected in drawer)</span><b>{formatPeso(sum((s) => s.method === 'cash'))}</b></div>
        <div className="rp-card"><span>GCash</span><b>{formatPeso(sum((s) => s.method === 'gcash'))}</b></div>
        <div className="rp-card"><span>Sessions</span><b>{valid.length}</b></div>
        <div className="rp-card"><span>Overtime collected</span><b>{formatPeso(overtime)}</b></div>
        <div className="rp-card"><span>Average per session</span><b>{formatPeso(valid.length ? Math.round(total / valid.length) : 0)}</b></div>
      </div>
      <SalesTable rows={rows.slice().reverse()} />
    </section>
  );
}
