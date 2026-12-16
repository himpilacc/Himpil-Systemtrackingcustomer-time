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
  const sm = wb.addWorksheet('Summary');
  sm.columns = [{ width: 30 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }];
  const title = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' }[period];
  sm.addRow([`HIMPIL ${title} sales report`]).font = { bold: true, size: 14 };
  sm.addRow(['Period', start === end ? start : `${start} to ${end}`]);
  sm.addRow(['Prepared', new Date().toLocaleString('en-GB')]);
  sm.addRow([]);
  const lines = [
    ['Total sales', total, true],
    ['Cash (expected in drawer)', sum(valid.filter((s) => s.method === 'cash')), true],
    ['GCash', sum(valid.filter((s) => s.method === 'gcash')), true],
    ['Sessions', valid.length, false],
    ['Overtime collected', overtime, true],
    ['Average per session', valid.length ? Math.round((total / valid.length) * 100) / 100 : 0, true],
    ['Voided sales (not counted)', sorted.length - valid.length, false],
  ];
  lines.forEach(([label, value, money]) => {
    const r = sm.addRow([label, value]);
    r.getCell(1).font = { bold: true };
    if (money) r.getCell(2).numFmt = PESO;
    r.getCell(2).alignment = { horizontal: 'right' };
  });

  if (period !== 'daily') {
    sm.addRow([]);
    head(sm.addRow(['Day', 'Sessions', 'Cash', 'GCash', 'Total']));
    daysBetween(start, end).forEach((day) => {
      const list = valid.filter((s) => dayOf(s) === day);
      const r = sm.addRow([
        day, list.length,
        sum(list.filter((s) => s.method === 'cash')),
        sum(list.filter((s) => s.method === 'gcash')),
        sum(list),
      ]);
      [3, 4, 5].forEach((c) => { r.getCell(c).numFmt = PESO; });
    });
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
    });
    ['pkg', 'ot', 'total'].forEach((k) => { r.getCell(k).numFmt = PESO; });
    if (s.voided) r.font = { color: { argb: 'FF9CA3AF' }, strike: true };
  });
  ws.autoFilter = { from: 'A1', to: 'P1' };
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
