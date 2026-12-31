// Çok bölümlü araçlarda sekme düzeni (saf mantık; site ve masaüstünde aynı dosya).
//
// Bölüm { key, label, more?, group?, badge?, alert?, hidden? }: more olmayanlar
// önde durur, more olanlar "Diğer" menüsündedir. Kullanıcı "Diğer"deki bir bölümü
// sabitleyince (cihazda saklanır) öndekilerin sonuna eklenir.
export const MAX_PINS = 3;

/** Saklanan sabitler: yalnız bu araçta gerçekten "Diğer"de olan bölümler. */
export const cleanPins = (sections, pins) => {
  const allowed = new Set(sections.filter((s) => s.more && !s.hidden).map((s) => s.key));
  return [...new Set(Array.isArray(pins) ? pins : [])].filter((k) => allowed.has(k)).slice(0, MAX_PINS);
};

export const togglePin = (pins, key) => (pins.includes(key) ? pins.filter((k) => k !== key) : [...pins, key].slice(0, MAX_PINS));

const amount = (s) => Number(s.alert) || Number(s.badge) || 0;

/**
 * max: önde görünebilecek en çok sekme (dar ekran); fazlası da "Diğer"e iner.
 * Döner: { front, rest, groups: [{ label, items }], current (Diğer'de açık bölüm), count, alert }
 */
export function layoutSections(sections, { pins = [], active = "", max = Infinity } = {}) {
  const shown = sections.filter((s) => s && !s.hidden);
  const pinned = cleanPins(sections, pins).map((key) => shown.find((s) => s.key === key));
  const wanted = [...shown.filter((s) => !s.more), ...pinned];
  const front = wanted.slice(0, max);
  const keys = new Set(front.map((s) => s.key));
  const rest = shown.filter((s) => !keys.has(s.key));
  const groups = [];
  for (const s of rest) {
    const label = s.group || "";
    const at = groups.find((g) => g.label === label);
    if (at) at.items.push(s); else groups.push({ label, items: [s] });
  }
  return {
    front, rest, groups,
    current: keys.has(active) ? null : sections.find((s) => s.key === active) || null,
    count: rest.reduce((n, s) => n + amount(s), 0),
    alert: rest.some((s) => Number(s.alert) > 0),
  };
}
