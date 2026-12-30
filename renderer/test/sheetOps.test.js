import { TEMPLATES } from "../src/lib/sheets/sheetTemplates";
import { createEvaluator } from "../src/lib/sheets/sheetEngine";
import { withSheetIds, mergeWorkbooks, blockFromText, copyBlock, fill, normRange, pasteBlock, renameSheet, shiftAxis, sortRange, styleRange, writeCells } from "../src/lib/sheets/sheetOps";
import { styleAt } from "../src/lib/sheets/sheetModel";

const book = (cells, name = "Sayfa1") => ({ sheets: [{ name, rows: 20, cols: 10, cells: Object.fromEntries(Object.entries(cells).map(([k, v]) => [k, { v }])), colW: {} }] });
const val = (b, key, si = 0) => createEvaluator(b).value(si, key);

test("yazma ve biçim; boşaltılan hücre silinir", () => {
  let b = writeCells(book({}), 0, { A1: { v: "5" } });
  b = styleRange(b, 0, normRange({ row: 0, col: 0 }, { row: 1, col: 0 }), { b: true });
  expect(b.sheets[0].cells.A1).toEqual({ v: "5", s: { b: true } });
  expect(b.sheets[0].cells.A2).toEqual({ v: "", s: { b: true } });
  b = styleRange(b, 0, normRange({ row: 1, col: 0 }), { b: null });
  expect(b.sheets[0].cells.A2).toBeUndefined();
});

test("kopyala-yapıştır formülü kaydırır, hedef büyükse tekrarlar", () => {
  const b = book({ A1: "1", A2: "2", B1: "=A1*10" });
  const block = copyBlock(b.sheets[0], normRange({ row: 0, col: 1 }));
  const out = pasteBlock(b, 0, normRange({ row: 1, col: 1 }, { row: 2, col: 1 }), block);
  expect(out.sheets[0].cells.B2.v).toBe("=A2*10");
  expect(out.sheets[0].cells.B3.v).toBe("=A3*10");
  expect(val(out, "B2")).toBe(20);
});

test("panodan sekmeli metin", () => {
  const out = pasteBlock(book({}), 0, normRange({ row: 0, col: 0 }), blockFromText("Ad\tPuan\nAli\t7\n"));
  expect(out.sheets[0].cells.B2.v).toBe("7");
});

test("aşağı doldur", () => {
  const out = fill(book({ A1: "1", A2: "2", A3: "3", B1: "=A1*2" }), 0, normRange({ row: 0, col: 1 }, { row: 2, col: 1 }), "down");
  expect(val(out, "B3")).toBe(6);
});

test("satır ekle/sil hücreleri kaydırır, formülleri ve diğer sayfaları günceller", () => {
  const b = book({ A1: "1", A2: "2", A3: "=TOPLA(A1:A2)" });
  b.sheets.push({ name: "Özet", rows: 10, cols: 5, cells: { A1: { v: "=Sayfa1!A3" } }, colW: {} });
  const ins = shiftAxis(b, 0, "row", 1, 1);
  expect(ins.sheets[0].cells.A3.v).toBe("2");
  expect(ins.sheets[0].cells.A4.v).toBe("=TOPLA(A1:A3)");
  expect(ins.sheets[1].cells.A1.v).toBe("=Sayfa1!A4");
  expect(val(ins, "A1", 1)).toBe(3);
  const del = shiftAxis(b, 0, "row", 0, -1);
  expect(del.sheets[0].cells.A2.v).toBe("=TOPLA(A1:A1)");
  expect(shiftAxis(b, 0, "row", 0, -2).sheets[0].cells.A1.v).toBe("=TOPLA(#BAŞV!)");
});

test("sıralama hesaplanmış değere göre, boşlar sonda", () => {
  const b = book({ A1: "Can", B1: "5", A2: "Ali", B2: "=3*3", A3: "Veli", A4: "Ece", B4: "1" });
  const ev = createEvaluator(b);
  const out = sortRange(b, 0, normRange({ row: 0, col: 0 }, { row: 3, col: 1 }), 1, false, (k) => ev.value(0, k));
  expect(["A1", "A2", "A3", "A4"].map((k) => out.sheets[0].cells[k].v)).toEqual(["Ali", "Can", "Ece", "Veli"]);
});

test("sayfa adı değişince başvurular güncellenir", () => {
  const b = book({ A1: "4" });
  b.sheets.push({ name: "Özet", rows: 5, cols: 5, cells: { A1: { v: "=Sayfa1!A1+'Sayfa1'!A1" } }, colW: {} });
  const out = renameSheet(b, 0, "Ekim Ayı");
  expect(out.sheets[1].cells.A1.v).toBe("='Ekim Ayı'!A1+'Ekim Ayı'!A1");
  expect(val(out, "A1", 1)).toBe(8);
});

test("şablonlar hatasız hesaplanır", () => {
  for (const tpl of TEMPLATES) {
    const b = tpl.build();
    const ev = createEvaluator(b);
    b.sheets.forEach((s, si) => Object.keys(s.cells).forEach((k) => {
      const v = ev.value(si, k);
      expect([tpl.key, k, v?.code]).toEqual([tpl.key, k, undefined]);
    }));
  }
  const dues = TEMPLATES.find((t) => t.key === "dues").build();
  expect(val(dues, "O15")).toBe("0 / 10");
  expect(val(TEMPLATES.find((t) => t.key === "standings").build(), "J2")).toBe(1);
});

