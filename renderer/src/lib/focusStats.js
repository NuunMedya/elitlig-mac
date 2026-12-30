// Odak istatistiği (saf): günlük ve haftalık toplamlar. Web'deki
// tools/focusUtils.js ile aynı hesap; veri sunucunun daily dizisinden gelir.
const DAY_SHORT = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
const pad = (n) => String(n).padStart(2, "0");
const parse = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d, 12); };
const keyOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Son `count` gün: [{ day, minutes, short, label }]. */
export const lastDays = (daily = [], count = 7) => daily.slice(-count).map((d) => {
  const date = parse(d.day);
  return { ...d, short: DAY_SHORT[date.getDay()], label: date.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" }) };
});

/** Günlük toplamları haftalara (Pazartesi başlangıçlı) toplar; eskiden yeniye. */
export function weeklyTotals(daily = [], count = 12) {
  const weeks = new Map();
  daily.forEach(({ day, minutes }) => {
    const d = parse(day);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const key = keyOf(d);
    weeks.set(key, (weeks.get(key) || 0) + minutes);
  });
  return [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-count).map(([day, minutes]) => {
    const start = parse(day);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    const opt = { day: "numeric", month: "short" };
    return { day, minutes, short: start.toLocaleDateString("tr-TR", opt), label: `${start.toLocaleDateString("tr-TR", opt)} – ${end.toLocaleDateString("tr-TR", opt)}` };
  });
}

/** 95 → "1 sa 35 dk" */
export const minutesText = (minutes) => {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  if (m < 60) return `${m} dk`;
  return m % 60 ? `${Math.floor(m / 60)} sa ${m % 60} dk` : `${m / 60} sa`;
};
