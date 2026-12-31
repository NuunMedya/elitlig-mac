import { occupancyData } from "../src/lib/planningUtils";
import {
  EMPTY_FILTER, RESULTS, bestHours, buildTeamRows, callbackPresets, change, dueText, fillText, filterTeams, missingVars, nextTeam, percent, shiftPeriod, slotsByDay, statusCounts, textVars,
} from "../src/views/planning/calldesk/callDeskUtils.js";

const now = new Date(2026, 11, 30, 14, 0);

test("sonuç tuşları 1-6 sıralı ve tekildir", () => {
  expect(RESULTS.map((item) => item.key)).toEqual(["1", "2", "3", "4", "5", "6"]);
  expect(new Set(RESULTS.map((item) => item.outcome)).size).toBe(6);
});

test("sıradaki takım: atlananlar sona kalır, tek takım kalınca boş döner", () => {
  const items = [{ team_id: 1 }, { team_id: 2 }, { team_id: 3 }];
  expect(nextTeam(items, 1, []).team_id).toBe(2);
  expect(nextTeam(items, 1, [2]).team_id).toBe(3);
  expect(nextTeam([{ team_id: 1 }], 1, [])).toBeFalsy();
});

test("hazır zamanlar ileridedir; gecikme metni doğru", () => {
  callbackPresets(now).forEach((item) => expect(item.at.getTime()).toBeGreaterThan(now.getTime()));
  expect(dueText(new Date(2026, 11, 30, 12, 0), now)).toEqual({ label: "12:00 · gecikti", late: true });
  expect(dueText(new Date(2026, 11, 31, 11, 0), now)).toEqual({ label: "Yarın 11:00", late: false });
});

test("metin değişkenleri dolar, eksikler söylenir", () => {
  const vars = textVars({ teamName: "Kartal SK", slot: { date: "2027-01-02", hour: 20, minute: 30, venue_name: "Elit Arena" } });
  expect(fillText("{takım} için {saat} {saha}", vars)).toBe("Kartal SK için 20:30 Elit Arena");
  expect(missingVars("{takım} {ben} {yetkili}", vars)).toEqual(["ben"]);
});

test("aynı takımın kayıtları tek satırda toplanır; son not görüşmeden gelir", () => {
  const rows = buildTeamRows({
    tasks: [
      { id: "a", kind: "match_request", status: "open", stage: "waiting_us", team_id: 7, team_name: "Batıkent SK", note: "Eski not", due_at: "2026-12-29T10:00:00Z", created_at: "2026-12-20T10:00:00Z", updated_at: "2026-12-30T10:00:00Z", assigned_to: 4, assigned_name: "Derya", options: [] },
      { id: "b", kind: "contact", status: "open", stage: "open", team_id: 7, team_name: "Batıkent SK", note: "", created_at: "2026-12-21T10:00:00Z", options: [] },
    ],
    leads: [{ id: "l", team_id: 7, team_name: "Batıkent SK", status: "waiting", note: "", slots: [], created_at: "2026-12-22T10:00:00Z" }],
    calls: [{ call_id: "c", team_id: 7, team_name: "Batıkent SK", outcome: "callback", note: "Pazartesi arayın", created_at: "2026-12-29T09:00:00Z" }],
  });
  expect(rows).toHaveLength(1);
  expect(rows[0].records).toHaveLength(3);
  expect(rows[0].last_note.text).toBe("Pazartesi arayın");
  expect(rows[0].assigned_name).toBe("Derya");
  expect(filterTeams(rows, { ...EMPTY_FILTER, assigned: "me" }, { me: 4, now })).toHaveLength(1);
  expect(filterTeams(rows, { ...EMPTY_FILTER, assigned: "me" }, { me: 5, now })).toHaveLength(0);
  expect(filterTeams(rows, { ...EMPTY_FILTER, query: "pazartesi" }, { me: 5, now })).toHaveLength(1);
  expect(statusCounts(rows).all).toBe(1);
});

test("dönem ve oran hesapları", () => {
  expect(percent(1, 3)).toBe(33);
  expect(percent(0, 0)).toBe(0);
  expect(shiftPeriod("week", "2026-12-30", 1)).toBe("2027-01-06");
  expect(change(5, 3).up).toBe(true);
  expect(change(3, 3).up).toBeFalsy();
  expect(bestHours([{ hour: 20, calls: 6, reached: 5, rate: 83 }, { hour: 9, calls: 1, reached: 1, rate: 100 }]).map((row) => row.hour)).toEqual([20]);
  expect(slotsByDay([{ date: "2027-01-02", hour: 20, minute: 0 }, { date: "2027-01-01", hour: 20, minute: 0 }]).map((day) => day.date)).toEqual(["2027-01-01", "2027-01-02"]);
});

test("doluluk: kapalı saat dolu sayılır, geçmiş gün hesaba katılmaz", () => {
  const day = (date, at, past) => ({ date, day: at, label: "Gün", date_label: date.slice(5), is_past: past, is_bookable: true });
  const board = { venue: { public_id: "v1", name: "Saha", grid: { days: [day("2026-12-28", 1, true), day("2026-12-29", 2, false)], times: [{ hour: 20, minute: 0, label: "20:00" }, { hour: 21, minute: 0, label: "21:00" }] } },
    cells: [{ date: "2026-12-29", day: 2, hour: 20, minute: 0, status: "closed", is_bookable: true }] };
  const { venues, hours } = occupancyData([board]);
  expect(venues[0].days.find((d) => d.date === "2026-12-28").total).toBe(0);
  expect(venues[0].days.find((d) => d.date === "2026-12-29")).toMatchObject({ total: 2, taken: 1 });
  expect(hours).toEqual([{ hour: 21, free: { "2026-12-29": 1 } }]);
  expect(occupancyData([])).toEqual({ venues: [], days: [], hours: [] });
});

test("24 saat açık sahanın 01:00 maçı aynı günün saatiyle yazılır", () => {
  const vars = textVars({ slot: { date: "2027-01-01", hour: 1, minute: 0, venue_name: "Elit Arena", starts_at: "2026-12-31T22:00:00.000Z" } });
  expect(fillText("{tarih} saat {saat}", vars)).toBe("1 Ocak Cuma saat 01:00");
});
