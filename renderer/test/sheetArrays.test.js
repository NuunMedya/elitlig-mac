import { FUNCTION_LIST, createEvaluator, isError } from "../src/lib/sheets/sheetEngine";
import { codeFromTr, codeToTr, formatWithCode, isValidCode } from "../src/lib/sheets/numberFormat";

const book = (cells, extra = {}) => ({
  sheets: [{ name: "Sayfa1", rows: 200, cols: 26, cells: Object.fromEntries(Object.entries(cells).map(([k, v]) => [k, { v: String(v) }])), ...extra.sheet }],
  ...(extra.names ? { names: extra.names } : {}),
});
const run = (cells, extra) => { const ev = createEvaluator(book(cells, extra)); return (key) => { const v = ev.value(0, key); return isError(v) ? v.code : v; }; };
const list = (get, col, from, to) => Array.from({ length: to - from + 1 }, (_, i) => get(`${col}${from + i}`));
const DATA = { A1: "Ad", B1: "İl", C1: "Gol", A2: "Ali", B2: "Ankara", C2: 5, A3: "Can", B3: "İzmir", C3: 9, A4: "Ece", B4: "Ankara", C4: 7, A5: "Su", B5: "Bursa", C5: 2 };

describe("taşan diziler", () => {
  it("FİLTRE, SIRALA, BENZERSİZ, SIRALI", () => {
    const get = run({ ...DATA, E2: "=FİLTRE(A2:A5; B2:B5=\"Ankara\")", F2: "=SIRALA(A2:C5; 3; -1)", J2: "=BENZERSİZ(B2:B5)", K2: "=SIRALI(3; 2; 10; 5)", M2: "=SORT(UNIQUE(B2:B5))" });
    expect(list(get, "E", 2, 4)).toEqual(["Ali", "Ece", null]);
    expect(list(get, "F", 2, 5)).toEqual(["Can", "Ece", "Ali", "Su"]);
    expect(list(get, "H", 2, 5)).toEqual([9, 7, 5, 2]);
    expect(list(get, "J", 2, 5)).toEqual(["Ankara", "İzmir", "Bursa", null]);
    expect([get("K2"), get("L2"), get("K4"), get("L4")]).toEqual([10, 15, 30, 35]);
    expect(list(get, "M", 2, 4)).toEqual(["Ankara", "Bursa", "İzmir"]);
  });
  it("taşan alana # ile ve doğrudan başvurulur; sıra önemli değildir", () => {
    const get = run({ ...DATA, A10: "=TOPLA(E2#)", A11: "=E3*2", A12: "=TOPLA(E2:E9)", E2: "=FİLTRE(C2:C5; C2:C5>4)" });
    expect(get("A11")).toBe(18);
    expect(get("A10")).toBe(21);
    expect(get("A12")).toBe(21);
  });
  it("dolu hücreye taşamaz, eşleşme yoksa açıklar", () => {
    const get = run({ ...DATA, E2: "=A2:A5", E4: "x", G2: "=FİLTRE(A2:A5; C2:C5>99)", H2: "=FİLTRE(A2:A5; C2:C5>99; \"yok\")" });
    expect(get("E2")).toBe("#TAŞMA!");
    expect(get("E3")).toBe(null);
    expect(get("G2")).toBe("#HESAPLA!");
    expect(get("H2")).toBe("yok");
  });
  it("aralık işlemleri ve öğe öğe uygulanan işlevler", () => {
    const get = run({ ...DATA, E2: "=C2:C5*2", F2: "=UZUNLUK(A2:A5)", G2: "=EĞER(C2:C5>4; \"iyi\"; \"az\")", H1: "=TOPLA.ÇARPIM((B2:B5=\"Ankara\")*C2:C5)", H2: "=TOPLA({1;2;3}*2)", I2: "=EĞERSAY(B2:B5; {\"Ankara\";\"Bursa\"})", J2: "=ÇAPRAZARA(\"Can\"; A2:A5; B2:C5)" });
    expect(list(get, "E", 2, 5)).toEqual([10, 18, 14, 4]);
    expect(list(get, "F", 2, 5)).toEqual([3, 3, 3, 2]);
    expect(list(get, "G", 2, 5)).toEqual(["iyi", "iyi", "iyi", "az"]);
    expect(get("H1")).toBe(12);
    expect(get("H2")).toBe(12);
    expect(list(get, "I", 2, 3)).toEqual([2, 1]);
    expect([get("J2"), get("K2")]).toEqual(["İzmir", 9]);
  });
  it("birbirine bakan taşan formüller yanlış döngü vermez", () => {
    const get = run({ A1: "=SIRALI(3)", C1: "=A1#*10", E1: "=TOPLA(C1:C20)", G1: "=FİLTRE(C1:C20; C1:C20<>\"\")" });
    expect(get("E1")).toBe(60);
    expect(list(get, "G", 1, 3)).toEqual([10, 20, 30]);
    expect(get("C3")).toBe(30);
  });
  it("gerçek döngü yine bildirilir", () => {
    const get = run({ A1: "=B1+1", B1: "=A1+1", D1: "=FİLTRE(D1:D5; D1:D5>0)" });
    expect(get("A1")).toBe("#DÖNGÜ!");
    expect(get("D1")).toBe("#DÖNGÜ!");
  });
  it("5.000 satırlık yürüyen bakiye en alttan istenince hesaplanır", () => {
    const cells = { B1: 1 };
    for (let i = 2; i <= 5000; i += 1) cells[`B${i}`] = `=B${i - 1}+1`;
    const ev = createEvaluator({ sheets: [{ name: "S", rows: 5000, cols: 5, cells: Object.fromEntries(Object.entries(cells).map(([k, v]) => [k, { v: String(v) }])) }] });
    expect(ev.value(0, "B5000")).toBe(5000);
  });
});

