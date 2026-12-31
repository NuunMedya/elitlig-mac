import { cleanPins, layoutSections, togglePin } from "../src/lib/sectionLayout";

const S = [
  { key: "a", label: "A" }, { key: "b", label: "B" },
  { key: "c", label: "C", more: true, group: "Bir", badge: 3 }, { key: "d", label: "D", more: true, group: "İki", alert: 2 },
  { key: "e", label: "E", more: true, group: "Bir" }, { key: "x", label: "X", more: true, hidden: true },
];
const keys = (list) => list.map((s) => s.key);

test("öndekiler, gruplu Diğer ve bekleyen sayısı", () => {
  const out = layoutSections(S, { active: "c" });
  expect(keys(out.front)).toEqual(["a", "b"]);
  expect(out.groups.map((g) => [g.label, keys(g.items)])).toEqual([["Bir", ["c", "e"]], ["İki", ["d"]]]);
  expect([out.current.key, out.count, out.alert]).toEqual(["c", 5, true]);
});

test("sabitlenen öne geçer; geçersiz, gizli ve fazla sabit yok sayılır", () => {
  const out = layoutSections(S, { pins: ["d", "yok", "x", "a"], active: "d" });
  expect(keys(out.front)).toEqual(["a", "b", "d"]);
  expect([out.current, out.count, out.alert]).toEqual([null, 3, false]);
  expect(cleanPins(S, "bozuk")).toEqual([]);
  expect(togglePin(["c"], "c")).toEqual([]);
  expect(togglePin(["1", "2", "3"], "c")).toEqual(["1", "2", "3"]);
});

test("dar ekranda sığmayan Diğer'e iner", () => {
  const out = layoutSections(S, { pins: ["c"], max: 2 });
  expect([keys(out.front), keys(out.rest)]).toEqual([["a", "b"], ["c", "d", "e"]]);
});
