// @vitest-environment jsdom
import { workbookToXlsx } from "../src/lib/sheets/xlsxExport";
import { xlsxToWorkbook } from "../src/lib/sheets/xlsxImport";
import { addr, createEvaluator } from "../src/lib/sheets/sheetEngine";
import { applyBorders, blankSheet, clearRange, copyBlock, mergeWorkbooks, pasteBlock, removeName, renameSheet, setFilterCrit, setName, shiftAxis, sortRange, splitColumn, splitText, writeCells } from "../src/lib/sheets/sheetOps";
import { createBookEvaluator, createCfEvaluator, describeRule, filterColors, filteredRows, isValidEntry, parseRange, validationItems } from "../src/lib/sheets/sheetModel";
import { chartData, niceScale } from "../src/lib/sheets/sheetCharts";
import { buildPivot, writePivot } from "../src/lib/sheets/sheetPivot";
import { TEMPLATES } from "../src/lib/sheets/sheetTemplates";
import { isError } from "../src/lib/sheets/sheetEngine";

const mk = (cells, extra = {}, name = "Sayfa1") => ({ sheets: [{ ...blankSheet(name), rows: 100, cols: 20, cells: Object.fromEntries(Object.entries(cells).map(([k, v]) => [k, typeof v === "object" ? v : { v: String(v) }])), ...extra }] });
const DATA = { A1: "Ad", B1: "İl", C1: "Tutar", D1: "Tarih", A2: "Ali", B2: "Ankara", C2: 100, D2: "05.01.2026", A3: "Can", B3: "İzmir", C3: 50, D3: "20.01.2026", A4: "Ece", B4: "Ankara", C4: 70, D4: "03.02.2026" };

test("not ve köprü: yazma, sıralama, kopyalama, satır ekleme ve silmede hücreyle taşınır", () => {
  let b = mk(DATA);
  b = writeCells(b, 0, { A2: { n: "Kaptan", h: "https://elitlig.com" } });
  expect(b.sheets[0].cells.A2).toEqual({ v: "Ali", n: "Kaptan", h: "https://elitlig.com" });
  const ev = createEvaluator(b);
  const sorted = sortRange(b, 0, parseRange("A1:D4"), 2, true, (k) => ev.value(0, k), { header: true });
  expect(sorted.sheets[0].cells.A4.n).toBe("Kaptan");
  const pasted = pasteBlock(b, 0, parseRange("F2"), copyBlock(b.sheets[0], parseRange("A2")));
  expect(pasted.sheets[0].cells.F2.h).toBe("https://elitlig.com");
  expect(shiftAxis(b, 0, "row", 0, 1).sheets[0].cells.A3.n).toBe("Kaptan");
  expect(clearRange(b, 0, parseRange("A2")).sheets[0].cells.A2).toEqual({ v: "", n: "Kaptan" });
});

test("özel yapıştır: işlem, boşları atla, kenarlıksız, değer ve biçim", () => {
  let b = mk({ A1: 10, A2: "", A3: "=A1*2", C1: 5, C2: 7, C3: "=C1" });
  b = applyBorders(b, 0, parseRange("A1"), "all");
  const block = copyBlock(b.sheets[0], parseRange("A1:A3"), (r, c) => createEvaluator(b).value(0, addr(c, r)));
  const added = pasteBlock(b, 0, parseRange("C1:C3"), block, { op: "add" }).sheets[0].cells;
  expect([added.C1.v, added.C2.v, added.C3.v]).toEqual(["15", "7", "=(C1)+20"]);
  expect(pasteBlock(b, 0, parseRange("C1:C3"), block, { skipBlanks: true }).sheets[0].cells.C2.v).toBe("7");
  expect(pasteBlock(b, 0, parseRange("E1"), block, { mode: "noBorders" }).sheets[0].cells.E1.s).toBeUndefined();
  expect(pasteBlock(b, 0, parseRange("E1"), block, { mode: "valuesFormats" }).sheets[0].cells.E3.v).toBe("20");
});

