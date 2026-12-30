import { blankSheet, splitTsv } from "../src/lib/sheets/sheetOps";
import { createBookEvaluator } from "../src/lib/sheets/sheetModel";
import { PRINT_DEFAULTS, bookPrintHtml, printArea } from "../src/lib/sheets/sheetPrint";

const book = (cells, extra = {}) => ({ sheets: [{ ...blankSheet("S"), cells, ...extra }] });
const html = (b, options = {}) => bookPrintHtml(b, createBookEvaluator(b), 0, "T", { ...PRINT_DEFAULTS, ...options });
const scaleOf = (out) => Number(out.match(/zoom:([\d.]+)/)[1]);
const area = (b) => printArea(b, createBookEvaluator(b), 0);

test("yalnız dolu bölge basılır; boş sayfa için çıktı yok", () => {
  expect(area(book({}))).toBeNull();
  expect(html(book({}))).toContain("Bu sayfa boş.");
  expect(html(book({}))).not.toContain("<table");
  const b = book({ A1: { v: "x" }, C250: { v: "1" } });
  expect(area(b)).toEqual({ r1: 0, c1: 0, r2: 249, c2: 2 });
  const out = html(b);
  expect(out.match(/<tr/g)).toHaveLength(250);
  expect(out.match(/<col /g)).toHaveLength(3);
  expect(scaleOf(out)).toBe(1);
});

test("geniş tablo sayfa genişliğine sığdırılır; yatayda daha az küçülür", () => {
  const wide = book({ A1: { v: "x" }, T1: { v: "y" } });
  const portrait = scaleOf(html(wide, { orientation: "portrait" }));
  const landscape = scaleOf(html(wide, { orientation: "landscape" }));
  expect(portrait).toBeLessThan(landscape);
  expect(portrait).toBeLessThan(1);
  expect(scaleOf(html(wide, { fit: false }))).toBe(1);
});

test("dondurulmuş satır her sayfada tekrarlanan başlığa girer", () => {
  const out = html(book({ A1: { v: "Baş" }, A2: { v: "1" } }, { frozen: { r: 1, c: 0 } }));
  expect(out.match(/<thead>.*<\/thead>/)[0]).toContain("Baş");
});

test("yapıştırma: hücrenin yalnız başı tırnaklıysa tırnak silinmez", () => {
  expect(splitTsv('"Kartal" spor\tx')).toEqual([['"Kartal" spor', "x"]]);
  expect(splitTsv('"a\nb"\tc')).toEqual([["a\nb", "c"]]);
});