describe("adlandırılmış aralıklar ve başvuru işlevleri", () => {
  it("ad, KAYDIR, DOLAYLI, SATIR, SÜTUN, İNDİS satırı", () => {
    const get = run({ ...DATA, E1: "=TOPLA(goller)", E2: "=goller2*kdv", E3: "=TOPLA(KAYDIR(C2; 1; 0; 2; 1))", E4: "=DOLAYLI(\"C\" & 3)", E5: "=SATIR()", E6: "=SÜTUN(C1)", E7: "=TOPLA(DOLAYLI(\"goller\"))", E8: "=ORTALAMA(İNDİS(A2:C5; 0; 3))", E9: "=yokböyle+1" }, {
      names: [{ name: "Goller", ref: "Sayfa1!$C$2:$C$5" }, { name: "goller2", ref: "Sayfa1!$C$2" }, { name: "kdv", ref: "0,2" }],
    });
    expect([get("E1"), get("E2"), get("E3"), get("E4"), get("E5"), get("E6"), get("E7"), get("E8"), get("E9")]).toEqual([23, 1, 16, 9, 5, 3, 23, 5.75, "#AD?"]);
  });
  it("ALTTOPLAM süzülen satırları ve iç içe alt toplamı atlar", () => {
    const ev = createEvaluator(book({ A1: 10, A2: 20, A3: 30, A4: "=ALTTOPLAM(9; A1:A3)", A5: "=ALTTOPLAM(9; A1:A4)", A6: "=ALTTOPLAM(109; A1:A3)" }, { sheet: { hiddenRows: [2] } }));
    ev.filteredRows = () => new Set([1]);
    expect(ev.value(0, "A5")).toBe(40);
    expect(ev.value(0, "A6")).toBe(10);
  });
});

