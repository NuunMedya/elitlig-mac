import { describe, expect, it } from "vitest";
import { searchSources } from "../src/lib/paletteSearch";

describe("palet: etkinlik araması", () => {
  it("tekrarlanan etkinliği bir kez, sıradaki gününe bağlayarak gösterir", () => {
    const day = (n) => new Date(Date.now() + n * 86400000).toISOString();
    const empty = { todos: [], notes: [], contacts: [], sheets: [], ledger: [], projects: [], leads: [], chats: [], people: [] };
    const next = day(3);
    const out = searchSources({ ...empty, events: [{ id: 1, title: "Saha toplantısı", occurrence_start: day(-4) }, { id: 1, title: "Saha toplantısı", occurrence_start: day(10) }, { id: 1, title: "Saha toplantısı", occurrence_start: next }] }, "saha");
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ route: "agenda", arg: { date: next } });
  });
});