test("adlar: ekleme, yeniden adlandırma formülü günceller, satır eklenince kayar, sayfa adı değişince izler", () => {
  let b = setName(mk({ A1: 1, A2: 2, C1: "=TOPLA(veri)" }), { name: "veri", ref: "Sayfa1!$A$1:$A$2" });
  expect(createEvaluator(b).value(0, "C1")).toBe(3);
  b = setName(b, { name: "liste", ref: "Sayfa1!$A$1:$A$2" }, "veri");
  expect(b.sheets[0].cells.C1.v).toBe("=TOPLA(liste)");
  b = shiftAxis(b, 0, "row", 1, 1);
  expect(b.names[0].ref).toBe("Sayfa1!$A$1:$A$3");
  b = renameSheet(b, 0, "Ay Listesi");
  expect(b.names[0].ref).toBe("'Ay Listesi'!$A$1:$A$3");
  expect(createEvaluator(b).value(0, "C1")).toBe(3);
  expect(removeName(b, "liste").names).toBeUndefined();
});

test("eşzamanlı düzenleme: grafik, not ve adlar kaybolmaz", () => {
  const base = mk(DATA);
  const mine = setName(writeCells(base, 0, { A2: { v: "Ali", n: "not" } }), { name: "a", ref: "Sayfa1!$A$1" });
  const theirs = { ...setName(base, { name: "b", ref: "Sayfa1!$B$1" }), sheets: [{ ...base.sheets[0], charts: [{ id: "g1", ref: "A1:C4" }] }] };
  const m = mergeWorkbooks(base, mine, theirs);
  expect(m.names.map((n) => n.name).sort()).toEqual(["a", "b"]);
  expect(m.sheets[0].charts).toHaveLength(1);
  expect(m.sheets[0].cells.A2.n).toBe("not");
});

test("metni sütunlara böl", () => {
  expect(splitText("a;\"b;c\";d", ";")).toEqual(["a", "b;c", "d"]);
  const r = splitColumn(mk({ A1: "Ali Yılmaz", A2: "Can Demir", B1: "x" }), 0, parseRange("A1:A2"), " ");
  expect(r.cols).toBe(2);
  expect(r.overwrites).toBe(1);
  expect(r.book.sheets[0].cells.B2.v).toBe("Demir");
});

test("doğrulama: sayı, tarih, uzunluk, onay kutusu, formül, başka sayfadaki liste", () => {
  const b = { sheets: [...mk(DATA).sheets, ...mk({ A1: "Yıldız", A2: "Kartal" }, {}, "Takımlar").sheets] };
  const sheet = b.sheets[0];
  const ok = (rule, text, o) => isValidEntry({ ref: "A1:A9", strict: true, ...rule }, sheet, () => null, text, o);
  expect([ok({ type: "number", op: "between", a: "1", b: "10" }, "5,5"), ok({ type: "whole", op: "ge", a: "0" }, "5,5"), ok({ type: "number", op: "gt", a: "3" }, "abc")]).toEqual([true, false, false]);
  expect([ok({ type: "date", op: "ge", a: "01.01.2026" }, "05.02.2026"), ok({ type: "date", op: "ge", a: "01.01.2026" }, "05.02.2025"), ok({ type: "length", op: "le", a: "3" }, "uzun")]).toEqual([true, false, false]);
  expect([ok({ type: "checkbox" }, "DOĞRU"), ok({ type: "checkbox" }, "evet")]).toEqual([true, false]);
  const ev = createBookEvaluator(b);
  const evalRange = (s) => { const v = ev.evaluate(`=${s.replace(/^=/, "")}`, 0); return v.range ? v.values : [v]; };
  expect(validationItems({ type: "list", source: "=Takımlar!$A$1:$A$2" }, sheet, () => null, evalRange)).toEqual(["Yıldız", "Kartal"]);
  expect(describeRule({ type: "number", op: "between", a: "1", b: "5" })).toBe("Sayı 1 ile 5 arasında olmalı.");
});

test("süzgeç: renge göre; ALTTOPLAM yalnız görünen satırları toplar", () => {
  let b = mk({ ...DATA, B2: { v: "Ankara", s: { bg: "#ffff00" } }, F1: "=ALTTOPLAM(9; C2:C4)" }, { filter: { ref: "A1:D4", crit: {} } });
  expect(createBookEvaluator(b).value(0, "F1")).toBe(220);
  expect(filterColors(b.sheets[0], 1).bg).toEqual(["#ffff00", "none"]);
  b = setFilterCrit(b, 0, 1, { bg: "#ffff00" });
  expect([...filteredRows(b.sheets[0], () => null)]).toEqual([2, 3]);
  expect(createBookEvaluator(b).value(0, "F1")).toBe(100);
});

