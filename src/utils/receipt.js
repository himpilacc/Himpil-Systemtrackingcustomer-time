import { formatPeso } from './billing';

export const fmtTime = (ts) => new Date(ts).toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' });
export const fmtDate = (ts) => new Date(ts).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' });

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const row = (a, b) => `<div class="r"><span>${esc(a)}</span><span>${esc(b)}</span></div>`;
const hms = (s) => [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((v) => String(v).padStart(2, '0')).join(':');

// Opens a 58mm-wide thermal receipt and triggers the browser print dialog.
export function printReceipt(sale) {
  const w = window.open('', '_blank', 'width=320,height=640');
  if (!w) { alert('Please allow pop-ups to print receipts.'); return; }
  const lines = [
    row('Receipt', sale.id),
    row('Date', fmtDate(sale.timeOut)),
    row('Customer', sale.customer),
    row('Seat', sale.seat),
    row('Time in', fmtTime(sale.timeIn)),
    row('Time out', fmtTime(sale.timeOut)),
    row('Time used', hms(sale.elapsed)),
    '<hr>',
    row(`Package ${sale.packageHours}h`, formatPeso(sale.packageCentavos)),
    row('Overtime', formatPeso(sale.overtimeCentavos)),
    `<div class="r b"><span>TOTAL</span><span>${esc(formatPeso(sale.total))}</span></div>`,
    '<hr>',
    row('Paid via', sale.method === 'cash' ? 'Cash' : 'GCash'),
    sale.method === 'cash'
      ? row('Cash', formatPeso(sale.cash)) + row('Change', formatPeso(sale.change))
      : row('GCash ref', sale.ref),
    row('Staff', sale.staff),
  ].join('');
  w.document.write(`<!doctype html><html><head><title>${esc(sale.id)}</title><style>
    @page { size: 58mm auto; margin: 0; }
    body { width: 58mm; margin: 0; padding: 3mm; font: 12px/1.5 monospace; color: #000; }
    .c { text-align: center; } .r { display: flex; justify-content: space-between; gap: 6px; }
    .b { font-weight: bold; font-size: 14px; } hr { border: 0; border-top: 1px dashed #000; margin: 6px 0; }
  </style></head><body>
    <div class="c b">HIMPIL</div><div class="c">Co-Working Space</div><hr>${lines}<hr>
    <div class="c">Thank you!</div>
  </body></html>`);
  w.document.close();
  setTimeout(() => { w.focus(); w.print(); w.close(); }, 300);
}
