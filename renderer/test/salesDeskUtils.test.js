// @vitest-environment jsdom
import { OUTCOMES, buildRows, fillSales, filterSlots, fitsWish, groupInventory, guessMapping, hoursText, keyAllowed, missingIn, nextPerson, parsePaste, preferredText, telLink, whatsappLink, dayCompact, isNight, slotTitle, leaguesOf, pickLeague } from "../src/views/planning/sales/salesUtils.js";
import { sheetRows } from "../src/views/planning/sales/sheetRows.js";

const slot = (extra) => ({ key: `${extra.venue_id || 1}:${extra.date}:${extra.hour}:0`, venue_id: 1, venue_name: "Elit Arena", district: "", minute: 0, status: "open", priority: 50, fee: null, hold: null, ...extra });

test("sonuç tuşları 1-9 sıralı ve tekildir", () => {
  expect(OUTCOMES.map((item) => item.key).join("")).toBe("123456789");
  expect(new Set(OUTCOMES.map((item) => item.outcome)).size).toBe(9);
});

test("sıradaki kişi: atlanan sona kalır; ileri saatli ve başkasının aradığı gelmez", () => {
  const queue = [{ kind: "team", id: 1 }, { kind: "prospect", id: 1 }, { kind: "team", id: 2, claimed_by: "Can" }, { kind: "team", id: 3, group: "later" }, { kind: "team", id: 4 }];
  expect(nextPerson(queue, "team:1", [])).toMatchObject({ kind: "prospect", id: 1 });
  expect(nextPerson(queue, "team:1", ["prospect:1"]).id).toBe(4);
  expect(nextPerson(queue, "team:4", ["team:1", "prospect:1"])).toMatchObject({ kind: "team", id: 1 });
  expect(nextPerson([queue[2], queue[3]], "", [])).toBeNull();
});

test("yazı alanında ve pencere açıkken kısayol çalışmaz", () => {
  const field = document.createElement("textarea");
  expect(keyAllowed({ target: field }, false)).toBe(false);
  expect(keyAllowed({ target: document.body }, true)).toBe(false);
  expect(keyAllowed({ target: document.body, ctrlKey: true }, false)).toBe(false);
  expect(keyAllowed({ target: document.body }, false)).toBe(true);
});

test("metin: seçilen saat işlenir, eksik bilgi uydurulmaz", () => {
  const person = { name: "Kartal SK", contact_name: "Ali Kaya" };
  expect(fillSales("Merhaba {yetkili}, {takim} için {saat}, {saha}, {ucret}", { person, slot: slot({ date: "2027-01-02", hour: 20, fee: 1500 }), me: "Ada" })).toBe("Merhaba Ali, Kartal SK için 2 Ocak Cumartesi 20:00, Elit Arena, 1.500 TL");
  const bare = fillSales("Merhaba {yetkili}, {saat} ücret {ucret}", { person: { name: "Kartal SK" } });
  expect(bare).toBe("Merhaba, [saat] ücret [ücret]");
  expect(missingIn(bare)).toEqual(["[saat]", "[ücret]"]);
  expect(dayCompact("2027-01-02")).toBe("2 Oca Cmt");
});

test("telefon bağlantıları ülke koduyla kurulur, bozuk numarada boş döner", () => {
  expect(telLink("0532 111 22 33")).toBe("tel:+905321112233");
  expect(whatsappLink("+90 532 111 22 33", "a b")).toBe("https://wa.me/905321112233?text=a%20b");
  expect(telLink("123")).toBe("");
});

test("vitrin: rakip bekleyen önce, isteğe uyan en üstte; süzgeçler", () => {
  const items = [slot({ date: "2027-01-02", day: 6, hour: 20 }), slot({ date: "2027-01-05", day: 2, hour: 21, status: "half", priority: 40, venue_id: 2, district: "Mamak" }), slot({ date: "2027-01-03", day: 7, hour: 19, status: "half", priority: 90 })];
  expect(groupInventory(items).half.map((item) => item.day)).toEqual([7, 2]);
  expect(groupInventory(items, [{ day: 2, hour: 20 }]).half.map((item) => item.day)).toEqual([2, 7]);
  expect(fitsWish(items[0], [])).toBeNull();
  expect(filterSlots(items, { range: "weekend" })).toHaveLength(2);
  expect(filterSlots(items, { district: "Mamak" })).toHaveLength(1);
  expect(filterSlots(items, { range: "tomorrow" }, new Date(2027, 0, 1, 23))).toHaveLength(1);
});

test("boş saat listesi: tutulan saat girmez, düz metinde yıldız olmaz", () => {
  const items = [slot({ date: "2027-01-02", hour: 21 }), slot({ date: "2027-01-02", hour: 20, status: "half", district: "Çankaya" }), slot({ date: "2027-01-02", hour: 22, hold: { id: 1 } })];
  expect(hoursText(items, { city: "Ankara" })).toContain("*2 Ocak Cumartesi*\nElit Arena");
  expect(hoursText(items, { city: "Ankara" })).toContain("20:00 (rakip hazır)");
  const plain = hoursText(items, { city: "Ankara", style: "plain" });
  expect(plain).not.toMatch(/\*|22:00/);
  expect(plain.startsWith("ANKARA BOŞ MAÇ SAATLERİ")).toBe(true);
  expect(hoursText([items[2]])).toBe("");
});