test("eşzamanlı düzenleme: değişiklikler birleşir, benim dokunmadığım hücreler korunur", () => {

  const base = { sheets: [{ name: "S1", rows: 50, cols: 10, cells: { A1: { v: "1" }, B1: { v: "2" }, C1: { v: "3" } }, colW: {} }] };
  const mine = { sheets: [{ name: "S1", rows: 50, cols: 10, cells: { A1: { v: "benim" }, C1: { v: "3" }, D1: { v: "yeni" } }, colW: { A: 150 } }, { name: "Ek", rows: 10, cols: 5, cells: {}, colW: {} }] };
  const theirs = { sheets: [{ name: "S1", rows: 60, cols: 10, cells: { A1: { v: "1" }, B1: { v: "2" }, C1: { v: "onlar" }, E1: { v: "onların" } }, colW: {} }, { name: "Ek", rows: 10, cols: 5, cells: {}, colW: {} }] };
  const out = mergeWorkbooks(base, mine, theirs);
  expect(out.sheets[0].cells).toEqual({ A1: { v: "benim" }, C1: { v: "onlar" }, D1: { v: "yeni" }, E1: { v: "onların" } });
  expect(out.sheets[0].colW).toEqual({ A: 150 });
  expect(out.sheets[0].rows).toBe(60);
  // İki taraf da "Ek" eklediyse ikisi de korunur.
  expect(out.sheets.map((s) => s.name)).toEqual(["S1", "Ek", "Ek (2)"]);
});

test("sütun kalınken tek hücrede kalın kapatılır; satır ve kesişim de", () => {
  const sheet = (x) => ({ sheets: [{ id: "a", name: "S", rows: 100, cols: 10, cells: { A1: { v: "x" } }, colW: {}, ...x }] });
  const col = { r1: 0, r2: 99, c1: 0, c2: 0 };
  const row = { r1: 1, r2: 1, c1: 0, c2: 9 };
  let b = styleRange(sheet({}), 0, col, { b: true, c: "#ff0000" });
  b = styleRange(b, 0, { r1: 0, r2: 0, c1: 0, c2: 0 }, { b: false });
  expect(styleAt(b.sheets[0], 0, 0)).toEqual({ c: "#ff0000" });
  expect(styleAt(b.sheets[0], 5, 0).b).toBe(true);
  b = styleRange(b, 0, row, { b: false });
  expect(styleAt(b.sheets[0], 1, 0).b).toBeUndefined();
  expect(styleAt(styleRange(b, 0, col, { b: true }).sheets[0], 1, 0).b).toBe(true);
  // sütunda kaldırma: satırdan gelen kalın da kesişimde kapanır, satırın kalanında durur
  let r = styleRange(sheet({}), 0, row, { b: true });
  r = styleRange(r, 0, col, { b: false });
  expect(styleAt(r.sheets[0], 1, 0).b).toBeUndefined();
  expect(styleAt(r.sheets[0], 1, 3).b).toBe(true);
});

test("birleştirme: kimliksiz eski dosyada sekme sırası değişse de karşı tarafın düzenlemesi kalır", () => {
  const s = (name, v) => ({ name, rows: 10, cols: 5, cells: { A1: { v } }, colW: {} });
  const base = { sheets: [s("A", "1"), s("B", "2")] };
  const out = mergeWorkbooks(base, { sheets: [base.sheets[1], base.sheets[0]] }, { sheets: [s("A", "uzak"), base.sheets[1]] });
  expect(out.sheets.map((x) => [x.name, x.cells.A1.v])).toEqual([["B", "2"], ["A", "uzak"]]);
  const renamed = mergeWorkbooks(base, { sheets: [s("Yeni ad", "1"), base.sheets[1]] }, { sheets: [s("A", "uzak"), base.sheets[1]] });
  expect(renamed.sheets.map((x) => [x.name, x.cells.A1.v])).toEqual([["Yeni ad", "uzak"], ["B", "2"]]);
  const deleted = mergeWorkbooks(base, { sheets: [base.sheets[1]] }, { sheets: [base.sheets[0], s("B", "uzak")] });
  expect(deleted.sheets.map((x) => [x.name, x.cells.A1.v])).toEqual([["B", "uzak"]]);
});

test("kimliksiz eski dosya: yüklenince kimlik alır; ad başka sayfaya geçse de karışmaz", () => {
  const s = (name, v, id) => ({ ...(id ? { id } : {}), name, rows: 10, cols: 5, cells: { A1: { v } }, colW: {} });
  const base = withSheetIds({ sheets: [s("A", "1"), s("B", "2")] });
  expect(withSheetIds({ sheets: [s("A", "1"), s("B", "2")] })).toEqual(base);
  const [a, b] = base.sheets;
  // Ben: A silindi, B artık "A" adını taşıyor. Karşı taraf: B'yi düzenledi.
  const out = mergeWorkbooks(base, { sheets: [{ ...b, name: "A" }] }, { sheets: [a, { ...b, cells: { A1: { v: "uzak" } } }] });
  expect(out.sheets.map((x) => [x.name, x.cells.A1.v])).toEqual([["A", "uzak"]]);
  // Cihazda kalan kimliksiz taslak: sıra değişmiş, yeni sayfa eklenmiş.
  const draft = withSheetIds({ sheets: [s("B", "2"), s("A", "1"), s("Yeni", "3")] }, base);
  expect(draft.sheets.slice(0, 2).map((x) => x.id)).toEqual([b.id, a.id]);
  expect([a.id, b.id]).not.toContain(draft.sheets[2].id);
});
