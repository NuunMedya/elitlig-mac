// @vitest-environment jsdom
import { blankSheet, setValidation, subtractRect, uniqueSheetName, writeCells } from "../src/lib/sheets/sheetOps";
import { createBookEvaluator } from "../src/lib/sheets/sheetModel";
import { chartData } from "../src/lib/sheets/sheetCharts";
import { chartShapes, chartSvg, chartTip } from "../src/lib/sheets/chartShapes";
import { PRINT_DEFAULTS, bookPrintHtml } from "../src/lib/sheets/sheetPrint";
import { clearDraft, readDraft, saveDraft } from "../src/lib/sheets/sheetDrafts";

const book = () => {
  const cells = {};
  [["Takım", "Puan"], ["Kartal <A>", "12"], ["Şahin", "7"]].forEach((r, i) => r.forEach((v, c) => { cells["AB"[c] + (i + 1)] = { v }; }));
  return { sheets: [{ ...blankSheet("Sayfa1"), cells }] };
};

test("grafik şekilleri: her türde çizilir, sayılar geçerlidir, ipucu değerleri verir", () => {
  const b = book();
  for (const type of ["column", "bar", "line", "area", "pie", "doughnut"]) {
    const chart = { id: "g1", type, ref: "Sayfa1!A1:B3", title: "T", r: 0, c: 3, dx: 0, dy: 0, w: 480, h: 280 };
    const data = chartData(b, createBookEvaluator(b), chart, 0);
    const { shapes, hits } = chartShapes(data, chart, { w: 480, h: 280 });
    expect(shapes.length).toBeGreaterThan(2);
    expect(hits).toHaveLength(2);
    expect(JSON.stringify(shapes)).not.toMatch(/NaN|Infinity/);
    expect(chartTip(data, chart, 0).title).toBe("Kartal <A>");
    expect(chartSvg(data, chart, { w: 480, h: 280 })).not.toContain("<A>");
  }
});

test("yazdırma belgesi değerleri kaçışlı içerir", () => {
  const b = book();
  const html = bookPrintHtml(b, createBookEvaluator(b), 0, "Başlık", PRINT_DEFAULTS, null);
  expect(html).toContain("Kartal &lt;A&gt;");
  expect(html).toContain("Şahin");
});

test("taslak: ortak ata da saklanır, temizlenince kalkar", () => {
  const base = book();
  const mine = writeCells(base, 0, { C1: { v: "x" } });
  saveDraft("9", mine, 4, base);
  expect(readDraft("9")).toMatchObject({ baseVersion: 4, book: mine, baseBook: base });
  clearDraft("9");
  expect(readDraft("9")).toBeNull();
});

test("doğrulama aralığın ortasından kaldırılınca komşular kuralı korur", () => {
  const b = setValidation(book(), 0, { r1: 0, r2: 9, c1: 0, c2: 0 }, { type: "checkbox" });
  const refs = setValidation(b, 0, { r1: 3, r2: 4, c1: 0, c2: 0 }, null).sheets[0].dv.map((x) => x.ref);
  expect(refs).toEqual(["A1:A3", "A6:A10"]);
  expect(subtractRect({ r1: 0, r2: 2, c1: 0, c2: 2 }, { r1: 1, r2: 1, c1: 1, c2: 1 })).toHaveLength(4);
  expect(uniqueSheetName(b, "Özet")).toBe("Özet");
});