test("koşullu biçim: formül ve simge kümesi", () => {
  const b = mk(DATA, { cf: [{ id: "1", ref: "A2:C4", type: "formula", a: "=$C2>60", style: { b: true } }, { id: "2", ref: "C2:C4", type: "icons", a: "arrows" }] });
  const ev = createBookEvaluator(b);
  const cf = createCfEvaluator(b.sheets[0], (r, c) => ev.value(0, addr(c, r)), (f, r, c) => ev.evaluate(f, 0, { row: r, col: c }));
  expect([cf.at(1, 0)?.style?.b, cf.at(2, 0), cf.at(3, 1)?.style?.b]).toEqual([true, null, true]);
  expect([cf.at(1, 2).icon.level, cf.at(2, 2).icon.level]).toEqual([2, 0]);
});

test("grafik verisi: başlık ve kategori algılanır, süzülen satır düşer, kaynak satır eklenince kayar", () => {
  let b = mk(DATA, { charts: [{ id: "g", type: "column", ref: "Sayfa1!A1:A4;Sayfa1!C1:C4", r: 5, c: 1 }] });
  const read = () => chartData(b, createBookEvaluator(b), b.sheets[0].charts[0], 0);
  expect(read()).toMatchObject({ cats: ["Ali", "Can", "Ece"], series: [{ name: "Tutar", values: [100, 50, 70] }] });
  b = shiftAxis(b, 0, "row", 0, 2);
  expect(b.sheets[0].charts[0]).toMatchObject({ ref: "Sayfa1!A3:A6;Sayfa1!C3:C6", r: 7 });
  expect(read().series[0].values).toEqual([100, 50, 70]);
  b = { ...b, sheets: [{ ...b.sheets[0], filter: { ref: "A3:D6", crit: { 0: { hide: ["Can"] } } } }] };
  expect(read().cats).toEqual(["Ali", "Ece"]);
  expect(niceScale(0, 97).ticks).toEqual([0, 20, 40, 60, 80, 100]);
});

test("özet tablo: satır, sütun, ay grubu, süzgeç, toplam; yenilenince eski çıktı temizlenir", () => {
  const b = mk(DATA);
  const ev = createBookEvaluator(b);
  const def = { id: "p", src: "Sayfa1!A1:D4", at: "G1", rows: ["İl"], cols: ["Tarih"], vals: [{ f: "Tutar", fn: "sum" }], filters: [], group: { Tarih: "month" } };
  const g = buildPivot(b, ev, def);
  expect(g.cells.map((r) => r.map((c) => c.v))).toEqual([["İl", "Oca 2026", "Şub 2026", "Genel toplam"], ["Ankara", "100", "70", "170"], ["İzmir", "50", "", "50"], ["Genel toplam", "150", "70", "220"]]);
  const one = writePivot(b, ev, 0, def);
  expect(one.book.sheets[0].pivots[0].out).toBe("G1:J4");
  const again = writePivot(one.book, createBookEvaluator(one.book), 0, one.book.sheets[0].pivots[0]);
  expect(again.changed).toBe(false);
  const two = writePivot(one.book, createBookEvaluator(one.book), 0, { ...one.book.sheets[0].pivots[0], cols: [], filters: [{ f: "İl", hide: ["İzmir"] }], vals: [{ f: "Tutar", fn: "avg" }, { f: "Ad", fn: "count" }] });
  const c = two.book.sheets[0].cells;
  expect([c.G1.v, c.H1.v, c.I1.v, c.G2.v, c.H2.v, c.I2.v, c.G3.v, c.J1]).toEqual(["İl", "Ortalama: Tutar", "Say: Ad", "Ankara", "85", "2", "Genel toplam", undefined]);
  expect(buildPivot(b, ev, { ...def, rows: ["Yok"] }).error).toMatch(/Yok/);
});

