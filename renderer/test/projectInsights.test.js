import {
  bestToKeep, callQueue, conversationsByLead, findDuplicates, groupByDue, groupConversations, highlight, minutesLabel, openBlockers, parseMinutes, projectHealth,
  reportHtml, reportText, rowNote, searchProject, sortRows, statusReport, stepDueText, weekPlan,
} from "../src/lib/projectInsights";

const T = "2026-12-30"; // çarşamba

test("satır notu: son görüşme; aramada eşleşen görüşme öne çıkar", () => {
  const map = conversationsByLead([
    { id: 1, lead_id: 5, type: "call", note: "Fiyat İSTEDİ", occurred_at: "2026-12-01T10:00:00Z" },
    { id: 2, lead_id: 5, type: "status", note: "Aşama", occurred_at: "2026-12-09T10:00:00Z" },
    { id: 3, lead_id: 5, type: "note", note: "Okulda", occurred_at: "2026-12-05T10:00:00Z" },
  ]);
  expect(map.get(5).map((a) => a.id)).toEqual([3, 1]);
  expect(rowNote({}, map.get(5)).note.id).toBe(3);
  expect(rowNote({}, map.get(5), "istedi")).toMatchObject({ matched: true, note: { id: 1 } });
  expect(rowNote({ last_note: { id: 9 } }, [], "x")).toEqual({ matched: false, note: { id: 9 } });
  expect(highlight("Fiyat İstedi", "istedi")).toEqual([{ text: "Fiyat ", hit: false }, { text: "İstedi", hit: true }]);
  expect(groupConversations([{ id: 1, lead: { id: 2 } }, { id: 2, lead: { id: 3 } }, { id: 3, lead: { id: 2 } }], "lead").map((g) => g.items.length)).toEqual([2, 1]);
});

test("yinelenen kişiler telefon, e-posta ve ada göre zincirlenir; tedarikte konu ayrılır", () => {
  const g = findDuplicates([
    { id: 1, name: "Ali", phone: "0532 111 22 33" }, { id: 2, name: "Ali Y.", phone: "+90 532 1112233", email: "a@b.c" }, { id: 3, name: "AY", email: "A@b.c" }, { id: 4, name: "Veli" },
    { id: 5, kind: "supplier", name: "X", item: "Kupa", phone: "0212 1112233" }, { id: 6, kind: "supplier", name: "X", item: "Forma", phone: "0212 1112233" },
  ]);
  expect(g).toHaveLength(1);
  expect(g[0].ids).toEqual([1, 2, 3]);
  expect(g[0].reasons.sort()).toEqual(["Aynı e-posta", "Aynı telefon"]);
  expect(bestToKeep([{ id: 1, contact_count: 1 }, { id: 2, contact_count: 3 }]).id).toBe(2);
});

test("arama sırası, sıralama ve vade grupları", () => {
  const now = new Date("2026-12-30T12:00:00");
  const leads = [{ id: 1, phone: "1", stage: "a", next_action_at: "2026-12-30T15:00:00" }, { id: 2, phone: "1", stage: "a", next_action_at: "2026-12-29T15:00:00" }, { id: 3, phone: "1", stage: "ok", next_action_at: "2026-12-29T15:00:00" }, { id: 4, phone: "1", stage: "a" }, { id: 5, stage: "a" }];
  expect(callQueue(leads, new Set(["ok"]), "due", now).map((l) => l.id)).toEqual([2, 1]);
  expect(callQueue(leads, new Set(["ok"]), "all", now)).toHaveLength(3);
  expect(sortRows([{ v: 2 }, { v: null }, { v: 10 }], (r) => r.v, "desc").map((r) => r.v)).toEqual([10, 2, null]);
  expect(groupByDue([{ due_date: "2026-12-01" }, { due_date: T }, { due_date: "2026-12-31" }, { due_date: "2027-01-03" }, { due_date: "2027-01-04" }, {}], T).map((g) => [g.key, g.items.length])).toEqual([["overdue", 1], ["today", 1], ["tomorrow", 1], ["week", 1], ["later", 1], ["none", 1]]);
});

test("süre okuma ve yazma, öncül adımlar", () => {
  expect(["90", "1:30", "1,5 sa", "2 saat 15 dk", "abc", ""].map(parseMinutes)).toEqual([90, 90, 90, 135, null, null]);
  expect(minutesLabel(135)).toBe("2 sa 15 dk");
  expect(openBlockers({ depends_on: [1, 2] }, [{ id: 1, status: "done" }, { id: 2, status: "todo" }]).map((s) => s.id)).toEqual([2]);
});

test("sağlık, haftalık plan ve durum raporu", () => {
  const steps = [{ id: 1, title: "Tesis", status: "todo", due_date: "2026-12-01" }, { id: 2, title: "<Kupa>", status: "done", done_at: "2026-12-29T10:00:00" }, { id: 3, title: "Afiş", status: "doing", due_date: "2027-01-02", phase_id: 1 }];
  const finance = { estimate_income: 1000, estimate_expense: 500, paid_expense: 600, pending_expense: 0, paid_income: 0 };
  const h = projectHealth({ steps, questions: [], finance, today: T });
  expect(h.level).toBe("risk");
  expect(h.items.find((x) => x.key === "budget").detail).toBe("Planlanan gider %20 aşıldı");
  expect(projectHealth({ steps: [], today: T }).level).toBe("good");
  const w = weekPlan({ steps, leads: [{ id: 9, name: "Ali", stage: "a", next_action_at: "2026-12-31T10:00:00" }], today: T });
  expect(w.overdue).toHaveLength(1);
  expect(w.days.map((d) => d.day)).toEqual(["2026-12-31", "2027-01-02"]);
  const r = statusReport({ project: { name: "Kupa", end_date: "2027-01-09" }, steps, phases: [{ id: 1, name: "Tanıtım" }], finance, today: T });
  expect(r.summary).toEqual(expect.arrayContaining([["İlerleme", "%33 (1/3 adım)"], ["Süren aşama", "Tanıtım"]]));
  expect(reportText(r)).toContain("• Afiş".replace("• ", "• 2 Oca: "));
  expect(reportHtml(r)).toContain("&lt;Kupa&gt;");
});

test("proje içinde arama: Türkçe harf, telefon ve not", () => {
  const data = { leads: [{ id: 1, name: "Işıl Kara", phone: "0532 111 22 33" }], steps: [{ id: 2, title: "Kara liste" }], questions: [], activities: [{ id: 3, lead_id: 1, type: "call", note: "kara gün" }, { id: 4, type: "status", note: "kara" }] };
  expect(searchProject(data, "kara").map((g) => [g.key, g.total])).toEqual([["leads", 1], ["steps", 1], ["notes", 1]]);
  expect(searchProject(data, "IŞIL")[0].items[0].id).toBe(1);
  expect(searchProject(data, "11122")[0].key).toBe("leads");
  expect(searchProject(data, "k")).toEqual([]);
});

test("biten adım gecikmiş görünmez", () => {
  const late = () => "2 gün gecikti";
  expect(stepDueText({ due_date: "2026-12-28", status: "todo" }, late)).toBe("2 gün gecikti");
  expect(stepDueText({ due_date: "2026-12-28", status: "done" }, late)).toBe("28 Ara");
  expect(stepDueText({ status: "todo" }, late)).toBe("");
});
