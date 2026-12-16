// =====================================================================
// HIMPIL billing
// Rules:
//   - Customer picks a package at time-in.
//   - Under 1 hour: pro-rata at the hourly rate (P50/hr = about P0.83/min).
//   - 1 hour or more: package price, then overtime after the package ends,
//     charged pro-rata at the hourly rate.
//   - No grace period. Time is tracked in actual seconds.
// Money inside bills is in CENTAVOS (integers). formatPeso takes centavos.
// =====================================================================

// Default rates. Packages are hours -> price in pesos.
export const DEFAULT_RATES = {
  packages: { 1: 50, 2: 90, 4: 150, 6: 200 },
  overtimePerHour: 50, // overtime AND sessions under 1 hour
  hourlyRate: 50,
};

// ---------- formatting ----------

// Takes centavos. formatPeso(5000) -> "₱50.00"
export const formatPeso = (centavos) =>
  '₱' +
  (Number(centavos || 0) / 100).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

// 1:05:09
export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.floor(Math.abs(Number(totalSeconds) || 0)));
  const h = Math.floor(s / 3600);
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const sec = String(s % 60).padStart(2, '0');
  return `${h}:${m}:${sec}`;
}

// ---------- rates helpers ----------

// Always returns [{ hours, price }] with price in pesos.
// Accepts { 1: 50, 2: 90 } or [{ hours: 1, price: 50 }, ...]
export function packageList(rates) {
  const p = (rates ?? DEFAULT_RATES).packages;
  if (Array.isArray(p)) {
    return p.map((x) => ({ hours: Number(x.hours), price: Number(x.price) }));
  }
  return Object.entries(p || {}).map(([h, price]) => ({
    hours: Number(h),
    price: Number(price),
  }));
}

// Pesos per hour for pro-rata and overtime.
const hourlyRate = (rates) =>
  Number(
    rates?.overtimePerHour ??
      rates?.overtimeRate ??
      rates?.overtime ??
      rates?.hourlyRate ??
      rates?.hourly ??
      rates?.perHour ??
      DEFAULT_RATES.overtimePerHour
  );

// ---------- time ----------

// Actual elapsed seconds (no rounding up, no grace period).
export const elapsedSeconds = (startMs, endMs) =>
  Math.max(0, Math.floor((Number(endMs) - Number(startMs)) / 1000));

// Seconds left in the package. Negative = already in overtime.
export const packageRemaining = (startMs, nowMs, packageHours) =>
  Number(packageHours) * 3600 - elapsedSeconds(startMs, nowMs);

// ---------- billing ----------

// Main bill function used by the panel.
// calculateBill({ elapsedSeconds, packageHours, rates })
export function calculateBill({ elapsedSeconds: secs, packageHours, rates } = {}) {
  const seconds = Math.max(0, Math.floor(Number(secs) || 0));
  const list = packageList(rates);
  const pkg =
    list.find((p) => p.hours === Number(packageHours)) ??
    list[0] ?? { hours: 1, price: DEFAULT_RATES.packages[1] };
  const overtimeRate = hourlyRate(rates) * 100; // centavos per hour
  const proRataRate = Number(rates?.proRataPerHour ?? hourlyRate(rates)) * 100;
  const prorata = (s) => Math.round((s * proRataRate) / 3600);
  const overtime = (s) => Math.round((s * overtimeRate) / 3600);

  // Under 1 hour: pro-rata, whatever package was picked.
  if (seconds < 3600) {
    const amount = prorata(seconds);
    return {
      seconds,
      mode: 'prorata',
      packageHours: pkg.hours,
      packageCentavos: amount,
      overtimeSeconds: 0,
      overtimeCentavos: 0,
      totalCentavos: amount,
    };
  }

  // 1 hour or more: package price + overtime after the package ends.
  const overtimeSeconds = Math.max(0, seconds - pkg.hours * 3600);
  const packageCentavos = Math.round(pkg.price * 100);
  const overtimeCentavos = overtime(overtimeSeconds);
  return {
    seconds,
    mode: overtimeSeconds ? 'overtime' : 'package',
    packageHours: pkg.hours,
    packageCentavos,
    overtimeSeconds,
    overtimeCentavos,
    totalCentavos: packageCentavos + overtimeCentavos,
  };
}

// Same bill from start/end timestamps.
export const computeCharge = (startMs, endMs, packageHours = 1, rates = DEFAULT_RATES) =>
  calculateBill({
    elapsedSeconds: elapsedSeconds(startMs, endMs),
    packageHours,
    rates,
  });

// totalCentavos: amount due. cashPesos: cash handed over, as typed (pesos).
// Returns change in centavos. Throws if the cash is invalid or too little.
export function computeChange(totalCentavos, cashPesos) {
  const cash = Math.round(Number(cashPesos) * 100);
  if (!Number.isFinite(cash) || cash < totalCentavos) {
    throw new Error('Not enough cash');
  }
  return cash - totalCentavos;
}