import { aggregate, applyView, boardProperty, convertProperty, csvToRows, formatNumber, groupRows, guessType, monthDays, moveToDay, moveValue, parseCsv, parseDate, parseNumber, presetFor, readCell, sumOf, toCsv, viewColumns } from "../src/lib/noteDb";
import { ancestorIds, dropPlan, pageTree, pushRecent, readRecent, sharedAncestor } from "../src/lib/pageTree";
import { COVERS, GALLERY, coverStyle, templateTree } from "../src/lib/pageTemplates";

const NOW = new Date(2027, 0, 6, 12); // Çarşamba
const PROPS = [
  { id: "durum", name: "Durum", type: "status", options: [{ id: "a", name: "Yapılacak", color: "gray" }, { id: "b", name: "Bitti", color: "green" }] },
  { id: "tutar", name: "Tutar", type: "number", format: "try" },
  { id: "tarih", name: "Tarih", type: "date" },
  { id: "etiket", name: "Etiket", type: "multi", options: [{ id: "x", name: "Saha", color: "blue" }, { id: "y", name: "Medya", color: "pink" }] },
  { id: "takim", name: "Takım", type: "team" },
  { id: "ok", name: "Onay", type: "checkbox" },
];
const REFS = { teams: { 1: { name: "Kartallar" }, 2: { hidden: true } }, people: {} };
const ROWS = [
  { id: 1, title: "Çınar", sort_order: 0, props: { durum: "b", tutar: 0.1, tarih: "2027-01-06", etiket: ["x"], takim: [1] } },
  { id: 2, title: "Ada", sort_order: 1, props: { durum: "a", tutar: 0.2, tarih: "2027-01-10T14:30", etiket: ["x", "y"], takim: [2], ok: true } },
  { id: 3, title: "Zil", sort_order: 2, props: {} },
];
const ids = (rows) => rows.map((r) => r.id).join("");
const view = (extra) => applyView(ROWS, extra, PROPS, REFS, { now: NOW });

test("sayı ve tarih Türkçe yazımla okunur", () => {
  expect(["1.250,50", "₺ 1.250", "1250.5", "1.250", "%12,5", "-3", "0.125", "abc", ""].map(parseNumber)).toEqual([1250.5, 1250, 1250.5, 1250, 12.5, -3, 0.125, null, null]);
  expect(formatNumber(1250.5, "try")).toBe("1.250,50 ₺");
  expect(["05.01.2027", "5/1/2027 9:30", "2027-01-05", "31.02.2027", "yarın"].map(parseDate)).toEqual(["2027-01-05", "2027-01-05T09:30", "2027-01-05", null, null]);
});

test("süzgeç: ve / veya, boş, seçim, tarih; değeri yazılmamış süzgeç satır gizlemez", () => {
  expect(ids(view({ filters: [{ prop: "durum", op: "is", value: ["b"] }] }))).toBe("1");
  expect(ids(view({ filters: [{ prop: "durum", op: "is_not", value: ["b"] }] }))).toBe("23");
  expect(ids(view({ filters: [{ prop: "tarih", op: "this_week" }] }))).toBe("12");
  expect(ids(view({ filters: [{ prop: "tarih", op: "today" }, { prop: "ok", op: "checked" }], match: "any" }))).toBe("12");
  expect(ids(view({ filters: [{ prop: "tarih", op: "today" }, { prop: "ok", op: "checked" }] }))).toBe("");
  expect(ids(view({ filters: [{ prop: "tutar", op: "gt", value: "0,15" }] }))).toBe("2");
  expect(ids(view({ filters: [{ prop: "tutar", op: "gt", value: "" }] }))).toBe("123");
  expect(ids(view({ filters: [{ prop: "takim", op: "empty" }] }))).toBe("3");
  expect(ids(view({ filters: [{ prop: "silinmis", op: "is", value: "x" }] }))).toBe("123");
});

test("arama gizli takım adını sızdırmaz; sıralamada boşlar sonda, seçenek sırası korunur", () => {
  expect(ids(applyView(ROWS, {}, PROPS, REFS, { query: "kartal" }))).toBe("1");
  expect(ids(view({ sorts: [{ prop: "title", dir: "asc" }] }))).toBe("213");
  expect(ids(view({ sorts: [{ prop: "durum", dir: "asc" }] }))).toBe("213");
  expect(ids(view({ sorts: [{ prop: "tutar", dir: "desc" }] }))).toBe("213");
});