test("şablonların hiçbir hücresi hata vermez; grafikleri dolu", () => {
  for (const t of TEMPLATES) {
    const b = t.build();
    const ev = createBookEvaluator(b);
    b.sheets.forEach((s, si) => {
      for (const k of Object.keys(s.cells)) { const v = ev.value(si, k); expect(`${t.key} ${s.name} ${k} ${isError(v) ? v.code : "tamam"}`).toBe(`${t.key} ${s.name} ${k} tamam`); }
      for (const ch of s.charts || []) expect(chartData(b, ev, ch, si).empty).toBeFalsy();
    });
  }
  const fx = TEMPLATES.find((t) => t.key === "fixtures").build();
  const ev = createBookEvaluator(fx);
  expect([2, 3, 4, 5, 6, 7].reduce((n, r) => n + ev.value(1, `B${r}`), 0)).toBe(6);
});

test("xlsx gidiş-dönüş: not, köprü, ad, doğrulama, süzgeç, koşullu biçim, özel biçim, taşan formül ve grafik", async () => {
  const b = mk({
    ...DATA, C2: { v: "100", s: { f: "custom", nf: '#,##0" adet"' } }, A2: { v: "Ali", n: "Kaptan & kaleci", h: "https://elitlig.com/a?b=1&c=2" }, A3: { v: "Can", h: "#Sayfa1!A1" },
    F1: "=SIRALA(C2:C4)", H1: "=TOPLA(tutarlar)", H2: "=TOPLA((C2:C4>60)*C2:C4)", H3: '=ETARİHLİ(D2;D4;"d")', H4: "=TOPLA({1\\2;3\\4})", H5: "=LET(x;5;x*2)", H6: "=TOPLA(F1#)",
  }, {
    filter: { ref: "A1:D4", crit: { 1: { hide: ["İzmir"] }, 2: { op: "between", a: "50", b: "100" } } },
    cf: [{ id: "x1", ref: "A2:C4", type: "formula", a: "=$C2>60", style: { b: true } }, { id: "x2", ref: "C2:C4", type: "icons", a: "lights" }],
    dv: [{ id: "v1", ref: "J1:J5", type: "checkbox", strict: true }, { id: "v2", ref: "K1:K5", type: "date", op: "ge", a: "01.01.2026", strict: true, msg: "Sezon içi" }, { id: "v3", ref: "L1:L5", type: "whole", op: "between", a: "1", b: "9", strict: false }],
    charts: [{ id: "g", type: "bar", ref: "Sayfa1!A1:A4;Sayfa1!C1:C4", title: "Gelir & gider", r: 6, c: 1, dx: 4, dy: 5, w: 400, h: 250, stacked: true }],
  });
  b.names = [{ name: "tutarlar", ref: "Sayfa1!$C$2:$C$4" }];
  const ev = createBookEvaluator(b);
  const before = ["F1", "F2", "F3", "H1", "H2", "H3", "H4", "H5", "H6"].map((k) => ev.value(0, k));
  expect(before).toEqual([50, 70, 100, 220, 170, 29, 10, 10, 220]);
  const { book, warnings } = await xlsxToWorkbook(workbookToXlsx(b, ev));
  expect(warnings).toEqual([]);
  const s = book.sheets[0];
  const ev2 = createBookEvaluator(book);
  expect(["F1", "F2", "F3", "H1", "H2", "H3", "H4", "H5", "H6"].map((k) => ev2.value(0, k))).toEqual(before);
  expect(s.cells.A2).toMatchObject({ n: "Kaptan & kaleci", h: "https://elitlig.com/a?b=1&c=2" });
  expect(s.cells.A3.h).toBe("#Sayfa1!A1");
  expect(s.cells.C2.s).toEqual({ f: "custom", nf: '#,##0" adet"' });
  expect(book.names).toEqual(b.names);
  expect(s.filter).toEqual(b.sheets[0].filter);
  expect(s.hiddenRows).toBeUndefined();
  expect(s.cf).toMatchObject(b.sheets[0].cf);
  expect(s.dv.map(({ id, ...x }) => x)).toEqual(b.sheets[0].dv.map(({ id, ...x }) => x));
  expect(s.charts[0]).toMatchObject({ type: "bar", ref: "Sayfa1!A1:A4;Sayfa1!C1:C4", title: "Gelir & gider", r: 6, c: 1, dx: 4, dy: 5, w: 400, h: 250, stacked: true });
});
