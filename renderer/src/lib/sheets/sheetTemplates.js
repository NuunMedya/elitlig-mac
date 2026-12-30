// Tablolar: hazır ElitLig şablonları. Hepsi formül, açılır liste, koşullu biçim
// ve süzgeçle gelir; örnek satırlar silinip doğrudan kullanılabilir.
import { addr } from "./sheetEngine";
import { blankSheet, blankWorkbook } from "./sheetOps";

const HEAD = { b: true, bg: "#5b21b6", c: "#ffffff", va: "middle" };
const MONEY = { f: "money" };
const DATE = { f: "date" };
const CENTER = { al: "center" };
const TOTAL = { b: true, bg: "#f3efff" };
const GREEN = { bg: "#dcfce7", c: "#166534" };
const RED = { bg: "#fee2e2", c: "#991b1b" };
const AMBER = { bg: "#fef3c7", c: "#92400e" };

let seq = 0;
const id = (p) => { seq += 1; return `${p}${seq.toString(36)}`; };
const eq = (ref, a, style) => ({ id: id("c"), ref, type: "eq", a, style });
const list = (ref, items) => ({ id: id("d"), ref, type: "list", list: items, strict: true });

/** rows: metin satırları; cols: [{ w, s }] sütun genişliği ve biçimi. */
function sheet(name, rows, cols, extra = {}) {
  const { head = 0, total = null, styles = {}, title = null, ...rest } = extra;
  const cells = {};
  rows.forEach((row, r) => row.forEach((v, c) => {
    if (v === "" || v == null) return;
    cells[addr(c, r)] = { v: String(v) };
  }));
  const width = Math.max(...rows.map((r) => r.length));
  rows.forEach((row, r) => {
    for (let c = 0; c < width; c += 1) {
      const base = title != null && r < head ? (r === 0 ? { b: true, fs: 16, c: "#5b21b6" } : { c: "#6b7280" }) : r === head ? { ...HEAD, ...(c && cols[c]?.s?.al !== "left" ? { al: "center" } : {}) } : r === total ? { ...(cols[c]?.s || {}), ...TOTAL } : cols[c]?.s;
      const s = { ...(base || {}), ...(styles[addr(c, r)] || {}) };
      if (Object.keys(s).length && (r !== 0 || title == null || c === 0)) cells[addr(c, r)] = { v: cells[addr(c, r)]?.v ?? "", s };
    }
  });
  const colW = {};
  cols.forEach((c, i) => { if (c.w) colW[addr(i, 0).replace(/\d+/, "")] = c.w; });
  return { ...blankSheet(name), cells, colW, rowH: { [head + 1]: 30 }, frozen: { r: head + 1, c: 1 }, freeze: true, ...rest };
}