test("gruplama ve pano taşıma", () => {
  expect(boardProperty({}, PROPS).id).toBe("durum");
  expect(groupRows(ROWS, PROPS[0]).map((g) => [g.label, g.rows.length])).toEqual([["Durum yok", 1], ["Yapılacak", 1], ["Bitti", 1]]);
  expect(groupRows(ROWS, PROPS[4], REFS, { showEmpty: false }).map((g) => g.label)).toEqual(["Takım yok", "Başka ilin takımı", "Kartallar"]);
  expect(moveValue(ROWS[1], PROPS[3], "x", { value: "y" })).toEqual(["y"]);
  expect(moveValue(ROWS[0], PROPS[3], "x", { value: null })).toBeNull();
  expect(moveValue(ROWS[0], PROPS[0], "b", { value: "a" })).toBe("a");
  expect(presetFor({ filters: [{ prop: "durum", op: "is", value: ["b"] }, { prop: "etiket", op: "is", value: ["y"] }] }, PROPS, { tutar: 5 })).toEqual({ durum: "b", etiket: ["y"], tutar: 5 });
});

test("alt toplam kuruş kaydırmaz", () => {
  expect(sumOf([0.1, 0.2])).toBe(0.3);
  expect(aggregate(ROWS, PROPS[1], "sum")).toBe("Toplam: 0,30 ₺");
  expect(aggregate(ROWS, PROPS[5], "percent_checked")).toBe("İşaretli yüzdesi: %33");
  expect(aggregate(ROWS, PROPS[0], "empty")).toBe("Boş: 1");
});

test("takvim pazartesiyle başlar; gün taşınınca saat korunur", () => {
  const days = monthDays(2027, 0, NOW);
  expect(days[0].key).toBe("2026-12-28");
  expect(days).toHaveLength(35);
  expect(days.filter((d) => d.today)).toHaveLength(1);
  expect(moveToDay("2027-01-10T14:30", "2027-01-12")).toBe("2027-01-12T14:30");
});

test("CSV: tırnak, ayırıcı, satır içi yeni satır; formül zararsız, telefon bozulmaz", () => {
  expect(parseCsv("\ufeffAd;Not\r\n\"A;B\";\"iki\nsatır \"\"x\"\"\"\r\n\r\n")).toEqual([["Ad", "Not"], ["A;B", "iki\nsatır \"x\""]]);
  expect(parseCsv("Ad,Tutar\nX,5")).toEqual([["Ad", "Tutar"], ["X", "5"]]);
  const props = [{ id: "t", name: "Tel", type: "phone" }, { id: "n", name: "Not", type: "text" }];
  const csv = toCsv([{ title: "=CMD()", props: { t: "+90 532 000 00 00", n: "@x" } }], props);
  expect(csv).toContain("'=CMD();+90 532 000 00 00;'@x");
  // İstisna yalnız hücrenin tamamı sayı ya da telefonsa: sayıyla başlayan formül korunur, geri okununca aynıdır.
  const risky = ["+1+cmd|' /C calc'!A0", "-2+3+cmd", "+90 532=HYPERLINK(1)", "- madde", " =A1"];
  const safe = ["-5", "+3,5", "-1.250,75", "+90 (532) 000-00-00"];
  const lines = toCsv([...risky, ...safe].map((title) => ({ title, props: {} })), []).split(/\r?\n/).slice(1).map((l) => l.replace(/^"|"$/g, ""));
  expect(lines.slice(0, risky.length).every((l) => l.startsWith("'"))).toBe(true);
  expect(lines.slice(risky.length).filter(Boolean)).toEqual(safe);
  expect(csvToRows(parseCsv(toCsv(risky.slice(0, 4).map((title) => ({ title, props: { t: "x" } })), props)), props).rows.map((r) => r.title)).toEqual(risky.slice(0, 4));
});

test("CSV gidiş-dönüş: aynı sütunlara aynı değerler yazılır; yeni sütunun türü tahmin edilir", () => {
  const props = PROPS.filter((p) => p.type !== "team");
  const back = csvToRows(parseCsv(toCsv(ROWS, props, REFS)), props);
  expect(back.added).toEqual([]);
  expect(back.rows.map((r) => r.props)).toEqual(ROWS.map((r) => { const { takim, ...rest } = r.props; return rest; }));
  const fresh = csvToRows([["Firma", "Ad", "Tutar", "Tarih", "E-posta", "Aşama"], ["F1", "A", "1.250 TL", "05.01.2027", "a@b.co", "Yeni"], ["F2", "B", "5", "06.01.2027", "", "Yeni"], ["F3", "C", "7", "", "", "Eski"], ["F4", "D", "8", "", "", "Eski"]]);
  expect(fresh.rows[0].title).toBe("A");
  expect(fresh.properties.map((p) => p.type)).toEqual(["text", "number", "date", "email", "select"]);
  expect(fresh.properties[1].format).toBe("try");
  expect(csvToRows([["Ad", "Tutar"], ["x", "çok"]], [PROPS[1]].map((p) => ({ ...p }))).skipped).toBe(1);
  expect(guessType(["0532 111 22 33"])).toBe("phone");
});

