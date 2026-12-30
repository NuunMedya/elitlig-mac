// Tablolar formül motoru: ek işlevler (taşan diziler, başvuru, finans,
// istatistik, metin, tarih). sheetEngine.js kendi yardımcılarını verip bu
// tabloyu FUNCTIONS'a ekler. Adlar Excel'in Türkçe sürümündeki adlardır.
//
// Tanım alanları:
//   tr, hint, args     : Türkçe ad, örnek, bağımsız değişken adları
//   cat                : İşlev Ekle penceresindeki bölüm
//   alias              : aynı işi yapan öbür Excel adları
//   lift               : dizi gelince öğe öğe uygulanacak bağımsız değişkenler ("all" | [sıra…])
//   lazy               : bağımsız değişkenleri kendisi hesaplar (args, ev, evRaw, ctx)

export function extraFunctions(h) {
  const { ERR, isError, toNumber, toText, toBool, numbersOf, flat, vals, serialToDate, EPOCH, lookupKey, cmpKeys, arr, parseLiteral } = h;

  const num = (v, d) => (v === undefined || v === null ? d : toNumber(v));
  const mean = (n) => n.reduce((s, x) => s + x, 0) / n.length;
  const asArray = (a) => (a && a.range ? a : arr([[a === undefined ? null : a]]));
  const rowsOf = (a) => { const r = asArray(a); return Array.from({ length: r.rows }, (_, i) => r.values.slice(i * r.cols, (i + 1) * r.cols)); };
  const date = (n) => ({ date: n });
  const utc = (y, m0, d) => Math.round((Date.UTC(y, m0, d) - EPOCH) / 86400000);
  const need = (cond, e = ERR.value) => { if (!cond) throw e(); };
  const finite = (n) => { if (!Number.isFinite(n)) throw ERR.num(); return n; };

  /* ----------------------------- istatistik ----------------------------- */
  const sorted = (a) => numbersOf([a]).sort((x, y) => x - y);
  const percentile = (list, p) => {
    need(list.length && p >= 0 && p <= 1, ERR.num);
    const at = p * (list.length - 1);
    const lo = Math.floor(at);
    return list[lo] + (at - lo) * ((list[lo + 1] ?? list[lo]) - list[lo]);
  };
  /** İki aralıktaki karşılıklı sayı çiftleri. */
  const pairs = (a, b) => {
    const x = vals(a); const y = vals(b);
    need(x.length === y.length, ERR.na);
    const out = [];
    x.forEach((v, i) => {
      if (isError(v)) throw v;
      if (isError(y[i])) throw y[i];
      const p = v && typeof v === "object" && "date" in v ? v.date : v;
      const q = y[i] && typeof y[i] === "object" && "date" in y[i] ? y[i].date : y[i];
      if (typeof p === "number" && typeof q === "number") out.push([p, q]);
    });
    return out;
  };
  const regress = (ys, xs) => {
    const p = pairs(xs, ys);
    need(p.length > 1, ERR.div0);
    const mx = mean(p.map((q) => q[0])); const my = mean(p.map((q) => q[1]));
    const sxx = p.reduce((s, [x]) => s + (x - mx) ** 2, 0);
    const syy = p.reduce((s, [, y]) => s + (y - my) ** 2, 0);
    const sxy = p.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0);
    return { mx, my, sxx, syy, sxy, n: p.length };
  };

  /* -------------------------------- finans ------------------------------- */
  const fvOf = (r, n, pmt, pv, t) => (r === 0 ? -(pv + pmt * n) : -(pv * (1 + r) ** n + pmt * (1 + r * t) * (((1 + r) ** n - 1) / r)));
  const pmtOf = (r, n, pv, fv = 0, t = 0) => { need(n, ERR.num); if (!r) return -(pv + fv) / n; const k = (1 + r) ** n; return -(r * (pv * k + fv)) / ((1 + r * t) * (k - 1)); };
  const ipmtOf = (r, per, n, pv, fv, t) => {
    const pmt = pmtOf(r, n, pv, fv, t);
    if (t && per === 1) return 0;
    const before = fvOf(r, per - 1, pmt, pv, t);
    const i = before * r;
    return t ? i / (1 + r) : i;
  };
  /** f(x)=0 kökü: Newton, olmazsa aralık yarılama. */
  const solve = (f, guess) => {
    let x = guess;
    for (let i = 0; i < 60; i += 1) {
      const y = f(x);
      if (Math.abs(y) < 1e-9) return x;
      const step = 1e-6 * Math.max(1, Math.abs(x));
      const d = (f(x + step) - y) / step;
      if (!Number.isFinite(d) || d === 0) break;
      const next = x - y / d;
      if (!Number.isFinite(next) || next <= -1) break;
      if (Math.abs(next - x) < 1e-12) return next;
      x = next;
    }
    const points = [-0.99, -0.9, -0.5, -0.2, -0.05, 0, 0.01, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 100];
    for (let i = 1; i < points.length; i += 1) {
      let lo = points[i - 1]; let hi = points[i];
      let a = f(lo); const b = f(hi);
      if (!Number.isFinite(a) || !Number.isFinite(b) || a * b > 0) continue;
      for (let k = 0; k < 200; k += 1) {
        const mid = (lo + hi) / 2; const m = f(mid);
        if (Math.abs(m) < 1e-10) return mid;
        if (a * m <= 0) hi = mid; else { lo = mid; a = m; }
      }
      return (lo + hi) / 2;
    }
    throw ERR.num();
  };

  /* --------------------------------- tarih -------------------------------- */
  const WEEKENDS = { 1: [6, 0], 2: [0, 1], 3: [1, 2], 4: [2, 3], 5: [3, 4], 6: [4, 5], 7: [5, 6], 11: [0], 12: [1], 13: [2], 14: [3], 15: [4], 16: [5], 17: [6] };
  const weekendSet = (w) => {
    if (typeof w === "string" && /^[01]{7}$/.test(w)) return new Set([...w].map((c, i) => (c === "1" ? (i + 1) % 7 : -1)).filter((d) => d >= 0));
    const set = WEEKENDS[num(w, 1)];
    need(set, ERR.num);
    return new Set(set);
  };
  const weekday = (serial) => serialToDate(serial).getUTCDay();
  const holidays = (hol) => new Set(numbersOf(hol === undefined ? [] : [hol]).map(Math.floor));
  const days360 = (a, b, eu) => {
    const s = serialToDate(Math.floor(a)); const e = serialToDate(Math.floor(b));
    let d1 = s.getUTCDate(); let d2 = e.getUTCDate();
    if (d1 === 31) d1 = 30;
    if (d2 === 31 && (eu || d1 === 30)) d2 = 30;
    return (e.getUTCFullYear() - s.getUTCFullYear()) * 360 + (e.getUTCMonth() - s.getUTCMonth()) * 30 + d2 - d1;
  };
  const isoWeek = (serial) => {
    const d = serialToDate(Math.floor(serial));
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    return Math.ceil(((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  };

  /* --------------------------------- diziler -------------------------------- */
  const truthy = (v) => { if (isError(v)) throw v; return toBool(v); };
  const compareBy = (keys) => (a, b) => {
    for (const { at, dir } of keys) {
      const x = lookupKey(a[at]); const y = lookupKey(b[at]);
      // Boş hücreler yönden bağımsız sona gider.
      if (x === "" || y === "") { if (x !== y) return x === "" ? 1 : -1; continue; }
      const c = typeof x === "string" && typeof y === "string" ? x.localeCompare(y, "tr", { numeric: false }) : cmpKeys(x, y);
      if (c) return c * dir;
    }
    return 0;
  };
  const transpose = (rows) => rows[0].map((_, c) => rows.map((r) => r[c]));

  /* -------------------------------- alt toplam ------------------------------- */
  const AGG = {
    1: "AVERAGE", 2: "COUNT", 3: "COUNTA", 4: "MAX", 5: "MIN", 6: "PRODUCT", 7: "STDEV", 8: "STDEVP", 9: "SUM", 10: "VAR", 11: "VARP",
    12: "MEDIAN", 13: "MODE", 14: "LARGE", 15: "SMALL", 16: "PERCENTILE", 17: "QUARTILE",
  };
  /** Aralıktaki değerler; süzülen (istenirse gizlenen) satırlar ve iç içe ALTTOPLAM hücreleri atlanır. */
  const visibleValues = (nodes, ctx, { hidden, errors = true }) => {
    const out = [];
    for (const node of nodes) {
      const ref = ctx.refOf(node);
      const filtered = ctx.filteredRows(ref.si);
      const hid = hidden ? ctx.hiddenRows(ref.si) : null;
      ctx.eachCell(ref, (value, r, c, raw) => {
        if (filtered.has(r) || hid?.has(r)) return;
        if (typeof raw === "string" && /^=.*\b(ALTTOPLAM|SUBTOTAL|TOPLAMA|AGGREGATE)\s*\(/i.test(raw)) return;
        if (!errors && isError(value)) return;
        out.push(value);
      });
    }
    return arr([out]);
  };

  const opt = (args, i, ev) => (args[i] && args[i].k !== "empty" ? ev(args[i]) : undefined);

  const F = {
    /* ------------------------------ taşan diziler ------------------------------ */
    FILTER: {
      tr: "FİLTRE", cat: "Arama ve diziler", hint: "FİLTRE(A2:C50; B2:B50=\"Ankara\"; \"Yok\") — koşula uyan satırlar", args: ["dizi", "ekle", "[boşsa]"],
      fn: ([src, include, empty]) => {
        const rows = rowsOf(src);
        const inc = asArray(include);
        let out;
        if (inc.cols === 1 && inc.rows === rows.length) out = rows.filter((_, i) => truthy(inc.values[i]));
        else if (inc.rows === 1 && inc.cols === rows[0].length) { const keep = inc.values.map(truthy); out = keep.some(Boolean) ? rows.map((r) => r.filter((_, i) => keep[i])) : []; } else throw ERR.value();
        if (!out.length) { if (empty !== undefined) return empty; throw ERR.calc(); }
        return arr(out);
      },
    },
    SORT: {
      tr: "SIRALA", cat: "Arama ve diziler", hint: "SIRALA(A2:C50; 3; -1) — 3. sütuna göre büyükten küçüğe", args: ["dizi", "[sıralama_dizini]", "[sıralama_düzeni]", "[sütuna_göre]"],
      fn: ([src, index, order, byCol]) => {
        let rows = rowsOf(src);
        const across = byCol !== undefined && toBool(byCol);
        if (across) rows = transpose(rows);
        const at = vals(index === undefined ? 1 : index).map((v) => Math.floor(toNumber(v)) - 1);
        const dirs = vals(order === undefined ? 1 : order).map((v) => (toNumber(v) < 0 ? -1 : 1));
        need(at.every((i) => i >= 0 && i < rows[0].length));
        const out = [...rows].sort(compareBy(at.map((i, k) => ({ at: i, dir: dirs[k] ?? dirs[dirs.length - 1] }))));
        return arr(across ? transpose(out) : out);
      },
    },
    SORTBY: {
      tr: "SIRALAÖLÇÜT", cat: "Arama ve diziler", hint: "SIRALAÖLÇÜT(A2:A20; C2:C20; -1) — başka sütuna göre sıralar", args: ["dizi", "ölçüt_dizisi1", "[sıralama_düzeni1]", "…"],
      fn: ([src, ...rest]) => {
        const rows = rowsOf(src);
        const keys = [];
        for (let i = 0; i < rest.length; i += 2) {
          const list = vals(rest[i]);
          need(list.length === rows.length);
          keys.push({ list, dir: num(rest[i + 1], 1) < 0 ? -1 : 1 });
        }
        need(keys.length);
        const tagged = rows.map((r, i) => ({ r, k: keys.map((q) => q.list[i]) }));
        const cmp = compareBy(keys.map((q, i) => ({ at: i, dir: q.dir })));
        return arr(tagged.sort((a, b) => cmp(a.k, b.k)).map((t) => t.r));
      },
    },
    UNIQUE: {
      tr: "BENZERSİZ", cat: "Arama ve diziler", hint: "BENZERSİZ(B2:B50) — yinelenmeyen değerler", args: ["dizi", "[sütuna_göre]", "[tam_bir_kez]"],
      fn: ([src, byCol, once]) => {
        let rows = rowsOf(src);
        const across = byCol !== undefined && toBool(byCol);
        if (across) rows = transpose(rows);
        const count = new Map();
        const keyOf = (r) => r.map((v) => { const k = lookupKey(v); return `${typeof k}:${k}`; }).join("\u0001");
        rows.forEach((r) => count.set(keyOf(r), (count.get(keyOf(r)) || 0) + 1));
        const seen = new Set();
        const only = once !== undefined && toBool(once);
        const out = rows.filter((r) => { const k = keyOf(r); if (seen.has(k) || (only && count.get(k) > 1)) return false; seen.add(k); return true; });
        if (!out.length) throw ERR.calc();
        return arr(across ? transpose(out) : out);
      },
    },
    SEQUENCE: {
      tr: "SIRALI", cat: "Arama ve diziler", hint: "SIRALI(10; 1; 1; 1) — ardışık sayılar", args: ["satırlar", "[sütunlar]", "[başlangıç]", "[adım]"],
      fn: ([r, c, s, st]) => {
        const rows = Math.floor(num(r, 1)); const cols = Math.floor(num(c, 1));
        need(rows > 0 && cols > 0 && rows * cols <= 200000);
        const start = num(s, 1); const step = num(st, 1);
        return arr(Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (__, j) => start + (i * cols + j) * step)));
      },
    },
    RANDARRAY: {
      tr: "RASGDİZİ", cat: "Arama ve diziler", hint: "RASGDİZİ(5; 1; 1; 100; DOĞRU) — rastgele sayı dizisi", args: ["[satırlar]", "[sütunlar]", "[en_az]", "[en_çok]", "[tamsayı]"],
      fn: ([r, c, lo, hi, whole]) => {
        const rows = Math.floor(num(r, 1)); const cols = Math.floor(num(c, 1)); const a = num(lo, 0); const b = num(hi, 1);
        need(rows > 0 && cols > 0 && rows * cols <= 200000 && b >= a);
        const int = whole !== undefined && toBool(whole);
        return arr(Array.from({ length: rows }, () => Array.from({ length: cols }, () => (int ? Math.ceil(a) + Math.floor(Math.random() * (Math.floor(b) - Math.ceil(a) + 1)) : a + Math.random() * (b - a)))));
      },
    },
    TRANSPOSE: { tr: "DEVRİK_DÖNÜŞÜM", cat: "Arama ve diziler", hint: "DEVRİK_DÖNÜŞÜM(A1:D1) — satırı sütuna çevirir", args: ["dizi"], fn: ([src]) => arr(transpose(rowsOf(src))) },
    TEXTSPLIT: {
      tr: "METİNBÖL", cat: "Metin", hint: "METİNBÖL(A1; \",\") — metni hücrelere böler", args: ["metin", "sütun_sınırlayıcısı", "[satır_sınırlayıcısı]", "[boşları_yoksay]"],
      fn: ([x, colSep, rowSep, skip]) => {
        const cut = (t, sep) => { const list = vals(sep).map(toText).filter(Boolean); if (!list.length) return [t]; return t.split(new RegExp(list.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"))); };
        let rows = (rowSep === undefined ? [toText(x)] : cut(toText(x), rowSep)).map((r) => (colSep === undefined ? [r] : cut(r, colSep)));
        if (skip !== undefined && toBool(skip)) rows = rows.map((r) => r.filter(Boolean)).filter((r) => r.length);
        const w = Math.max(1, ...rows.map((r) => r.length));
        return arr(rows.map((r) => Array.from({ length: w }, (_, i) => (i < r.length ? r[i] : ERR.na()))));
      },
    },
    FREQUENCY: {
      tr: "SIKLIK", cat: "İstatistik", hint: "SIKLIK(A2:A50; C2:C5) — aralıklara düşen sayı adedi", args: ["veri_dizisi", "bölme_dizisi"],
      fn: ([data, bins]) => { const n = numbersOf([data]); const b = sorted(bins); return arr([...b.map((hi, i) => [n.filter((x) => x <= hi && (i === 0 || x > b[i - 1])).length]), [n.filter((x) => !b.length || x > b[b.length - 1]).length]]); },
    },

    /* ----------------------------- arama ve başvuru ----------------------------- */
    XMATCH: {
      tr: "ÇAPRAZEŞLEŞTİR", cat: "Arama ve diziler", hint: "ÇAPRAZEŞLEŞTİR(\"Ali\"; A2:A20) — değerin sırası", args: ["aranan_değer", "aranan_dizi", "[eşleştirme_modu]", "[arama_modu]"], lift: [0],
      fn: ([needle, list, mode, search]) => { const i = h.xIndex(needle, vals(list), num(mode, 0), num(search, 1)); if (i < 0) throw ERR.na(); return i + 1; },
    },
    LOOKUP: {
      tr: "ARA", cat: "Arama ve diziler", hint: "ARA(A1; D2:D9; E2:E9) — sıralı listede arar", args: ["aranan_değer", "aranan_vektör", "[sonuç_vektörü]"], lift: [0],
      fn: ([needle, look, result]) => {
        const t = asArray(look);
        const wide = t.cols > t.rows;
        const keys = t.rows === 1 || t.cols === 1 ? t.values : wide ? t.values.slice(0, t.cols) : rowsOf(t).map((r) => r[0]);
        const i = h.lookupIndex(needle, keys, 1);
        if (result !== undefined) return vals(result)[i] ?? "";
        if (t.rows === 1 || t.cols === 1) return t.values[i];
        return wide ? t.values[(t.rows - 1) * t.cols + i] : t.values[i * t.cols + t.cols - 1];
      },
    },
    ROW: { tr: "SATIR", cat: "Arama ve diziler", hint: "SATIR(A5) — satır numarası", args: ["[başvuru]"], lazy: true, fn: (args, ev, raw, ctx) => { if (!args[0]) return ctx.row + 1; const r = ctx.refOf(args[0]); return arr(Array.from({ length: r.r2 - r.r1 + 1 }, (_, i) => [r.r1 + i + 1])); } },
    COLUMN: { tr: "SÜTUN", cat: "Arama ve diziler", hint: "SÜTUN(C1) — sütun numarası", args: ["[başvuru]"], lazy: true, fn: (args, ev, raw, ctx) => { if (!args[0]) return ctx.col + 1; const r = ctx.refOf(args[0]); return arr([Array.from({ length: r.c2 - r.c1 + 1 }, (_, i) => r.c1 + i + 1)]); } },
    OFFSET: {
      tr: "KAYDIR", cat: "Arama ve diziler", hint: "KAYDIR(A1; 2; 1; 5; 1) — kaydırılmış aralık", args: ["başv", "satırlar", "sütunlar", "[yükseklik]", "[genişlik]"], lazy: true, isRef: true,
      ref: (args, ev, raw, ctx) => {
        const b = ctx.refOf(args[0]);
        const dr = Math.trunc(num(opt(args, 1, ev), 0)); const dc = Math.trunc(num(opt(args, 2, ev), 0));
        const hh = Math.trunc(num(opt(args, 3, ev), b.r2 - b.r1 + 1)); const ww = Math.trunc(num(opt(args, 4, ev), b.c2 - b.c1 + 1));
        const r1 = b.r1 + dr; const c1 = b.c1 + dc;
        need(r1 >= 0 && c1 >= 0 && hh > 0 && ww > 0, ERR.ref);
        return { si: b.si, r1, c1, r2: r1 + hh - 1, c2: c1 + ww - 1 };
      },
    },
    INDIRECT: { tr: "DOLAYLI", cat: "Arama ve diziler", hint: "DOLAYLI(\"B\" & 5) — yazıyla verilen başvuru", args: ["başv_metni"], lazy: true, isRef: true, ref: (args, ev, raw, ctx) => ctx.refFromText(toText(ev(args[0]))) },
    ADDRESS: {
      tr: "ADRES", cat: "Arama ve diziler", hint: "ADRES(2; 3) — $C$2", args: ["satır_num", "sütun_num", "[mutlak_num]", "[a1]", "[sayfa_metni]"], lift: [0, 1],
      fn: ([r, c, abs, , sheet]) => { const row = Math.floor(toNumber(r)); const col = Math.floor(toNumber(c)); need(row > 0 && col > 0); const k = num(abs, 1); return `${sheet !== undefined ? `${toText(sheet)}!` : ""}${k === 1 || k === 3 ? "$" : ""}${h.colName(col - 1)}${k === 1 || k === 2 ? "$" : ""}${row}`; },
    },
    AREAS: { tr: "ALANSAY", cat: "Arama ve diziler", hint: "ALANSAY(A1:B2)", args: ["başvuru"], fn: () => 1 },
    FORMULATEXT: { tr: "FORMÜLMETNİ", cat: "Arama ve diziler", hint: "FORMÜLMETNİ(A1) — hücredeki formülü yazı olarak verir", args: ["başvuru"], lazy: true, fn: (args, ev, raw, ctx) => { const r = ctx.refOf(args[0]); const t = ctx.rawAt(r.si, r.r1, r.c1); if (typeof t !== "string" || !t.startsWith("=")) throw ERR.na(); return t; } },
    HYPERLINK: { tr: "KÖPRÜ", cat: "Arama ve diziler", hint: "KÖPRÜ(\"https://elitlig.com\"; \"Site\") — bağlantı", args: ["bağ_konumu", "[yakın_ad]"], fn: ([url, name]) => (name === undefined ? toText(url) : name) },

    /* ------------------------------- mantıksal / bilgi ------------------------------- */
    LET: {
      tr: "LET", cat: "Mantıksal", hint: "LET(x; A1*2; x+1) — ara sonuca ad verir", args: ["ad1", "değer1", "…", "hesaplama"], lazy: true,
      fn: (args, ev, raw, ctx) => { need(args.length >= 3 && args.length % 2 === 1); const scope = {}; for (let i = 0; i + 1 < args.length; i += 2) { need(args[i].k === "name", ERR.name); const v = ctx.withScope(scope, () => raw(args[i + 1])); scope[args[i].v.toLocaleUpperCase("tr-TR")] = v; } return ctx.withScope(scope, () => raw(args[args.length - 1])); },
    },
    ISERR: { tr: "EHATA", cat: "Bilgi", hint: "EHATA(A1) — #YOK dışındaki hatalar", args: ["değer"], lazy: true, fn: (args, ev) => { try { const v = ev(args[0]); return isError(v) && v.code !== "#YOK"; } catch (e) { if (isError(e)) return e.code !== "#YOK"; throw e; } } },
    ISLOGICAL: { tr: "EMANTIKSALSA", cat: "Bilgi", hint: "EMANTIKSALSA(A1)", args: ["değer"], lift: "all", fn: ([x]) => typeof x === "boolean" },
    ISNONTEXT: { tr: "EMETİNDEĞİLSE", cat: "Bilgi", hint: "EMETİNDEĞİLSE(A1)", args: ["değer"], lift: "all", fn: ([x]) => !(typeof x === "string" && x !== "") },
    ISFORMULA: { tr: "EFORMÜLSE", cat: "Bilgi", hint: "EFORMÜLSE(A1)", args: ["başvuru"], lazy: true, fn: (args, ev, raw, ctx) => { const r = ctx.refOf(args[0]); const t = ctx.rawAt(r.si, r.r1, r.c1); return typeof t === "string" && t.startsWith("=") && t.length > 1; } },
    ISEVEN: { tr: "ÇİFTMİ", cat: "Bilgi", hint: "ÇİFTMİ(A1)", args: ["sayı"], lift: "all", fn: ([x]) => Math.trunc(toNumber(x)) % 2 === 0 },
    ISODD: { tr: "TEKMİ", cat: "Bilgi", hint: "TEKMİ(A1)", args: ["sayı"], lift: "all", fn: ([x]) => Math.abs(Math.trunc(toNumber(x)) % 2) === 1 },
    N: { tr: "S", cat: "Bilgi", hint: "S(A1) — sayıya çevirir, metin 0 olur", args: ["değer"], fn: ([x]) => { if (isError(x)) throw x; return typeof x === "string" ? 0 : toNumber(x); } },
    T: { tr: "M", cat: "Metin", hint: "M(A1) — yalnız metinse verir", args: ["değer"], fn: ([x]) => (typeof x === "string" ? x : "") },
    TYPE: { tr: "TÜR", cat: "Bilgi", hint: "TÜR(A1) — 1 sayı, 2 metin, 4 mantıksal, 16 hata", args: ["değer"], lazy: true, fn: (args, ev, raw) => { let v; try { v = raw(args[0]); } catch (e) { if (isError(e)) return 16; throw e; } if (v?.range && v.values.length > 1) return 64; if (v?.range) [v] = v.values; if (isError(v)) return 16; return typeof v === "string" ? 2 : typeof v === "boolean" ? 4 : 1; } },
    ERROR_TYPE: { tr: "HATA.TİPİ", alias: ["ERROR.TYPE"], cat: "Bilgi", hint: "HATA.TİPİ(A1)", args: ["hata_değeri"], lazy: true, fn: (args, ev) => { let v; try { v = ev(args[0]); } catch (e) { if (!isError(e)) throw e; v = e; } const at = ["#BOŞ!", "#BÖL/0!", "#DEĞER!", "#BAŞV!", "#AD?", "#SAYI!", "#YOK"].indexOf(isError(v) ? v.code : ""); if (at < 0) throw ERR.na(); return at + 1; } },

    /* ------------------------------ alt toplam ve sayma ------------------------------ */
    SUBTOTAL: {
      tr: "ALTTOPLAM", cat: "Matematik", hint: "ALTTOPLAM(9; C2:C50) — yalnız görünen satırların toplamı", args: ["işlev_sayısı", "başv1", "…"], lazy: true,
      fn: (args, ev, raw, ctx) => { const code = Math.floor(toNumber(ev(args[0]))); const name = AGG[code > 100 ? code - 100 : code]; need(name && (code % 100) <= 11 && args.length > 1); return ctx.call(name, [visibleValues(args.slice(1), ctx, { hidden: code > 100 })]); },
    },
    AGGREGATE: {
      tr: "TOPLAMA", cat: "Matematik", hint: "TOPLAMA(9; 6; C2:C50) — hataları atlayarak toplar", args: ["işlev_sayısı", "seçenekler", "başv1", "[k]"], lazy: true,
      fn: (args, ev, raw, ctx) => { const code = Math.floor(toNumber(ev(args[0]))); const o = Math.floor(num(opt(args, 1, ev), 0)); const name = AGG[code]; need(name && args.length > 2); const v = visibleValues(code > 13 ? [args[2]] : args.slice(2), ctx, { hidden: o === 1 || o === 3 || o === 5 || o === 7, errors: ![2, 3, 6, 7].includes(o) }); return ctx.call(name, code > 13 ? [v, ev(args[3])] : [v]); },
    },

    /* --------------------------------- matematik --------------------------------- */
    SUMSQ: { tr: "TOPKARE", cat: "Matematik", hint: "TOPKARE(A1:A5) — karelerin toplamı", fn: (a) => numbersOf(a).reduce((s, n) => s + n * n, 0) },
    QUOTIENT: { tr: "BÖLÜM", cat: "Matematik", hint: "BÖLÜM(17; 5) — bölmenin tam kısmı", args: ["pay", "payda"], lift: "all", fn: ([a, b]) => { const d = toNumber(b); need(d, ERR.div0); return Math.trunc(toNumber(a) / d); } },
    MROUND: { tr: "KYUVARLA", cat: "Matematik", hint: "KYUVARLA(A1; 5) — en yakın kata yuvarlar", args: ["sayı", "katsayı"], lift: "all", fn: ([x, m]) => { const k = toNumber(m); const n = toNumber(x); if (!k) return 0; need(n * k >= 0, ERR.num); return h.round(Math.round(h.round(n / k, 10)) * k, 10); } },
    EVEN: { tr: "ÇİFT", cat: "Matematik", hint: "ÇİFT(A1) — sonraki çift sayı", args: ["sayı"], lift: "all", fn: ([x]) => { const n = toNumber(x); return Math.sign(n) * Math.ceil(Math.abs(n) / 2) * 2 || 0; } },
    ODD: { tr: "TEK", cat: "Matematik", hint: "TEK(A1) — sonraki tek sayı", args: ["sayı"], lift: "all", fn: ([x]) => { const n = toNumber(x); const a = Math.max(1, Math.ceil(Math.abs(n))); return (n < 0 ? -1 : 1) * (a % 2 ? a : a + 1); } },
    GCD: { tr: "OBEB", cat: "Matematik", hint: "OBEB(24; 36) — ortak bölenlerin en büyüğü", fn: (a) => numbersOf(a).map((n) => Math.abs(Math.trunc(n))).reduce(function g(x, y) { return y ? g(y, x % y) : x; }, 0) },
    LCM: { tr: "OKEK", cat: "Matematik", hint: "OKEK(4; 6) — ortak katların en küçüğü", fn: (a) => { const g = (x, y) => (y ? g(y, x % y) : x); return numbersOf(a).map((n) => Math.abs(Math.trunc(n))).reduce((x, y) => (x && y ? (x * y) / g(x, y) : 0), 1); } },
    FACT: { tr: "ÇARPINIM", cat: "Matematik", hint: "ÇARPINIM(5) — 120", args: ["sayı"], lift: "all", fn: ([x]) => { const n = Math.floor(toNumber(x)); need(n >= 0 && n <= 170, ERR.num); let f = 1; for (let i = 2; i <= n; i += 1) f *= i; return f; } },
    COMBIN: { tr: "KOMBİNASYON", cat: "Matematik", hint: "KOMBİNASYON(8; 2) — kaç farklı eşleşme", args: ["sayı", "sayı_seçilen"], lift: "all", fn: ([a, b]) => { const n = Math.floor(toNumber(a)); const k = Math.floor(toNumber(b)); need(n >= 0 && k >= 0 && k <= n, ERR.num); let r = 1; for (let i = 1; i <= Math.min(k, n - k); i += 1) r = (r * (n - i + 1)) / i; return Math.round(r); } },
    PERMUT: { tr: "PERMÜTASYON", cat: "Matematik", hint: "PERMÜTASYON(8; 2)", args: ["sayı", "sayı_seçilen"], lift: "all", fn: ([a, b]) => { const n = Math.floor(toNumber(a)); const k = Math.floor(toNumber(b)); need(n >= 0 && k >= 0 && k <= n, ERR.num); let r = 1; for (let i = 0; i < k; i += 1) r *= n - i; return finite(r); } },
    EXP: { tr: "ÜS", cat: "Matematik", hint: "ÜS(1) — e üzeri", args: ["sayı"], lift: "all", fn: ([x]) => finite(Math.exp(toNumber(x))) },
    LN: { tr: "LN", cat: "Matematik", hint: "LN(A1) — doğal logaritma", args: ["sayı"], lift: "all", fn: ([x]) => { const n = toNumber(x); need(n > 0, ERR.num); return Math.log(n); } },
    LOG: { tr: "LOG", cat: "Matematik", hint: "LOG(100; 10)", args: ["sayı", "[taban]"], lift: "all", fn: ([x, b]) => { const n = toNumber(x); const k = num(b, 10); need(n > 0 && k > 0, ERR.num); need(k !== 1, ERR.div0); return h.round(Math.log(n) / Math.log(k), 13); } },
    LOG10: { tr: "LOG10", cat: "Matematik", hint: "LOG10(1000)", args: ["sayı"], lift: "all", fn: ([x]) => { const n = toNumber(x); need(n > 0, ERR.num); return Math.log10(n); } },
    SIN: { tr: "SİN", cat: "Matematik", hint: "SİN(RADYAN(30))", args: ["sayı"], lift: "all", fn: ([x]) => Math.sin(toNumber(x)) },
    COS: { tr: "COS", cat: "Matematik", hint: "COS(RADYAN(60))", args: ["sayı"], lift: "all", fn: ([x]) => Math.cos(toNumber(x)) },
    TAN: { tr: "TAN", cat: "Matematik", hint: "TAN(RADYAN(45))", args: ["sayı"], lift: "all", fn: ([x]) => Math.tan(toNumber(x)) },
    ASIN: { tr: "ASİN", cat: "Matematik", hint: "ASİN(0,5)", args: ["sayı"], lift: "all", fn: ([x]) => finite(Math.asin(toNumber(x))) },
    ACOS: { tr: "ACOS", cat: "Matematik", hint: "ACOS(0,5)", args: ["sayı"], lift: "all", fn: ([x]) => finite(Math.acos(toNumber(x))) },
    ATAN: { tr: "ATAN", cat: "Matematik", hint: "ATAN(1)", args: ["sayı"], lift: "all", fn: ([x]) => Math.atan(toNumber(x)) },
    ATAN2: { tr: "ATAN2", cat: "Matematik", hint: "ATAN2(1; 1)", args: ["x_sayısı", "y_sayısı"], lift: "all", fn: ([x, y]) => Math.atan2(toNumber(y), toNumber(x)) },
    RADIANS: { tr: "RADYAN", cat: "Matematik", hint: "RADYAN(180)", args: ["açı"], lift: "all", fn: ([x]) => (toNumber(x) * Math.PI) / 180 },
    DEGREES: { tr: "DERECE", cat: "Matematik", hint: "DERECE(Pİ())", args: ["açı"], lift: "all", fn: ([x]) => (toNumber(x) * 180) / Math.PI },

    /* --------------------------------- istatistik --------------------------------- */
    AVERAGEA: { tr: "ORTALAMAA", cat: "İstatistik", hint: "ORTALAMAA(A1:A9) — metin 0 sayılır", fn: (a) => { const n = flat(a).filter((v) => v != null && v !== "").map((v) => { if (isError(v)) throw v; return typeof v === "string" ? 0 : toNumber(v); }); need(n.length, ERR.div0); return mean(n); } },
    STDEVP: { tr: "STDSAPMAS", alias: ["STDEV.P", "STDSAPMA.P"], cat: "İstatistik", hint: "STDSAPMAS(A1:A20) — tüm kitlenin standart sapması", fn: (a) => { const n = numbersOf(a); need(n.length, ERR.div0); const m = mean(n); return Math.sqrt(n.reduce((s, x) => s + (x - m) ** 2, 0) / n.length); } },
    VARP: { tr: "VARS", alias: ["VAR.P"], cat: "İstatistik", hint: "VARS(A1:A20) — tüm kitlenin varyansı", fn: (a) => { const n = numbersOf(a); need(n.length, ERR.div0); const m = mean(n); return n.reduce((s, x) => s + (x - m) ** 2, 0) / n.length; } },
    AVEDEV: { tr: "ORTSAP", cat: "İstatistik", hint: "ORTSAP(A1:A20) — ortalama sapma", fn: (a) => { const n = numbersOf(a); need(n.length, ERR.num); const m = mean(n); return mean(n.map((x) => Math.abs(x - m))); } },
    GEOMEAN: { tr: "GEOORT", cat: "İstatistik", hint: "GEOORT(A1:A9) — geometrik ortalama", fn: (a) => { const n = numbersOf(a); need(n.length && n.every((x) => x > 0), ERR.num); return Math.exp(mean(n.map(Math.log))); } },
    HARMEAN: { tr: "HARORT", cat: "İstatistik", hint: "HARORT(A1:A9) — harmonik ortalama", fn: (a) => { const n = numbersOf(a); need(n.length && n.every((x) => x > 0), ERR.num); return n.length / n.reduce((s, x) => s + 1 / x, 0); } },
    TRIMMEAN: { tr: "KIRPORTALAMA", cat: "İstatistik", hint: "KIRPORTALAMA(A1:A20; 0,2) — uçları atarak ortalama", args: ["dizi", "yüzde"], fn: ([a, p]) => { const n = sorted(a); const k = toNumber(p); need(n.length && k >= 0 && k < 1, ERR.num); const cut = Math.floor((n.length * k) / 2 + 1e-9); return mean(n.slice(cut, n.length - cut)); } },
    PERCENTILE: { tr: "YÜZDEBİRLİK", alias: ["PERCENTILE.INC", "YÜZDEBİRLİK.DHL"], cat: "İstatistik", hint: "YÜZDEBİRLİK(A2:A50; 0,9) — %90'ın altında kaldığı değer", args: ["dizi", "k"], lift: [1], fn: ([a, k]) => percentile(sorted(a), toNumber(k)) },
    QUARTILE: { tr: "DÖRTTEBİRLİK", alias: ["QUARTILE.INC", "DÖRTTEBİRLİK.DHL"], cat: "İstatistik", hint: "DÖRTTEBİRLİK(A2:A50; 1)", args: ["dizi", "dörttebir"], lift: [1], fn: ([a, q]) => { const k = Math.floor(toNumber(q)); need(k >= 0 && k <= 4, ERR.num); return percentile(sorted(a), k / 4); } },
    PERCENTRANK: { tr: "YÜZDERANK", alias: ["PERCENTRANK.INC", "YÜZDERANK.DHL"], cat: "İstatistik", hint: "YÜZDERANK(A2:A50; A5) — yüzde olarak sırası", args: ["dizi", "x", "[anlam]"], lift: [1], fn: ([a, x, sig]) => { const n = sorted(a); const v = toNumber(x); need(n.length && v >= n[0] && v <= n[n.length - 1], ERR.na); const i = n.indexOf(v); let p; if (i >= 0) p = n.length === 1 ? 1 : i / (n.length - 1); else { const j = n.findIndex((q) => q > v); p = (j - 1 + (v - n[j - 1]) / (n[j] - n[j - 1])) / (n.length - 1); } const f = 10 ** num(sig, 3); return Math.floor(p * f + 1e-9) / f; } },
    CORREL: { tr: "KORELASYON", alias: ["PEARSON"], cat: "İstatistik", hint: "KORELASYON(B2:B20; C2:C20) — −1 ile 1 arası ilişki", args: ["dizi1", "dizi2"], fn: ([a, b]) => { const r = regress(b, a); need(r.sxx && r.syy, ERR.div0); return r.sxy / Math.sqrt(r.sxx * r.syy); } },
    RSQ: { tr: "RKARE", cat: "İstatistik", hint: "RKARE(C2:C20; B2:B20)", args: ["bilinen_y'ler", "bilinen_x'ler"], fn: ([y, x]) => { const r = regress(y, x); need(r.sxx && r.syy, ERR.div0); return r.sxy ** 2 / (r.sxx * r.syy); } },
    COVARIANCE_P: { tr: "KOVARYANS", alias: ["COVAR", "COVARIANCE.P", "KOVARYANS.P"], cat: "İstatistik", hint: "KOVARYANS(B2:B20; C2:C20)", args: ["dizi1", "dizi2"], fn: ([a, b]) => { const r = regress(b, a); return r.sxy / r.n; } },
    SLOPE: { tr: "EĞİM", cat: "İstatistik", hint: "EĞİM(C2:C20; B2:B20) — eğilim çizgisinin eğimi", args: ["bilinen_y'ler", "bilinen_x'ler"], fn: ([y, x]) => { const r = regress(y, x); need(r.sxx, ERR.div0); return r.sxy / r.sxx; } },
    INTERCEPT: { tr: "KESMENOKTASI", cat: "İstatistik", hint: "KESMENOKTASI(C2:C20; B2:B20)", args: ["bilinen_y'ler", "bilinen_x'ler"], fn: ([y, x]) => { const r = regress(y, x); need(r.sxx, ERR.div0); return r.my - (r.sxy / r.sxx) * r.mx; } },
    FORECAST: { tr: "TAHMİN", alias: ["FORECAST.LINEAR", "TAHMİN.DOĞRUSAL"], cat: "İstatistik", hint: "TAHMİN(13; C2:C13; B2:B13) — eğilime göre tahmin", args: ["x", "bilinen_y'ler", "bilinen_x'ler"], lift: [0], fn: ([v, y, x]) => { const r = regress(y, x); need(r.sxx, ERR.div0); return r.my + (r.sxy / r.sxx) * (toNumber(v) - r.mx); } },

    /* ----------------------------------- metin ----------------------------------- */
    CHAR: { tr: "DAMGA", alias: ["UNICHAR", "UNICODEKARAKTERİ"], cat: "Metin", hint: "DAMGA(10) — koda karşılık gelen karakter", args: ["sayı"], lift: "all", fn: ([x]) => { const n = Math.floor(toNumber(x)); need(n > 0 && n <= 0x10ffff); return String.fromCodePoint(n); } },
    CODE: { tr: "KOD", alias: ["UNICODE"], cat: "Metin", hint: "KOD(\"A\") — 65", args: ["metin"], lift: "all", fn: ([x]) => { const t = toText(x); need(t); return t.codePointAt(0); } },
    CLEAN: { tr: "TEMİZ", cat: "Metin", hint: "TEMİZ(A1) — görünmeyen karakterleri siler", args: ["metin"], lift: "all", fn: ([x]) => [...toText(x)].filter((ch) => ch.charCodeAt(0) >= 32).join("") },
    FIXED: { tr: "SAYIDÜZENLE", cat: "Metin", hint: "SAYIDÜZENLE(1234,5; 2) — biçimli metin", args: ["sayı", "[ondalıklar]", "[virgül_yok]"], lift: "all", fn: ([x, d, no]) => { const k = num(d, 2); return h.round(toNumber(x), k).toLocaleString("tr-TR", { minimumFractionDigits: Math.max(0, k), maximumFractionDigits: Math.max(0, k), useGrouping: !(no !== undefined && toBool(no)) }); } },
    DOLLAR: { tr: "LİRA", cat: "Metin", hint: "LİRA(1250) — 1.250,00 ₺", args: ["sayı", "[ondalıklar]"], lift: "all", fn: ([x, d]) => `${h.round(toNumber(x), num(d, 2)).toLocaleString("tr-TR", { minimumFractionDigits: Math.max(0, num(d, 2)), maximumFractionDigits: Math.max(0, num(d, 2)) })} ₺` },
    NUMBERVALUE: { tr: "SAYIDEĞERİ", cat: "Metin", hint: "SAYIDEĞERİ(\"1.250,5\"; \",\"; \".\")", args: ["metin", "[ondalık_ayırıcı]", "[grup_ayırıcı]"], lift: "all", fn: ([x, dec, grp]) => { const ds = dec === undefined ? "," : toText(dec)[0]; const gs = grp === undefined ? "." : toText(grp)[0]; let t = toText(x).replace(/\s/g, ""); if (!t) return 0; const pct = (t.match(/%/g) || []).length; t = t.replace(/%/g, "").split(gs).join("").replace(ds, "."); const n = Number(t); need(t !== "" && Number.isFinite(n)); return n / 100 ** pct; } },
    TEXTBEFORE: { tr: "ÖNCEKİMETİN", cat: "Metin", hint: "ÖNCEKİMETİN(A1; \" \") — ayraçtan önceki bölüm", args: ["metin", "sınırlayıcı", "[örnek_sayısı]"], lift: "all", fn: ([x, sep, k]) => cutText(toText(x), toText(sep), num(k, 1))[0] },
    TEXTAFTER: { tr: "SONRAKİMETİN", cat: "Metin", hint: "SONRAKİMETİN(A1; \" \") — ayraçtan sonraki bölüm", args: ["metin", "sınırlayıcı", "[örnek_sayısı]"], lift: "all", fn: ([x, sep, k]) => cutText(toText(x), toText(sep), num(k, 1))[1] },
    ROMAN: { tr: "ROMEN", cat: "Metin", hint: "ROMEN(14) — XIV", args: ["sayı"], lift: "all", fn: ([x]) => { let n = Math.floor(toNumber(x)); need(n >= 0 && n < 4000); let out = ""; for (const [v, s] of [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]]) while (n >= v) { out += s; n -= v; } return out; } },

    /* -------------------------------- tarih ve saat -------------------------------- */
    DATEVALUE: { tr: "TARİHSAYISI", cat: "Tarih ve saat", hint: "TARİHSAYISI(\"31.12.2026\")", args: ["tarih_metni"], lift: "all", fn: ([x]) => { const v = typeof x === "string" ? parseLiteral(x) : x; need(v && typeof v === "object" && "date" in v); return Math.floor(v.date); } },
    TIMEVALUE: { tr: "ZAMANSAYISI", cat: "Tarih ve saat", hint: "ZAMANSAYISI(\"14:30\")", args: ["zaman_metni"], lift: "all", fn: ([x]) => { const m = /(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(toText(x)); need(m); return (Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] || 0)) / 86400; } },
    WEEKNUM: { tr: "HAFTASAY", cat: "Tarih ve saat", hint: "HAFTASAY(A1; 2) — yılın kaçıncı haftası", args: ["seri_no", "[döndür_tür]"], lift: "all", fn: ([x, t]) => { const s = Math.floor(toNumber(x)); const type = num(t, 1); if (type === 21) return isoWeek(s); const first = type === 1 || type === 17 ? 0 : type === 2 || type === 11 ? 1 : type - 10; const jan1 = utc(serialToDate(s).getUTCFullYear(), 0, 1); return Math.floor((s - jan1 + ((weekday(jan1) - first + 7) % 7)) / 7) + 1; } },
    ISOWEEKNUM: { tr: "ISOHAFTASAY", cat: "Tarih ve saat", hint: "ISOHAFTASAY(A1) — Türkiye'de kullanılan hafta numarası", args: ["tarih"], lift: "all", fn: ([x]) => isoWeek(toNumber(x)) },
    DAYS360: { tr: "GÜN360", cat: "Tarih ve saat", hint: "GÜN360(A1; B1) — 360 günlük yıla göre gün", args: ["başlangıç_tarihi", "bitiş_tarihi", "[yöntem]"], lift: "all", fn: ([a, b, m]) => days360(toNumber(a), toNumber(b), m !== undefined && toBool(m)) },
    YEARFRAC: { tr: "YILORAN", cat: "Tarih ve saat", hint: "YILORAN(A1; B1; 1) — yıl olarak fark (yaş)", args: ["başlangıç_tarihi", "bitiş_tarihi", "[temel]"], lift: "all", fn: ([a, b, basis]) => {
      let s = Math.floor(toNumber(a)); let e = Math.floor(toNumber(b)); if (s > e) [s, e] = [e, s];
      const k = num(basis, 0);
      if (k === 0 || k === 4) return days360(s, e, k === 4) / 360;
      if (k === 2) return (e - s) / 360;
      if (k === 3) return (e - s) / 365;
      need(k === 1, ERR.num);
      const y1 = serialToDate(s).getUTCFullYear(); const y2 = serialToDate(e).getUTCFullYear();
      const avg = (utc(y2 + 1, 0, 1) - utc(y1, 0, 1)) / (y2 - y1 + 1);
      return (e - s) / avg;
    } },
    NETWORKDAYS_INTL: { tr: "TAMİŞGÜNÜ.ULUSL", alias: ["NETWORKDAYS.INTL"], cat: "Tarih ve saat", hint: "TAMİŞGÜNÜ.ULUSL(A1; B1; 11) — hafta sonu yalnız Pazar", args: ["başlangıç_tarihi", "bitiş_tarihi", "[hafta_sonu]", "[tatil_günleri]"], fn: ([a, b, w, hol]) => { let s = Math.floor(toNumber(a)); let e = Math.floor(toNumber(b)); const sign = e < s ? -1 : 1; if (sign < 0) [s, e] = [e, s]; need(e - s < 400000, ERR.num); const off = weekendSet(w); const hs = holidays(hol); let n = 0; for (let d = s; d <= e; d += 1) if (!off.has(weekday(d)) && !hs.has(d)) n += 1; return n * sign; } },
    WORKDAY_INTL: { tr: "İŞGÜNÜ.ULUSL", alias: ["WORKDAY.INTL"], cat: "Tarih ve saat", hint: "İŞGÜNÜ.ULUSL(A1; 10; 11)", args: ["başlangıç_tarihi", "gün_sayısı", "[hafta_sonu]", "[tatil_günleri]"], fn: ([a, k, w, hol]) => { let d = Math.floor(toNumber(a)); let n = Math.trunc(toNumber(k)); need(Math.abs(n) < 200000, ERR.num); const off = weekendSet(w); need(off.size < 7); const hs = holidays(hol); const step = n < 0 ? -1 : 1; while (n) { d += step; if (!off.has(weekday(d)) && !hs.has(d)) n -= step; } return date(d); } },

    /* ----------------------------------- finans ----------------------------------- */
    PMT: { tr: "DEVRESEL_ÖDEME", cat: "Finans", hint: "DEVRESEL_ÖDEME(%3/12; 12; 10000) — taksit tutarı", args: ["oran", "taksit_sayısı", "bd", "[gd]", "[tür]"], lift: "all", fn: ([r, n, pv, fv, t]) => finite(pmtOf(toNumber(r), toNumber(n), toNumber(pv), num(fv, 0), num(t, 0) ? 1 : 0)) },
    IPMT: { tr: "FAİZTUTARI", cat: "Finans", hint: "FAİZTUTARI(%3; 1; 12; 10000) — taksidin faiz bölümü", args: ["oran", "dönem", "dönem_sayısı", "bd", "[gd]", "[tür]"], lift: "all", fn: ([r, p, n, pv, fv, t]) => { need(toNumber(p) >= 1 && toNumber(p) <= toNumber(n), ERR.num); return finite(ipmtOf(toNumber(r), toNumber(p), toNumber(n), toNumber(pv), num(fv, 0), num(t, 0) ? 1 : 0)); } },
    PPMT: { tr: "ANA_PARA_ÖDEMESİ", cat: "Finans", hint: "ANA_PARA_ÖDEMESİ(%3; 1; 12; 10000) — taksidin ana para bölümü", args: ["oran", "dönem", "dönem_sayısı", "bd", "[gd]", "[tür]"], lift: "all", fn: ([r, p, n, pv, fv, t]) => { need(toNumber(p) >= 1 && toNumber(p) <= toNumber(n), ERR.num); const a = [toNumber(r), toNumber(n), toNumber(pv), num(fv, 0), num(t, 0) ? 1 : 0]; return finite(pmtOf(...a) - ipmtOf(a[0], toNumber(p), a[1], a[2], a[3], a[4])); } },
    FV: { tr: "GD", cat: "Finans", hint: "GD(%2; 12; -500; 0) — birikimin gelecekteki değeri", args: ["oran", "dönem_sayısı", "devresel_ödeme", "[bd]", "[tür]"], lift: "all", fn: ([r, n, p, pv, t]) => finite(fvOf(toNumber(r), toNumber(n), num(p, 0), num(pv, 0), num(t, 0) ? 1 : 0)) },
    PV: { tr: "BD", cat: "Finans", hint: "BD(%2; 12; -500) — bugünkü değer", args: ["oran", "dönem_sayısı", "devresel_ödeme", "[gd]", "[tür]"], lift: "all", fn: ([rr, nn, pp, fv, tt]) => { const r = toNumber(rr); const n = toNumber(nn); const p = num(pp, 0); const f = num(fv, 0); const t = num(tt, 0) ? 1 : 0; return finite(r === 0 ? -(f + p * n) : -(f + p * (1 + r * t) * (((1 + r) ** n - 1) / r)) / (1 + r) ** n); } },
    NPER: { tr: "TAKSİT_SAYISI", cat: "Finans", hint: "TAKSİT_SAYISI(%2; -500; 5000) — kaç dönemde biter", args: ["oran", "devresel_ödeme", "bd", "[gd]", "[tür]"], lift: "all", fn: ([rr, pp, pv, fv, tt]) => { const r = toNumber(rr); const p = toNumber(pp); const v = toNumber(pv); const f = num(fv, 0); const t = num(tt, 0) ? 1 : 0; if (!r) { need(p, ERR.num); return -(v + f) / p; } const k = p * (1 + r * t); return finite(Math.log((k - f * r) / (k + v * r)) / Math.log(1 + r)); } },
    RATE: { tr: "FAİZ_ORANI", cat: "Finans", hint: "FAİZ_ORANI(12; -1000; 10000) — dönem faizi", args: ["dönem_sayısı", "devresel_ödeme", "bd", "[gd]", "[tür]", "[tahmin]"], lift: "all", fn: ([nn, pp, pv, fv, tt, g]) => { const n = toNumber(nn); const p = num(pp, 0); const v = toNumber(pv); const f = num(fv, 0); const t = num(tt, 0) ? 1 : 0; return solve((r) => fvOf(Math.abs(r) < 1e-11 ? 0 : r, n, p, v, t) - f, num(g, 0.1)); } },
    NPV: { tr: "NBD", cat: "Finans", hint: "NBD(%10; B2:B6) — net bugünkü değer", args: ["oran", "değer1", "…"], fn: ([r, ...v]) => { const k = 1 + toNumber(r); need(k, ERR.div0); return finite(numbersOf(v).reduce((s, x, i) => s + x / k ** (i + 1), 0)); } },
    IRR: { tr: "İÇ_VERİM_ORANI", cat: "Finans", hint: "İÇ_VERİM_ORANI(B2:B8) — yatırımın getiri oranı", args: ["değerler", "[tahmin]"], fn: ([v, g]) => { const n = numbersOf([v]); need(n.some((x) => x > 0) && n.some((x) => x < 0), ERR.num); return solve((r) => n.reduce((s, x, i) => s + x / (1 + r) ** i, 0), num(g, 0.1)); } },
    XNPV: { tr: "ANBD", cat: "Finans", hint: "ANBD(%10; B2:B6; A2:A6) — tarihli net bugünkü değer", args: ["oran", "değerler", "tarihler"], fn: ([r, v, d]) => { const p = pairs(v, d); need(p.length, ERR.num); const k = 1 + toNumber(r); need(k > 0, ERR.num); return p.reduce((s, [x, t]) => s + x / k ** ((t - p[0][1]) / 365), 0); } },
    XIRR: { tr: "AİÇVERİMORANI", cat: "Finans", hint: "AİÇVERİMORANI(B2:B6; A2:A6)", args: ["değerler", "tarihler", "[tahmin]"], fn: ([v, d, g]) => { const p = pairs(v, d); need(p.some(([x]) => x > 0) && p.some(([x]) => x < 0), ERR.num); return solve((r) => p.reduce((s, [x, t]) => s + x / (1 + r) ** ((t - p[0][1]) / 365), 0), num(g, 0.1)); } },
    EFFECT: { tr: "ETKİN", cat: "Finans", hint: "ETKİN(%36; 12) — yıllık etkin faiz", args: ["nominal_oran", "dönem_sayısı"], lift: "all", fn: ([r, n]) => { const k = Math.floor(toNumber(n)); need(toNumber(r) > 0 && k >= 1, ERR.num); return (1 + toNumber(r) / k) ** k - 1; } },
    NOMINAL: { tr: "NOMİNAL", cat: "Finans", hint: "NOMİNAL(%42; 12)", args: ["etkin_oran", "dönem_sayısı"], lift: "all", fn: ([r, n]) => { const k = Math.floor(toNumber(n)); need(toNumber(r) > 0 && k >= 1, ERR.num); return ((1 + toNumber(r)) ** (1 / k) - 1) * k; } },
    SLN: { tr: "DA", cat: "Finans", hint: "DA(12000; 2000; 5) — yıllık amortisman", args: ["maliyet", "hurda", "ömür"], lift: "all", fn: ([c, s, l]) => { need(toNumber(l), ERR.div0); return (toNumber(c) - toNumber(s)) / toNumber(l); } },
  };

  function cutText(t, sep, k) {
    need(sep);
    if (k > 0) { let at = -1; for (let i = 0; i < k; i += 1) { at = t.indexOf(sep, at + 1); if (at < 0) throw ERR.na(); } return [t.slice(0, at), t.slice(at + sep.length)]; }
    need(k < 0);
    let at = t.length; for (let i = 0; i < -k; i += 1) { at = at > 0 ? t.lastIndexOf(sep, at - 1) : -1; if (at < 0) throw ERR.na(); }
    return [t.slice(0, at), t.slice(at + sep.length)];
  }
  return F;
}
