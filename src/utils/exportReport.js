// Builds the Excel report (Summary + Sales sheets) from the sales the dashboard already holds.
// Same rules as the Reports screen: voided sales are listed but never counted.

const PESO = '"₱"#,##0.00';
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const timeText = (ts) =>
  new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
const clockText = (s) =>
  [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((v) => pad(v)).join(':');

// Every day key from start to end (YYYY-MM-DD), inclusive
function daysBetween(start, end) {
  const [y, m, d] = start.split('-').map(Number);
  const out = [];
  for (let c = new Date(y, m - 1, d); keyOf(c) <= end; c.setDate(c.getDate() + 1)) out.push(keyOf(c));
  return out;
}

export function reportFileName(period, start, end) {
  if (period === 'daily') return `himpil-daily-${start}.xlsx`;
  if (period === 'weekly') return `himpil-weekly-${start}_to_${end}.xlsx`;
  return `himpil-monthly-${start.slice(0, 7)}.xlsx`;
}

export function buildWorkbook(ExcelJS, { rows, period, start, end }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HIMPIL';
  wb.created = new Date();

  const dayOf = (s) => keyOf(new Date(s.timeOut));
  const sorted = rows.slice().sort((a, b) => a.timeOut - b.timeOut);
  const valid = sorted.filter((s) => !s.voided);
  const sum = (list) => list.reduce((a, s) => a + s.total, 0) / 100; // pesos
  const total = sum(valid);
  const overtime = valid.reduce((a, s) => a + s.overtimeCentavos, 0) / 100;

  const head = (row) => {
    row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } };
    row.alignment = { vertical: 'middle' };
  };

  // ---- Summary ----
  const sm = wb.addWorksheet('Summary', { views: [{ showGridLines: false }] });
  sm.columns = [{ width: 36 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }];
  const COLS = 5;
  const paint = (row, fn) => { for (let c = 1; c <= COLS; c += 1) fn(row.getCell(c)); };
  const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
  const section = (text) => {
    sm.addRow([]);
    const r = sm.addRow([text]);
    paint(r, (c) => { c.fill = fill('FF1F2937'); c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; });
    return r;
  };
  const tableHead = (labels) => {
    const r = sm.addRow(labels);
    paint(r, (c) => { c.fill = fill('FFE5E7EB'); c.font = { bold: true }; c.border = { bottom: { style: 'thin' } }; });
    for (let c = 2; c <= labels.length; c += 1) r.getCell(c).alignment = { horizontal: 'right' };
    return r;
  };
  const line = (cells, fmts = []) => {
    const r = sm.addRow(cells);
    fmts.forEach((f, i) => { if (f) r.getCell(i + 1).numFmt = f; });
    for (let c = 2; c <= cells.length; c += 1) r.getCell(c).alignment = { horizontal: 'right' };
    return r;
  };
  const kv = (label, value, fmt) => {
    const r = line([label, value], [null, fmt]);
    r.getCell(1).font = { bold: true };
    return r;
  };
  const group = (list, keyFn) => {
    const m = new Map();
    list.forEach((s) => { const k = keyFn(s); (m.get(k) || m.set(k, []).get(k)).push(s); });
    return [...m.entries()];
  };
  const NUM = '0';
  const PCT = '0.0%';
  const cash = valid.filter((s) => s.method === 'cash');
  const gcash = valid.filter((s) => s.method === 'gcash');
  const voided = sorted.filter((s) => s.voided);
  const days = daysBetween(start, end);
  const title = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' }[period];

  const t = sm.addRow([`HIMPIL ${title} sales report`]);
  t.font = { bold: true, size: 16 };
  sm.mergeCells('A1:E1');
  kv('Period', start === end ? start : `${start} to ${end}`);
  kv('Prepared', new Date().toLocaleString('en-GB'));
  kv('Days covered', days.length, NUM);
  kv('Days with sales', new Set(valid.map(dayOf)).size, NUM);
  sm.getRows(2, 4).forEach((r) => { r.getCell(2).alignment = { horizontal: 'left' }; });

  // 1. Overview
  section('Sales overview');
  const amounts = valid.map((s) => s.total / 100);
  kv('Total sales', total, PESO);
  kv('Sessions', valid.length, NUM);
  kv('Average per session', valid.length ? Math.round((total / valid.length) * 100) / 100 : 0, PESO);
  kv('Highest sale', amounts.length ? Math.max(...amounts) : 0, PESO);
  kv('Lowest sale', amounts.length ? Math.min(...amounts) : 0, PESO);
  const corrected = valid.filter((s) => s.total !== s.packageCentavos + s.overtimeCentavos);
  const corrDiff = corrected.reduce((a, s) => a + s.total - s.packageCentavos - s.overtimeCentavos, 0) / 100;
  kv('Corrected sales (amount changed)', corrected.length, NUM);
  kv('Effect of corrections', corrDiff, PESO);
  kv('Voided sales (not counted)', voided.length, NUM);
  kv('Voided amount (not counted)', sum(voided), PESO);

  // 2. Payment methods
  section('Payment methods');
  tableHead(['Method', 'Sessions', 'Amount', 'Share of sales']);
  const payStart = sm.rowCount + 1;
  [['Cash', cash], ['GCash', gcash]].forEach(([label, list]) => {
    const r = line([label, list.length, sum(list), null], [null, NUM, PESO, PCT]);
    r.getCell(4).value = { formula: `IF(C${payStart + 2}=0,0,C${r.number}/C${payStart + 2})`, result: total ? sum(list) / total : 0 };
    r.getCell(4).numFmt = PCT;
  });
  const payTotal = line(['Total', valid.length, total, null], [null, NUM, PESO, PCT]);
  payTotal.getCell(2).value = { formula: `SUM(B${payStart}:B${payStart + 1})`, result: valid.length };
  payTotal.getCell(3).value = { formula: `SUM(C${payStart}:C${payStart + 1})`, result: total };
  payTotal.getCell(4).value = { formula: `SUM(D${payStart}:D${payStart + 1})`, result: total ? 1 : 0 };
  payTotal.font = { bold: true };

  // 3. Cash drawer check
  section('Cash drawer check');
  const expected = kv('Cash expected in drawer', sum(cash), PESO);
  const counted = kv('Cash counted (type here)', null, PESO);
  counted.getCell(2).fill = fill('FFFEF3C7');
  counted.getCell(2).border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
  const diff = kv('Difference (over + / short -)', null, PESO);
  diff.getCell(2).value = { formula: `IF(B${counted.number}="","",B${counted.number}-B${expected.number})`, result: '' };
  diff.getCell(2).numFmt = PESO;

  // 4. Revenue and time
  section('Revenue and time');
  const pkgRev = valid.reduce((a, s) => a + s.packageCentavos, 0) / 100;
  kv('Package revenue', pkgRev, PESO);
  kv('Overtime collected', overtime, PESO);
  kv('Overtime share of sales', total ? overtime / total : 0, PCT);
  kv('Sessions with overtime', valid.filter((s) => s.overtimeCentavos > 0).length, NUM);
  const secs = valid.reduce((a, s) => a + s.elapsed, 0);
  kv('Total time used', clockText(secs));
  kv('Average time per session', clockText(valid.length ? Math.round(secs / valid.length) : 0));
  kv('Longest session', clockText(valid.length ? Math.max(...valid.map((s) => s.elapsed)) : 0));

  // 5. By seat / room
  if (valid.length) {
    section('By seat or room');
    tableHead(['Seat or room', 'Sessions', 'Time used', 'Total']);
    group(valid, (s) => s.seat)
      .map(([k, l]) => [k, l.length, l.reduce((a, s) => a + s.elapsed, 0), sum(l)])
      .sort((a, b) => b[3] - a[3])
      .forEach(([k, n, sec, tot]) => line([k, n, clockText(sec), tot], [null, NUM, null, PESO]));

    // 6. By package
    section('By package');
    tableHead(['Package', 'Sessions', 'Total']);
    group(valid, (s) => s.packageHours)
      .sort((a, b) => a[0] - b[0])
      .forEach(([k, l]) => line([`${k} hour${k > 1 ? 's' : ''}`, l.length, sum(l)], [null, NUM, PESO]));

    // 7. By staff
    section('By staff (who recorded the payment)');
    tableHead(['Staff', 'Sessions', 'Cash', 'GCash', 'Total']);
    group(valid, (s) => s.staff || 'Unknown')
      .map(([k, l]) => [k, l.length, sum(l.filter((s) => s.method === 'cash')), sum(l.filter((s) => s.method === 'gcash')), sum(l)])
      .sort((a, b) => b[4] - a[4])
      .forEach((row) => line(row, [null, NUM, PESO, PESO, PESO]));

    // 8. By hour
    section('Busy hours (by time in)');
    tableHead(['Hour', 'Sessions', 'Total']);
    group(valid, (s) => new Date(s.timeIn).getHours())
      .sort((a, b) => a[0] - b[0])
      .forEach(([h, l]) => line([`${pad(h)}:00 – ${pad(h)}:59`, l.length, sum(l)], [null, NUM, PESO]));
  }

  // 9. GCash QR
  if (gcash.length) {
    section('GCash by QR code shown');
    tableHead(['QR', 'Payments', 'Amount']);
    group(gcash, (s) => s.qrLabel || 'No QR recorded')
      .forEach(([k, l]) => line([k, l.length, sum(l)], [null, NUM, PESO]));
  }

  // 10. Day by day
  if (period !== 'daily') {
    section('Day by day');
    tableHead(['Day', 'Sessions', 'Cash', 'GCash', 'Total']);
    const first = sm.rowCount + 1;
    const perDay = days.map((day) => {
      const l = valid.filter((s) => dayOf(s) === day);
      line([day, l.length, sum(l.filter((s) => s.method === 'cash')), sum(l.filter((s) => s.method === 'gcash')), sum(l)], [null, NUM, PESO, PESO, PESO]);
      return [day, sum(l)];
    });
    const lastRow = sm.rowCount;
    const tr = line(['Total', valid.length, sum(cash), sum(gcash), total], [null, NUM, PESO, PESO, PESO]);
    [['B', valid.length], ['C', sum(cash)], ['D', sum(gcash)], ['E', total]].forEach(([col, v]) => {
      tr.getCell(col).value = { formula: `SUM(${col}${first}:${col}${lastRow})`, result: v };
    });
    tr.font = { bold: true };
    const best = perDay.slice().sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] > 0) {
      kv('Best day', best[0]);
      kv('Best day sales', best[1], PESO);
      kv('Average per day', Math.round((total / days.length) * 100) / 100, PESO);
    }
  }

  // 11. Voided list
  if (voided.length) {
    section('Voided sales (not counted)');
    tableHead(['Receipt', 'Customer', 'Seat', 'Method', 'Amount']);
    voided.forEach((s) => line([s.id, s.customer, s.seat, s.method === 'gcash' ? 'GCash' : 'Cash', s.total / 100], [null, null, null, null, PESO]));
  }

  // ---- Sales ----
  const ws = wb.addWorksheet('Sales', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [
    { header: 'Date', key: 'date', width: 12 },
    { header: 'Receipt', key: 'id', width: 22 },
    { header: 'Seat', key: 'seat', width: 16 },
    { header: 'Customer', key: 'customer', width: 22 },
    { header: 'Time in', key: 'tin', width: 9 },
    { header: 'Time out', key: 'tout', width: 9 },
    { header: 'Time used', key: 'used', width: 11 },
    { header: 'Package (hours)', key: 'hours', width: 15 },
    { header: 'Package', key: 'pkg', width: 13 },
    { header: 'Overtime', key: 'ot', width: 13 },
    { header: 'Total', key: 'total', width: 14 },
    { header: 'Method', key: 'method', width: 10 },
    { header: 'GCash reference', key: 'ref', width: 20 },
    { header: 'QR shown', key: 'qr', width: 18 },
    { header: 'Recorded by', key: 'staff', width: 16 },
    { header: 'Status', key: 'status', width: 10 },
    { header: 'Note', key: 'note', width: 22 },
  ];
  head(ws.getRow(1));
  sorted.forEach((s) => {
    const r = ws.addRow({
      date: dayOf(s),
      id: s.id,
      seat: s.seat,
      customer: s.customer,
      tin: timeText(s.timeIn),
      tout: timeText(s.timeOut),
      used: clockText(s.elapsed),
      hours: s.packageHours,
      pkg: s.packageCentavos / 100,
      ot: s.overtimeCentavos / 100,
      total: s.total / 100,
      method: s.method === 'gcash' ? 'GCash' : 'Cash',
      ref: s.ref || '',
      qr: s.qrLabel || '',
      staff: s.staff || '',
      status: s.voided ? 'Voided' : 'Valid',
      note: s.voided ? 'Voided' : s.total !== s.packageCentavos + s.overtimeCentavos ? 'Amount corrected' : '',
    });
    ['pkg', 'ot', 'total'].forEach((k) => { r.getCell(k).numFmt = PESO; });
    if (s.voided) r.font = { color: { argb: 'FF9CA3AF' }, strike: true };
  });
  ws.autoFilter = { from: 'A1', to: 'Q1' };
  if (sorted.length) {
    const last = sorted.length + 1;
    ws.addRow([]);
    const t = ws.addRow({ customer: 'TOTAL (valid sales only)' });
    t.getCell('total').value = { formula: `SUMIF(P2:P${last},"Valid",K2:K${last})`, result: total };
    t.getCell('total').numFmt = PESO;
    t.font = { bold: true };
  }
  return wb;
}

// Browser: build the file and hand it to the browser as a download
export async function downloadReport(data) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = buildWorkbook(ExcelJS, data);
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = reportFileName(data.period, data.start, data.end);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return a.download;
}