test("tür değişince değerler çevrilir; sütun sırası ve gizleme", () => {
  const { property, values } = convertProperty(PROPS[1], "text", ROWS);
  expect([property.type, values.get(1)]).toEqual(["text", "0,1"]);
  const back = convertProperty({ id: "m", name: "M", type: "text" }, "select", [{ id: 1, props: { m: "Kırmızı" } }, { id: 2, props: { m: "kırmızı" } }]);
  expect(back.property.options).toHaveLength(1);
  expect(back.values.get(1)).toBe(back.values.get(2));
  expect(viewColumns({ order: ["ok", "durum"], hidden: ["durum"] }, PROPS).slice(0, 2).map((p) => [p.id, p.hidden])).toEqual([["ok", false], ["durum", true]]);
  expect(readCell({ type: "url" }, "elitlig.com")).toBe("https://elitlig.com");
  expect(readCell({ type: "url" }, "javascript:alert(1)")).toBeNull();
});

const N = (id, extra = {}) => ({ id, title: `N${id}`, sort_order: id, access: "owner", ...extra });
test("sayfa ağacı: defter, deftersiz, paylaşılan; kopuk sayfa ve döngü çökmez", () => {
  const notes = [N(1, { notebook_id: 5 }), N(2, { parent_id: 1, notebook_id: 5 }), N(3), N(4, { parent_id: 99 }), N(5, { access: "editor", parent_id: 1, owner: {} }), N(6, { access: "viewer", owner: {} }), N(7, { parent_id: 8 }), N(8, { parent_id: 7 }), N(9, { archived: true })];
  const tree = pageTree(notes, [{ id: 5, name: "Lig" }]);
  expect(tree.areas[0].pages[0].children.map((c) => c.note.id)).toEqual([2, 5]);
  expect(tree.loose.map((n) => n.note.id)).toEqual([3]);
  expect(tree.shared.map((n) => n.note.id)).toEqual([6]);
  expect(ancestorIds(notes, 7)).toEqual([8, 7]);
});

test("bırakma: kendi altına olmaz, sıraya girer, derinlik ve paylaşım uyarısı", () => {
  const notes = [N(1, { shares_children: true }), N(2, { parent_id: 1 }), N(3, { notebook_id: 5 }), N(4, { page_type: "database" }), N(5, { page_type: "database" })];
  expect(dropPlan(notes, 1, { note: notes[1] })).toBeNull();
  expect(dropPlan(notes, 3, { note: notes[1] })).toEqual({ parent_id: 2 });
  expect(dropPlan(notes, 2, { note: notes[2] }, "before")).toEqual({ parent_id: null, notebook_id: 5, before_id: 3 });
  expect(dropPlan(notes, 2, { notebook: null })).toEqual({ parent_id: null, notebook_id: null });
  expect(dropPlan(notes, 4, { note: notes[4] })).toBeNull();
  expect(sharedAncestor(notes, 2).id).toBe(1);
  expect(sharedAncestor(notes, 3)).toBeNull();
});

test("son açılanlar: tekil, güncel adla; silinen düşer", () => {
  const list = pushRecent(pushRecent(pushRecent([], N(1)), N(2)), N(1));
  expect(list.map((r) => r.id)).toEqual([1, 2]);
  expect(readRecent(list, [N(1, { title: "Yeni ad" })]).map((r) => r.title)).toEqual(["Yeni ad"]);
});

test("şablonlar geçerli: sütun, görünüm ve satır değerleri tutarlı; kapaklar tanımlı", () => {
  const check = (node) => {
    if (node.page_type === "database") {
      const known = node.db_config.properties.map((p) => p.id);
      expect(new Set(known).size).toBe(known.length);
      node.db_config.views.forEach((v) => [v.group, v.date, ...(v.sorts || []).map((s) => s.prop), ...(v.filters || []).map((f) => f.prop)].filter(Boolean).forEach((id) => expect(known).toContain(id)));
      node.children.forEach((r) => Object.entries(r.props).forEach(([id, value]) => { const p = node.db_config.properties.find((x) => x.id === id); expect(p).toBeTruthy(); if (p.options) [].concat(value).forEach((v) => expect(p.options.map((o) => o.id)).toContain(v)); }));
    } else (node.children || []).forEach(check);
  };
  GALLERY.forEach((t) => { const tree = templateTree(t.key, NOW); expect(tree.title).toBeTruthy(); check(tree); if (tree.cover) expect(COVERS.map((c) => `grad:${c.key}`)).toContain(tree.cover); });
  expect(coverStyle("https://x.com/a.jpg#y=20").backgroundPosition).toBe("50% 20%");
});
