import { describe, expect, it, vi } from "vitest";

vi.mock("../src/api", () => ({ post: vi.fn() }));
import { unsentSessions } from "../src/lib/focusSync";
import { lastDays, minutesText, weeklyTotals } from "../src/lib/focusStats";

describe("odak eşitleme", () => {
  it("yalnız işaretten sonraki turları, sabit anahtarla gönderir", () => {
    const history = [{ at: "2026-11-20T10:00:00.000Z", minutes: 25, label: "B", todoId: 4 }, { at: "2026-11-19T10:00:00.000Z", minutes: 25, label: null }, { at: "2026-11-20T11:00:00.000Z", minutes: 0 }];
    const all = unsentSessions(history);
    expect(all.items.map((x) => [x.label, x.todo_id])).toEqual([[null, null], ["B", 4]]);
    expect(unsentSessions(history).items[0].client_key).toBe(all.items[0].client_key);
    expect(unsentSessions(history, Date.parse("2026-11-19T10:00:00.000Z")).items).toHaveLength(1);
    expect(unsentSessions(history, all.last).items).toHaveLength(0);
  });
  it("günlük ve haftalık toplam", () => {
    const daily = [{ day: "2026-11-15", minutes: 10 }, { day: "2026-11-16", minutes: 95 }];
    expect(lastDays(daily, 1)[0]).toMatchObject({ short: "Pzt", minutes: 95 });
    expect(weeklyTotals(daily).map((w) => w.minutes)).toEqual([10, 95]);
    expect(minutesText(95)).toBe("1 sa 35 dk");
  });
});