/** Bugünden n gün sonrası, gg.aa.yyyy. */
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`; };
const nextSunday = () => (7 - new Date().getDay()) % 7 || 7;

function dues() {
  const months = ["Eylül", "Ekim", "Kasım", "Aralık", "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran"];
  const players = ["Ali Yılmaz", "Mehmet Kaya", "Can Demir", "Burak Şahin", "Emre Aydın", "Okan Çelik", "Serkan Arslan", "Kerem Öz", "Deniz Koç", "Tolga Er"];
  const n = players.length;
  const first = 5;
  const last = first + n - 1;
  const rows = [["Aidat takibi"], ["Aylık aidat", "", "500", "", "Ödeyen ayın kutusunu işaretleyin."], [], ["Oyuncu", "Telefon", ...months, "Ödenen", "Kalan", "Durum"]];
  players.forEach((p, i) => {
    const r = first + i;
    rows.push([p, "", ...months.map((_, m) => (m < 4 - (i % 3) ? "DOĞRU" : "YANLIŞ")), `=EĞERSAY(C${r}:L${r}; DOĞRU)*$C$2`, `=10*$C$2-M${r}`, `=EĞER(N${r}<=0; "Tamam"; EĞER(M${r}=0; "Ödeme yok"; "Eksik"))`]);
  });
  rows.push(["Toplam", "", ...months.map((_, m) => { const c = addr(2 + m, 0).replace(/\d+/, ""); return `=EĞERSAY(${c}${first}:${c}${last}; DOĞRU)*$C$2`; }), `=TOPLA(M${first}:M${last})`, `=TOPLA(N${first}:N${last})`, `=EĞERSAY(O${first}:O${last}; "Tamam")&" / ${n}"`]);
  const cols = [{ w: 160 }, { w: 110 }, ...months.map(() => ({ w: 74, s: CENTER })), { w: 110, s: MONEY }, { w: 110, s: MONEY }, { w: 100, s: CENTER }];
  const range = `C${first}:L${last}`;
  return { sheets: [sheet("Aidatlar", rows, cols, {
    head: 3, total: 3 + n + 1, title: true, styles: { A2: { b: true, c: "#111827" }, C2: { ...MONEY, b: true, bg: "#fef9c3", c: "#111827" }, ...Object.fromEntries(months.map((_, m) => [addr(2 + m, last), { f: "money", d: 0 }])) },
    dv: [{ id: id("d"), ref: range, type: "checkbox", strict: true }],
    cf: [eq(`O${first}:O${last}`, "Tamam", GREEN), eq(`O${first}:O${last}`, "Eksik", AMBER), eq(`O${first}:O${last}`, "Ödeme yok", RED)],
    filter: { ref: `A4:O${last}`, crit: {} },
  })] };
}

function fixtures() {
  const teams = ["Yıldız FK", "Kartal SK", "Anadolu Gücü", "Boğaziçi", "Çankaya SK", "Mavi Şimşek"];
  const start = nextSunday();
  // Tek devreli lig (çember yöntemi).
  const ring = teams.map((_, i) => i);
  const games = [];
  for (let w = 0; w < teams.length - 1; w += 1) {
    for (let i = 0; i < teams.length / 2; i += 1) {
      const a = ring[i]; const b = ring[teams.length - 1 - i];
      games.push([w + 1, day(start + w * 7), ["10:00", "11:15", "12:30"][i], "Saha 1", w % 2 ? teams[b] : teams[a], w % 2 ? teams[a] : teams[b]]);
    }
    ring.splice(1, 0, ring.pop());
  }
  const rows = [["Hafta", "Tarih", "Saat", "Saha", "Ev sahibi", "Gol", "Gol ", "Konuk", "Hakem", "Durum"]];
  games.forEach((g, i) => { const r = i + 2; const played = i < 3; rows.push([g[0], g[1], g[2], g[3], g[4], played ? [2, 1, 0][i] : "", played ? [1, 1, 3][i] : "", g[5], "", `=EĞER(VE(F${r}<>""; G${r}<>""); "Oynandı"; EĞER(B${r}<BUGÜN(); "Sonuç bekliyor"; "Planlandı"))`]); });
  const last = games.length + 1;
  const table = [["Takım", "O", "G", "B", "M", "A", "Y", "AV", "Puan", "Sıra"]];
  teams.forEach((t, i) => {
    const r = i + 2;
    const h = `Fikstür!$E$2:$E$${last}`; const a = `Fikstür!$H$2:$H$${last}`; const hg = `Fikstür!$F$2:$F$${last}`; const ag = `Fikstür!$G$2:$G$${last}`; const st = `Fikstür!$J$2:$J$${last}`;
    const both = (cmpH, cmpA) => `=TOPLA.ÇARPIM((${st}="Oynandı")*((${h}=A${r})*(${hg}${cmpH}${ag})+(${a}=A${r})*(${ag}${cmpA}${hg})))`;
    table.push([t, `=C${r}+D${r}+E${r}`, both(">", ">"), both("=", "="), both("<", "<"), `=ETOPLA(${h}; A${r}; ${hg})+ETOPLA(${a}; A${r}; ${ag})`, `=ETOPLA(${h}; A${r}; ${ag})+ETOPLA(${a}; A${r}; ${hg})`, `=F${r}-G${r}`, `=C${r}*3+D${r}`, `=EĞERSAY(I$2:I$7; ">"&I${r})+TOPLA.ÇARPIM((I$2:I$7=I${r})*(H$2:H$7>H${r}))+1`]);
  });
  return { sheets: [
    sheet("Fikstür", rows, [{ w: 64, s: CENTER }, { w: 100, s: { ...DATE, al: "center" } }, { w: 70, s: CENTER }, { w: 90, s: CENTER }, { w: 150, s: { al: "right" } }, { w: 50, s: { al: "center", b: true } }, { w: 50, s: { al: "center", b: true } }, { w: 150, s: { al: "left" } }, { w: 130 }, { w: 120, s: CENTER }], {
      frozen: { r: 1, c: 0 }, filter: { ref: `A1:J${last}`, crit: {} },
      dv: [list(`D2:D${last}`, ["Saha 1", "Saha 2", "Saha 3"]), { id: id("d"), ref: `E2:E${last}`, type: "list", source: "='Puan durumu'!$A$2:$A$7", strict: true }, { id: id("d"), ref: `H2:H${last}`, type: "list", source: "='Puan durumu'!$A$2:$A$7", strict: true }, { id: id("d"), ref: `F2:G${last}`, type: "whole", op: "between", a: "0", b: "50", strict: true }],
      cf: [eq(`J2:J${last}`, "Oynandı", GREEN), eq(`J2:J${last}`, "Sonuç bekliyor", AMBER)],
    }),
    sheet("Puan durumu", table, [{ w: 160 }, ...Array.from({ length: 7 }, () => ({ w: 54, s: CENTER })), { w: 64, s: { al: "center", b: true } }, { w: 54, s: CENTER }], { cf: [{ id: id("c"), ref: "J2:J7", type: "eq", a: "1", style: GREEN }] }),
  ] };
}

function standings() {
  const teams = [["Yıldız FK", 6, 4, 1, 1, 15, 7], ["Kartal SK", 6, 4, 0, 2, 12, 8], ["Anadolu Gücü", 6, 3, 2, 1, 11, 6], ["Boğaziçi", 6, 2, 1, 3, 9, 11], ["Çankaya SK", 6, 1, 2, 3, 7, 12], ["Mavi Şimşek", 6, 0, 2, 4, 5, 15]];
  const rows = [["Takım", "O", "G", "B", "M", "A", "Y", "AV", "Puan", "Sıra"]];
  teams.forEach((t, i) => { const r = i + 2; rows.push([t[0], `=C${r}+D${r}+E${r}`, ...t.slice(2), `=F${r}-G${r}`, `=C${r}*3+D${r}`, `=RANK(I${r}; I$2:I$7)`]); });
  return { sheets: [sheet("Puan durumu", rows, [{ w: 160 }, ...Array.from({ length: 7 }, () => ({ w: 54, s: CENTER })), { w: 64, s: { al: "center", b: true } }, { w: 54, s: CENTER }], {
    cf: [{ id: id("c"), ref: "I2:I7", type: "bar", colors: ["#c4b5fd"] }],
    charts: [{ id: id("g"), type: "bar", ref: "'Puan durumu'!A1:A7;'Puan durumu'!I1:I7", title: "Puanlar", r: 9, c: 0, dx: 0, dy: 0, w: 560, h: 280 }],
  })] };
}

function budget() {
  const items = [["Lig katılım ücretleri", "Gelir", 40000, 38500], ["Sponsorluk", "Gelir", 25000, 25000], ["Saha kirası", "Gider", 18000, 19200], ["Hakem ücretleri", "Gider", 9600, 9600], ["Ödüller", "Gider", 6000, 5400], ["Yayın", "Gider", 4500, 4800], ["Ulaşım", "Gider", 3000, 2650]];
  const last = items.length + 1;
  const rows = [["Kalem", "Tür", "Planlanan", "Gerçekleşen", "Fark", "Gerçekleşme"]];
  items.forEach((it, i) => { const r = i + 2; rows.push([...it, `=D${r}-C${r}`, `=EĞERHATA(D${r}/C${r}; 0)`]); });
  rows.push([]);
  const t = last + 2;
  rows.push(["Toplam gelir", "", `=ETOPLA(B2:B${last}; "Gelir"; C2:C${last})`, `=ETOPLA(B2:B${last}; "Gelir"; D2:D${last})`, `=D${t}-C${t}`]);
  rows.push(["Toplam gider", "", `=ETOPLA(B2:B${last}; "Gider"; C2:C${last})`, `=ETOPLA(B2:B${last}; "Gider"; D2:D${last})`, `=D${t + 1}-C${t + 1}`]);
  rows.push(["Net", "", `=C${t}-C${t + 1}`, `=D${t}-D${t + 1}`, `=D${t + 2}-C${t + 2}`]);
  return { sheets: [sheet("Bütçe", rows, [{ w: 180 }, { w: 90, s: CENTER }, { w: 130, s: MONEY }, { w: 130, s: MONEY }, { w: 120, s: MONEY }, { w: 110, s: { f: "percent", al: "center" } }], {
    total: t + 1, dv: [list(`B2:B${last}`, ["Gelir", "Gider"])],
    cf: [eq(`B2:B${last}`, "Gelir", GREEN), eq(`B2:B${last}`, "Gider", RED), { id: id("c"), ref: `C${t + 2}:E${t + 2}`, type: "lt", a: "0", style: { c: "#dc2626" } }],
    charts: [{ id: id("g"), type: "column", ref: `Bütçe!A1:A${last};Bütçe!C1:D${last}`, title: "Planlanan ve gerçekleşen", r: 1, c: 7, dx: 0, dy: 0, w: 560, h: 300 }],
  })] };
}

function sponsors() {
  const items = [["Örnek Spor", "Forma", "Ayşe Hanım", "Anlaşıldı", 25000, 15000, day(-40), day(300)], ["Deneme Kafe", "Saha panosu", "Murat Bey", "Görüşülüyor", 12000, 0, "", ""], ["Kuzey Otomotiv", "Turnuva adı", "", "Teklif verildi", 60000, 0, "", ""], ["Merkez Eczane", "Sağlık", "Selin Hanım", "Anlaşıldı", 8000, 8000, day(-90), day(20)]];
  const last = items.length + 1;
  const states = ["Aday", "Teklif verildi", "Görüşülüyor", "Anlaşıldı", "Olmadı"];
  const rows = [["Sponsor", "Paket", "İlgili kişi", "Durum", "Tutar", "Tahsil edilen", "Kalan", "Başlangıç", "Bitiş", "Uyarı"]];
  items.forEach((it, i) => { const r = i + 2; rows.push([it[0], it[1], it[2], it[3], it[4], it[5], `=E${r}-F${r}`, it[6], it[7], `=EĞER(I${r}=""; ""; EĞER(I${r}<BUGÜN(); "Süresi doldu"; EĞER(I${r}-BUGÜN()<=30; "Yenileme zamanı"; "")))`]); });
  const sum = [["Durum", "Adet", "Tutar"], ...states.map((s, i) => [s, `=EĞERSAY(Sponsorlar!$D$2:$D$200; A${i + 2})`, `=ETOPLA(Sponsorlar!$D$2:$D$200; A${i + 2}; Sponsorlar!$E$2:$E$200)`]), ["Toplam", "=TOPLA(B2:B6)", "=TOPLA(C2:C6)"]];
  return { sheets: [
    sheet("Sponsorlar", rows, [{ w: 160 }, { w: 120 }, { w: 130 }, { w: 120, s: CENTER }, { w: 120, s: MONEY }, { w: 120, s: MONEY }, { w: 120, s: MONEY }, { w: 100, s: DATE }, { w: 100, s: DATE }, { w: 130, s: CENTER }], {
      filter: { ref: `A1:J${last}`, crit: {} },
      dv: [list("D2:D200", states), { id: id("d"), ref: "E2:F200", type: "number", op: "ge", a: "0", strict: true }],
      cf: [eq("D2:D200", "Anlaşıldı", GREEN), eq("D2:D200", "Görüşülüyor", AMBER), eq("D2:D200", "Olmadı", RED), eq("J2:J200", "Süresi doldu", RED), eq("J2:J200", "Yenileme zamanı", AMBER)],
    }),
    sheet("Özet", sum, [{ w: 150 }, { w: 80, s: CENTER }, { w: 130, s: MONEY }], { total: 6, charts: [{ id: id("g"), type: "doughnut", ref: "Özet!A1:A6;Özet!C1:C6", title: "Duruma göre tutar", r: 0, c: 4, dx: 0, dy: 0, w: 440, h: 280 }] }),
  ] };
}

function attendance() {
  const players = ["Ali", "Mehmet", "Can", "Burak", "Emre", "Okan", "Deniz", "Kerem", "Tolga", "Serkan"];
  const start = nextSunday() - 21;
  const dates = Array.from({ length: 8 }, (_, i) => day(start + i * 7));
  const last = players.length + 1;
  const rows = [["Oyuncu", ...dates, "Geldi", "Oran"]];
  players.forEach((p, i) => { const r = i + 2; rows.push([p, ...dates.map((_, d) => (d < 3 && (i + d) % 4 ? "DOĞRU" : "YANLIŞ")), `=EĞERSAY(B${r}:I${r}; DOĞRU)`, `=EĞERHATA(J${r}/TOPLA.ÇARPIM(--($B$1:$I$1<=BUGÜN())); 0)`]); });
  rows.push(["Gelen sayısı", ...dates.map((_, i) => { const c = addr(1 + i, 0).replace(/\d+/, ""); return `=EĞERSAY(${c}2:${c}${last}; DOĞRU)`; }), "", `=ORTALAMA(K2:K${last})`]);
  return { sheets: [sheet("Yoklama", rows, [{ w: 150 }, ...dates.map(() => ({ w: 78, s: CENTER })), { w: 70, s: CENTER }, { w: 80, s: { f: "percent", al: "center" } }], {
    total: last, styles: Object.fromEntries(dates.map((_, i) => [addr(1 + i, 0), { f: "custom", nf: "dd mmm" }])),
    dv: [{ id: id("d"), ref: `B2:I${last}`, type: "checkbox", strict: true }],
    cf: [{ id: id("c"), ref: `K2:K${last}`, type: "scale", colors: ["#fecaca", "#fef08a", "#bbf7d0"] }],
  })] };
}

function ledger() {
  const items = [[day(-20), "Katılım ücreti", "Aidat", "Gelir", 12000], [day(-18), "Saha kirası", "Saha", "Gider", 4500], [day(-12), "Hakem ödemesi", "Hakem", "Gider", 2400], [day(-6), "Sponsor ödemesi", "Sponsorluk", "Gelir", 15000], [day(-2), "Top alımı", "Malzeme", "Gider", 1850]];
  const cats = ["Aidat", "Sponsorluk", "Saha", "Hakem", "Malzeme", "Ödül", "Yayın", "Diğer"];
  const rows = [["Tarih", "Açıklama", "Kategori", "Tür", "Tutar", "Bakiye"]];
  for (let i = 0; i < 40; i += 1) { const r = i + 2; const it = items[i] || ["", "", "", "", ""]; rows.push([...it, `=EĞER(E${r}=""; ""; ETOPLA(D$2:D${r}; "Gelir"; E$2:E${r})-ETOPLA(D$2:D${r}; "Gider"; E$2:E${r}))`]); }
  const sum = [["Kategori", "Gelir", "Gider", "Net"], ...cats.map((c, i) => { const r = i + 2; const q = (t) => `=ÇOKETOPLA(Defter!$E$2:$E$41; Defter!$C$2:$C$41; $A${r}; Defter!$D$2:$D$41; "${t}")`; return [c, q("Gelir"), q("Gider"), `=B${r}-C${r}`]; }), ["Toplam", "=TOPLA(B2:B9)", "=TOPLA(C2:C9)", "=B10-C10"]];
  return { sheets: [
    sheet("Defter", rows, [{ w: 100, s: DATE }, { w: 220 }, { w: 120 }, { w: 80, s: CENTER }, { w: 120, s: MONEY }, { w: 130, s: { ...MONEY, b: true } }], {
      frozen: { r: 1, c: 0 }, filter: { ref: "A1:F41", crit: {} },
      dv: [list("C2:C41", cats), list("D2:D41", ["Gelir", "Gider"]), { id: id("d"), ref: "E2:E41", type: "number", op: "gt", a: "0", strict: true }],
      cf: [eq("D2:D41", "Gelir", GREEN), eq("D2:D41", "Gider", RED), { id: id("c"), ref: "F2:F41", type: "lt", a: "0", style: { c: "#dc2626" } }],
    }),
    sheet("Özet", sum, [{ w: 140 }, { w: 120, s: MONEY }, { w: 120, s: MONEY }, { w: 120, s: MONEY }], { total: 9, charts: [{ id: id("g"), type: "column", ref: "Özet!A1:C9", title: "Kategoriye göre gelir ve gider", r: 0, c: 5, dx: 0, dy: 0, w: 560, h: 300 }] }),
  ] };
}

function equipment() {
  const items = [["Maç topu", "Top", 12, 4, "Depo"], ["Antrenman yeleği", "Giysi", 30, 6, "Depo"], ["Huni", "Antrenman", 40, 0, "Saha 1"], ["Hakem düdüğü", "Hakem", 5, 3, "Ofis"], ["İlk yardım çantası", "Sağlık", 2, 1, "Ofis"]];
  const rows = [["Malzeme", "Tür", "Toplam", "Zimmette", "Kalan", "En az", "Yeri", "Durum"]];
  items.forEach((it, i) => { const r = i + 2; rows.push([it[0], it[1], it[2], it[3], `=C${r}-D${r}`, [6, 10, 10, 3, 1][i], it[4], `=EĞER(E${r}<F${r}; "Eksiliyor"; "Yeterli")`]); });
  const last = items.length + 1;
  return { sheets: [sheet("Malzeme", rows, [{ w: 180 }, { w: 110 }, { w: 80, s: CENTER }, { w: 90, s: CENTER }, { w: 80, s: { al: "center", b: true } }, { w: 80, s: CENTER }, { w: 110 }, { w: 110, s: CENTER }], {
    filter: { ref: `A1:H${last}`, crit: {} }, dv: [{ id: id("d"), ref: "C2:D200", type: "whole", op: "ge", a: "0", strict: true }],
    cf: [eq("H2:H200", "Eksiliyor", RED), eq("H2:H200", "Yeterli", GREEN)],
  })] };
}

function scorers() {
  const items = [["Can Demir", "Yıldız FK", 9, 4, 6], ["Emre Aydın", "Kartal SK", 7, 6, 6], ["Ali Yılmaz", "Anadolu Gücü", 7, 2, 5], ["Okan Çelik", "Boğaziçi", 5, 5, 6], ["Kerem Öz", "Yıldız FK", 4, 7, 6]];
  const last = items.length + 1;
  const rows = [["Oyuncu", "Takım", "Gol", "Asist", "Maç", "Gol / maç", "Katkı", "Sıra"]];
  items.forEach((it, i) => { const r = i + 2; rows.push([...it, `=EĞERHATA(C${r}/E${r}; 0)`, `=C${r}+D${r}`, `=RANK(C${r}; C$2:C$${last})`]); });
  return { sheets: [sheet("Gol krallığı", rows, [{ w: 160 }, { w: 140 }, { w: 60, s: { al: "center", b: true } }, { w: 60, s: CENTER }, { w: 60, s: CENTER }, { w: 90, s: { al: "center", f: "number", d: 2 } }, { w: 70, s: CENTER }, { w: 60, s: CENTER }], {
    filter: { ref: `A1:H${last}`, crit: {} }, cf: [{ id: id("c"), ref: `C2:C${last}`, type: "bar", colors: ["#c4b5fd"] }],
    charts: [{ id: id("g"), type: "bar", ref: `'Gol krallığı'!A1:A${last};'Gol krallığı'!C1:D${last}`, title: "Gol ve asist", r: last + 1, c: 0, dx: 0, dy: 0, w: 560, h: 280, stacked: true }],
  })] };
}

export const TEMPLATES = [
  { key: "blank", name: "Boş tablo", icon: "file", tone: "#7c3aed", description: "Sıfırdan başlayın.", build: () => blankWorkbook() },
  { key: "dues", name: "Aidat takibi", icon: "users", tone: "#0d9488", description: "Ay ay ödeme kutuları, kalan borç.", build: dues },
  { key: "fixtures", name: "Fikstür", icon: "calendar", tone: "#2563eb", description: "Skor yazınca puan durumu güncellenir.", build: fixtures },
  { key: "budget", name: "Aylık bütçe", icon: "wallet", tone: "#16a34a", description: "Planlanan, gerçekleşen ve net.", build: budget },
  { key: "sponsors", name: "Sponsor takibi", icon: "handshake", tone: "#db2777", description: "Görüşme durumu, tahsilat, yenileme.", build: sponsors },
  { key: "attendance", name: "Yoklama", icon: "check", tone: "#d97706", description: "Haftalık katılım ve oran.", build: attendance },
  { key: "ledger", name: "Gelir gider defteri", icon: "book", tone: "#0891b2", description: "Yürüyen bakiye, kategori özeti.", build: ledger },
  { key: "standings", name: "Puan tablosu", icon: "trophy", tone: "#ca8a04", description: "Averaj, puan ve sıra.", build: standings },
  { key: "scorers", name: "Gol krallığı", icon: "ball", tone: "#9333ea", description: "Gol, asist ve maç başı.", build: scorers },
  { key: "equipment", name: "Malzeme listesi", icon: "box", tone: "#475569", description: "Stok, zimmet ve eksilen.", build: equipment },
];
