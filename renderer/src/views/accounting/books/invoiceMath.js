// Fatura hesabı (saf). Sunucudaki aslı: services/books/invoiceMath.js — kurallar orada anlatılır.
// Ekranda gösterilen toplam ile kaydedilen toplam aynı olsun diye bire bir kopyadır.
const round2 = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Number(`${Math.round(Number(`${Math.abs(n)}e2`))}e-2`) * Math.sign(n) || 0;
};

export const kurus = (v) => Math.round((Number(v) || 0) * 100);
// 1.15 × 3 gibi çarpımların ikilik gösterim hatası (3.4499999…) yuvarlamayı bozmasın.
const mul = (a, b) => round2(Number(((Number(a) || 0) * (Number(b) || 0)).toPrecision(15)));
const pct = (v, rate) => round2(Number((((Number(v) || 0) * (Number(rate) || 0)) / 100).toPrecision(15)));

/** Kuruş cinsinden `total`i ağırlıklara böler; parçaların toplamı tam `total` eder. */
export function allocate(total, weights) {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (!sum || !total) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((s, v) => s + v, 0);
  const order = raw.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let i = 0; left > 0; i = (i + 1) % order.length) { out[order[i][1]] += 1; left -= 1; }
  return out;
}

export function computeInvoice({ lines = [], prices_include_vat = false, discount_type = "rate", discount_value = 0, withholding_tenths = 0, stopaj_rate = 0 } = {}) {
  const rows = lines.map((line) => {
    const gross = mul(line.qty, line.unit_price);
    const discount = pct(gross, line.discount_rate);
    return { gross, discount, amount: round2(gross - discount), vat_rate: Number(line.vat_rate) || 0 };
  });
  const amounts = rows.map((r) => kurus(r.amount));
  const lineSum = amounts.reduce((s, v) => s + v, 0);
  const wanted = discount_type === "amount" ? kurus(discount_value) : kurus(pct(lineSum / 100, discount_value));
  const general = Math.min(lineSum, Math.max(0, wanted));
  const shares = allocate(general, amounts);
  const groups = new Map();
  rows.forEach((r, i) => {
    r.total = (amounts[i] - shares[i]) / 100;
    groups.set(r.vat_rate, (groups.get(r.vat_rate) || 0) + amounts[i] - shares[i]);
  });
  const vat_groups = [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([rate, k]) => {
    const base = k / 100;
    if (!prices_include_vat) return { rate, net: base, vat: pct(base, rate) };
    const net = round2(base / (1 + rate / 100));
    return { rate, net, vat: round2(base - net) };
  });
  const net_total = round2(vat_groups.reduce((s, g) => s + kurus(g.net), 0) / 100);
  const vat_total = round2(vat_groups.reduce((s, g) => s + kurus(g.vat), 0) / 100);
  const withholding_total = pct(vat_total, (Number(withholding_tenths) || 0) * 10);
  const stopaj_total = pct(net_total, stopaj_rate);
  return {
    lines: rows,
    subtotal: round2(rows.reduce((s, r) => s + kurus(r.gross), 0) / 100),
    discount_total: round2((rows.reduce((s, r) => s + kurus(r.discount), 0) + general) / 100),
    net_total,
    vat_groups,
    vat_total,
    withholding_total,
    stopaj_total,
    total: round2((kurus(net_total) + kurus(vat_total) - kurus(withholding_total) - kurus(stopaj_total)) / 100),
  };
}