describe("finans, istatistik, metin, tarih", () => {
  const near = (cells, key, v, d = 4) => expect(run(cells)(key)).toBeCloseTo(v, d);
  it("finans", () => {
    near({ A1: "=DEVRESEL_ÖDEME(1%; 12; 10000)" }, "A1", -888.4879);
    near({ A1: "=GD(1%; 12; -100; -1000)" }, "A1", 2395.0753);
    near({ A1: "=BD(1%; 12; -100)" }, "A1", 1125.5077);
    near({ A1: "=FAİZ_ORANI(12; -888,4879; 10000)" }, "A1", 0.01);
    near({ A1: "=TAKSİT_SAYISI(1%; -888,4879; 10000)" }, "A1", 12, 3);
    near({ A1: "=FAİZTUTARI(1%; 1; 12; 10000)+ANA_PARA_ÖDEMESİ(1%; 1; 12; 10000)" }, "A1", -888.4879);
    near({ A1: -70000, A2: 12000, A3: 15000, A4: 18000, A5: 21000, A6: 26000, B1: "=İÇ_VERİM_ORANI(A1:A6)" }, "B1", 0.0866, 4);
    near({ A1: "=NBD(10%; -10000; 3000; 4200; 6800)" }, "A1", 1188.4434);
  });
  it("istatistik", () => {
    const c = { A1: 1, A2: 2, A3: 3, A4: 4, B1: 2, B2: 4, B3: 6, B4: 9 };
    near({ ...c, D1: "=YÜZDEBİRLİK(A1:A4; 0,3)" }, "D1", 1.9);
    near({ ...c, D1: "=KORELASYON(A1:A4; B1:B4)" }, "D1", 0.9944);
    near({ ...c, D1: "=TAHMİN(5; B1:B4; A1:A4)" }, "D1", 11);
    near({ ...c, D1: "=DÖRTTEBİRLİK(A1:A4; 1)" }, "D1", 1.75);
    near({ ...c, D1: "=STDEV.P(A1:A4)" }, "D1", 1.118);
  });
  it("metin, tarih, bilgi", () => {
    const get = run({ A1: "=YAZIM.DÜZENİ(\"istanbul ışık\")", A2: "=ÖNCEKİMETİN(\"Ali Can\"; \" \")", A3: "=HAFTASAY(TARİH(2026;1;5); 2)", A4: "=ISOHAFTASAY(TARİH(2027;1;1))", A5: "=TAMİŞGÜNÜ.ULUSL(TARİH(2026;12;21); TARİH(2026;12;27); 11)", A6: "=LET(x; 5; y; x*2; x+y)", A7: "=EFORMÜLSE(A1)", A8: "=TARİH(2026;12;31)-TARİH(2026;12;1)", A9: "=GÜN(TARİH(2026;12;31)+1)", A10: "=#YOK", A11: "=EĞERYOKSA(#N/A; \"yok\")" });
    expect(list(get, "A", 1, 11)).toEqual(["İstanbul Işık", "Ali", 2, 53, 6, 15, true, 30, 1, "#YOK", "yok"]);
  });
  it("işlev listesi: ad çakışması yok, hepsinin bölümü ve örneği var", () => {
    const names = FUNCTION_LIST.flatMap((f) => (f.en === f.tr ? [f.en] : [f.en, f.tr]));
    expect(new Set(names).size).toBe(names.length);
    expect(FUNCTION_LIST.every((f) => f.cat && f.hint && f.tr)).toBe(true);
    expect(FUNCTION_LIST.length).toBeGreaterThan(170);
  });
});

describe("özel sayı biçimi", () => {
  const f = (v, code) => formatWithCode(v, code).text;
  it("sayılar, bölümler, renk, koşul", () => {
    expect(f(1234.5, "#,##0.00")).toBe("1.234,50");
    expect(f(-5, "0.0;(0.0)")).toBe("(5,0)");
    expect(f(-5, "0.0")).toBe("-5,0");
    expect(f(0, "0;-0;\"-\"")).toBe("-");
    expect(f(12500, "#,##0,\" bin\"")).toBe("13 bin");
    expect(f(0.125, "0.0%")).toBe("12,5%");
    expect(f(1.5, "# ?/?")).toBe("1 1/2");
    expect(f(7, "000")).toBe("007");
    expect(f(5321234567, "0000 000 00 00")).toBe("0532 123 45 67");
    expect(formatWithCode(-3, "0;[Red]-0")).toEqual({ text: "-3", color: "#dc2626" });
    expect(f(120, "[>=100]\"çok\";[<10]\"az\";0")).toBe("çok");
    expect(f(3, "[>=100]\"çok\";[<10]\"az\";0")).toBe("az");
    expect(f(50, "[>=100]\"çok\";[<10]\"az\";0")).toBe("50");
    expect(f("Ali", "0;0;0;\"Sayın \"@")).toBe("Sayın Ali");
    expect(f(12345, "0.00E+00")).toBe("1,23E+04");
    expect(f(3, "0\" adet\"")).toBe("3 adet");
  });
  it("tarih ve süre", () => {
    expect(f(46387.5, "dd.mm.yyyy hh:mm")).toBe("31.12.2026 12:00");
    expect(f(46387, "d mmmm yyyy, dddd")).toBe("31 Aralık 2026, Perşembe");
    expect(f(1.25, "[h]:mm")).toBe("30:00");
  });
  it("Türkçe yazım iki yönde çevrilir", () => {
    expect(codeFromTr("#.##0,00")).toBe("#,##0.00");
    expect(codeFromTr("#,##0.00")).toBe("#,##0.00");
    expect(codeFromTr("0,0")).toBe("0.0");
    expect(codeFromTr("gg.aa.yyyy ss:dd")).toBe("dd.mm.yyyy hh:mm");
    expect(codeToTr("dd.mm.yyyy hh:mm")).toBe("gg.aa.yyyy ss:dd");
    expect(codeToTr("#,##0.00 \"a.b\"")).toBe("#.##0,00 \"a.b\"");
    expect(isValidCode("0\"adet")).toBe(false);
    expect(isValidCode("#,##0")).toBe(true);
  });
});
