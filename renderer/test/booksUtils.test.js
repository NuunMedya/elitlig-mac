// Site ile ortak muhasebe yardımcıları (books/) — aynı dosyalar masaüstünde de aynı sonucu vermeli.
import { expect, test } from "vitest";
import { computeInvoice } from "../src/views/accounting/books/invoiceMath";
import { readCsv, advancedFilter, applyRules, parseQuick, readAmount, reminderText, statementAmount, statementDate, statementRows, suggestMapping, whatsappLink } from "../src/views/accounting/books/booksUtils";

const now = "2026-10-14"; // çarşamba
const cats = { income: ["Sponsorluk", "Aidat"], expense: ["Saha kirası", "Hakem ücreti"] };
const quick = (t) => parseQuick(t, { categories: cats, now });

test("fatura hesabı sunucuyla aynı", () => {
  const line = (unit_price, x = {}) => ({ qty: 1, unit_price, vat_rate: 20, ...x });
  expect(computeInvoice({ lines: Array(3).fill(line(0.33)) }).total).toBe(1.19);
  expect(computeInvoice({ lines: [line(1000), line(500, { vat_rate: 10 })], withholding_tenths: 5 }).total).toBe(1625);
  expect(computeInvoice({ lines: [line(100)], prices_include_vat: true })).toMatchObject({ net_total: 83.33, vat_total: 16.67, total: 100 });
  expect(computeInvoice({ lines: [line(1.005, { vat_rate: 0 })] }).total).toBe(1.01);
});

test("hızlı giriş", () => {
  expect(quick("2500 saha kirası dün")).toMatchObject({ amount: 2500, type: "expense", description: "Saha kirası", category: "Saha kirası", entry_date: "2026-10-13", status: "paid" });
  expect(quick("+1.250,50 sponsorluk @Yıldız eft")).toMatchObject({ amount: 1250.5, type: "income", party: "Yıldız", method: "bank", category: "Sponsorluk" });
  expect(quick("hakem 750 tl nakit 3 ekim #hafta5")).toMatchObject({ amount: 750, category: "Hakem ücreti", method: "cash", entry_date: "2026-10-03", tags: ["hafta5"], description: "Hakem" });
  expect(quick("3 bin aidat tahsilat pazartesi")).toMatchObject({ amount: 3000, type: "income", entry_date: "2026-10-12" });
  expect(quick("5000 forma vade 15.11 %20")).toMatchObject({ status: "pending", due_date: "2026-11-15", entry_date: now, vat_rate: 20 });
  expect(quick("900 internet yarın")).toMatchObject({ status: "pending", due_date: "2026-10-15" });
  expect(quick("100 su 15.09")).toMatchObject({ amount: 100, entry_date: "2026-09-15" });
  expect(quick("saha kirası")).toBeNull();
});

test("tutar ve tarih okuma", () => {
  expect([readAmount("1.250,50"), readAmount("1250.5"), readAmount("1.250"), readAmount("")]).toEqual([1250.5, 1250.5, 1250, null]);
  expect(readAmount("1,250")).toBeNaN();
  expect(readAmount("abc")).toBeNaN();
  expect(["1.250,00-", "(45,00)", "−12,5 TL", "+100", "", "750.25"].map((v) => statementAmount(v))).toEqual([-1250, -45, -12.5, 100, null, 750.25]);
  expect(statementAmount("1,250.75", "en")).toBe(1250.75);
  expect(["05.10.2026", "5/10/26", "2026-10-05 14:20", "5 Eki 2026", "46300"].map(statementDate)).toEqual(["2026-10-05", "2026-10-05", "2026-10-05", "2026-10-05", "2026-10-05"]);
  expect(statementDate("31.02.2026")).toBeNull();
});

test("banka ekstresi: başlık bulunur, dip toplam atlanır, hatalı satır işaretlenir", () => {
  const rows = [["Hesap No", "123"], [], ["Tarih", "Açıklama", "Tutar", "Bakiye"], ["05.10.2026", "EFT  Yıldız", "1.250,00", "5.000,00"], ["06.10.2026", "KOMİSYON", "-12,50", "4.987,50"], ["07.10.2026", "?", "abc", ""], ["", "TOPLAM", "1.237,50", ""]];
  const map = suggestMapping(rows);
  expect(map).toEqual({ header: 2, columns: { date: 0, description: 1, amount: 2 } });
  const out = statementRows(rows, map);
  expect(out.map((r) => [r.amount, r.error])).toEqual([[1250, ""], [-12.5, ""], [null, "Tutar okunamadı"]]);
  expect(out[0].description).toBe("EFT Yıldız");
  const two = [["İşlem Tarihi", "Açıklama", "Borç", "Alacak"], ["05.10.2026", "a", "100,00", ""], ["05.10.2026", "b", "", "40,00"]];
  expect(statementRows(two, suggestMapping(two)).map((r) => r.amount)).toEqual([-100, 40]);
  const bare = [["05.10.2026", "Market alışverişi", "45,90"], ["06.10.2026", "Akaryakıt", "900,00"]];
  expect(statementRows(bare, { ...suggestMapping(bare), invert: true }).map((r) => r.amount)).toEqual([-45.9, -900]);
  expect(applyRules(out[1], [{ contains: "komisyon", type: "expense", category: "Banka" }]).category).toBe("Banka");
});

test("gelişmiş süzgeç ve hatırlatma metni", () => {
  const list = [{ amount: 100, party: "Yıldız FK", method: "bank", tags: ["a"] }, { amount: 900, party: "Ay", method: "cash", tags: [], project_id: 3 }];
  expect(advancedFilter(list, { min: "500" })).toHaveLength(1);
  expect(advancedFilter(list, { party: "yıldız", tag: "a" })).toHaveLength(1);
  expect(advancedFilter(list, { project: "none" })[0].amount).toBe(100);
  const text = reminderText({ party: "Yıldız FK", open: [{ type: "income", title: "Eylül", amount: 1250.5, due_date: "2026-10-01", overdue: true }], company: { name: "Elit", iban: "TR330006100519786457841326" } });
  expect(text).toContain("1.250,50 TL");
  expect(text).toContain("TR33 0006 1005");
  expect(whatsappLink("0532 111 22 33", "a b")).toBe("https://wa.me/905321112233?text=a%20b");
});

test("hızlı giriş: kayıtlı cari boşluklu adla da bulunur", () => {
  const opts = { now: "2026-12-30", parties: ["Elit Arena", "Elit Arena Cafe", "Kaya Spor"] };
  expect(parseQuick("2500 saha kirası dün @Elit Arena kdv20", opts)).toMatchObject({ party: "Elit Arena", description: "Saha kirası", amount: 2500, vat_rate: 20 });
  expect(parseQuick("400 @elit arena cafe kahve", opts)).toMatchObject({ party: "Elit Arena Cafe", description: "Kahve" });
  expect(parseQuick("400 @Kaya top", opts)).toMatchObject({ party: "Kaya Spor", description: "Top" });
  expect(parseQuick("400 @Yeni top", opts)).toMatchObject({ party: "Yeni", description: "Top" });
});

test("CSV: noktalı virgül, tırnak, ; içinde çok satır; tablo satırları", () => {
  expect(readCsv('Tarih;Açıklama;Tutar\n01.12.2026;"A; ""B""";-1.250,50\n')).toEqual([["Tarih", "Açıklama", "Tutar"], ["01.12.2026", 'A; "B"', "-1.250,50"]]);
});