test("içe aktarma: Excel yapıştırma, ayraçsız satır ve başlık eşlemesi", () => {
  const rows = parsePaste("Takım Adı\tGSM\tKaptan\tİlçe\nYıldız FK\t0532 000 00 01\tAli\tMamak\n\nMavi\t05320000002\t\t");
  const map = guessMapping(rows);
  expect(map).toEqual({ header: true, mapping: ["team_name", "phone", "contact_name", "district"] });
  expect(buildRows(rows, map)).toEqual([{ team_name: "Yıldız FK", phone: "0532 000 00 01", contact_name: "Ali", district: "Mamak" }, { team_name: "Mavi", phone: "05320000002" }]);
  const loose = parsePaste("Mavi Şimşek 0541 000 00 00\nKartal - 05420000000");
  expect(loose).toEqual([["Mavi Şimşek", "0541 000 00 00"], ["Kartal", "05420000000"]]);
  expect(guessMapping(loose)).toEqual({ header: false, mapping: ["team_name", "phone"] });
  // Telefon ilk sütundaysa takım adıyla karışmaz.
  expect(guessMapping([["05320000001", "Yıldız FK", "Ali Kaya"]]).mapping).toEqual(["phone", "team_name", "contact_name"]);
  expect(preferredText([{ day: 2, hour: 21 }, { day: 6, hour: null }])).toBe("Salı 21:00, Cumartesi");
});

test("çalışma kitabı satırlara çevrilir; boş sayfa ve boş satır atlanır", () => {
  expect(sheetRows({ sheets: [{ cells: {} }, { cells: { A1: { v: "Takım" }, C1: { v: "Tel" }, A3: { v: "'=x" }, C3: { v: 5321112233 } } }] })).toEqual([["Takım", "", "Tel"], ["=x", "", "5321112233"]]);
});

test("gece saatleri akşamdan sonra gelir ve isteğe uyar", () => {
  const night = (hour, date = "2027-01-02") => ({ key: `${date}:${hour}`, venue_id: 1, venue_name: "Saha", date, day: 6, hour, minute: 0, status: "open" });
  const { open } = groupInventory([night(0), night(23), night(19)]);
  expect(open[0].venues[0].slots.map((slot) => slot.hour)).toEqual([19, 23, 0]);
  expect(hoursText([night(0), night(23)])).toMatch(/23:00, 00:00 \(gece, 3 Ocak\)/);
  expect(fitsWish(night(0), [{ day: 6, hour: 23 }])).toBe(true);
  // 00:30'da dünün gecesi "Bugün" süzgecinde kalır.
  expect(filterSlots([night(1, "2027-01-01")], { range: "today" }, new Date(2027, 0, 2, 0, 30))).toHaveLength(1);
});

test("lig seçimi: tek sezon kendiliğinden gelir, çoksa görevli seçer", () => {
  const items = [{ league_id: 1, season_id: 11, league_name: "A", season_name: "x" }, { league_id: 2, season_id: 21, league_name: "B", season_name: "y" }, { league_id: 2, season_id: 22, league_name: "B", season_name: "z" }];
  expect(leaguesOf(items).map((item) => item.name)).toEqual(["A", "B"]);
  expect(pickLeague(items, "1")).toEqual({ league_id: "1", season_id: "11" });
  expect(pickLeague(items, "2")).toEqual({ league_id: "2", season_id: "" });
});

test("gece saati takvim günüyle birlikte yazılır", () => {
  expect(slotTitle({ date: "2027-01-01", hour: 1, minute: 0 })).toBe("1 Ocak Cuma gecesi 01:00 (2 Ocak)");
  expect(slotTitle({ date: "2027-01-31", hour: 0, minute: 30 })).toBe("31 Ocak Pazar gecesi 00:30 (1 Şubat)");
  expect(slotTitle({ date: "2027-01-01", hour: 23, minute: 0 })).toBe("1 Ocak Cuma 23:00");
  expect(fillSales("{saat} için", { slot: { date: "2027-01-01", hour: 1, minute: 0 } })).toBe("1 Ocak Cuma gecesi 01:00 (2 Ocak) için");
});

test("gece kararı sunucunun saatine göredir: 24 saat açık sahada 01:00 aynı gündür", () => {
  const at = { date: "2027-01-01", hour: 1, minute: 0 };
  expect(isNight({ ...at, starts_at: "2027-01-01T22:00:00.000Z" })).toBe(true);
  expect(isNight({ ...at, starts_at: "2026-12-31T22:00:00.000Z" })).toBe(false);
  expect(isNight({ ...at, label: "01.01 Cuma 01:00" })).toBe(false);
  expect(isNight({ ...at, label: "1 Ocak Cuma gecesi 01:00 (2 Ocak)" })).toBe(true);
  expect(isNight(at)).toBe(true);
  expect(slotTitle({ ...at, starts_at: "2026-12-31T22:00:00.000Z" })).toBe("1 Ocak Cuma 01:00");
  const all = (hour) => ({ key: `${hour}`, venue_id: 1, venue_name: "Saha", date: "2027-01-01", day: 5, hour, minute: 0, status: "open", label: `01.01 Cuma ${hour}` });
  expect(groupInventory([all(20), all(1)]).open[0].venues[0].slots.map((slot) => slot.hour)).toEqual([1, 20]);
});
