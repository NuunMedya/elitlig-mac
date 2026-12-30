import { describe, expect, it, vi } from "vitest";
import { uploadToYoutube } from "../src/views/studio/highlightYoutube";
import { buildHighlight, publishHighlight } from "../src/views/studio/shortcuts/hlStore";
import { __resetLocal, setLocal } from "../src/views/studio/shortcuts/localStore";
import { guestLists, guestNotes, titleForMoment } from "../src/lib/studio/interview";
import { INFO_TYPES, infoSceneQuery } from "../src/lib/studio/infoCards";

const ok = (data) => ({ ok: true, data });
const nap = () => Promise.resolve();

describe("özet → YouTube", () => {
  it("bitene dek parça gönderir, kopunca oturumu sürdürür", async () => {
    const push = [ok({ state: "uploading", offset: 5, size: 10 }), { ok: false, offline: true }, ok({ state: "processing" })];
    const api = {
      startHighlightYoutube: vi.fn().mockResolvedValueOnce(ok({ state: "uploading", offset: 0, size: 10 })).mockResolvedValueOnce(ok({ state: "uploading", offset: 5, size: 10 })),
      pushHighlightYoutube: vi.fn(() => Promise.resolve(push.shift())),
    };
    expect(await uploadToYoutube(api, 7, { title: "T" }, () => {}, nap)).toEqual({ ok: true, state: "processing" });
    expect(api.startHighlightYoutube).toHaveBeenCalledTimes(2);
  });
  it("kalıcı hatada durur; yerinde sayarsa sonsuza dek denemez", async () => {
    const bad = { ok: false, error: { status: 429, code: "YOUTUBE_UPLOAD_LIMIT", message: "Sınır doldu" } };
    expect(await uploadToYoutube({ startHighlightYoutube: async () => bad }, 7, {}, () => {}, nap)).toMatchObject({ ok: false, error: "Sınır doldu" });
    const stuck = ok({ state: "uploading", offset: 0, size: 10, retry: true });
    expect((await uploadToYoutube({ startHighlightYoutube: async () => stuck, pushHighlightYoutube: async () => stuck }, 7, {}, () => {}, nap)).ok).toBe(false);
  });
  const hlOf = (over = {}) => ({ server: { item: null }, build: vi.fn(async () => ({ ok: true, file: { name: "a.mp4" } })), upload: vi.fn(async () => ({ ok: true })), publishYoutube: vi.fn(async () => ({ ok: true })), ...over });
  const args = { plan: { segments: [] }, meta: {}, live: { match: { id: 7 }, score: { home: 1, away: 0 } }, imagesRef: { current: {} } };
  it("özet bitince kendiliğinden sayfaya ve YouTube'a gider", async () => {
    __resetLocal();
    const hl = hlOf();
    await buildHighlight({ hl, ...args });
    expect(hl.upload).toHaveBeenCalledWith({ name: "a.mp4" });
    expect(hl.publishYoutube).toHaveBeenCalledWith({ title: "", privacy: "public" });
  });
  it("var olan özet için sorar; vazgeçilirse yalnız oluşturur. Seçenek kapalıysa hiç yüklemez", async () => {
    __resetLocal();
    const hl = hlOf({ server: { item: { id: 1 } } });
    await buildHighlight({ hl, ...args, ask: async () => false });
    expect(hl.build).toHaveBeenCalled();
    expect(hl.upload).not.toHaveBeenCalled();
    setLocal("hlPublish", { site: false });
    const h2 = hlOf();
    await buildHighlight({ hl: h2, ...args });
    expect(h2.upload).not.toHaveBeenCalled();
    __resetLocal();
  });
  it("YouTube olmazsa özetin sayfada olduğunu söyler", async () => {
    const r = await publishHighlight({ hl: hlOf({ publishYoutube: async () => ({ ok: false, error: "Sınır doldu" }) }), matchId: 7, to: { youtube: true } });
    expect(r).toMatchObject({ ok: false, error: "Özet maç sayfasında. YouTube'a yüklenemedi: Sınır doldu" });
  });
});

describe("röportaj", () => {
  const live = {
    status: "yayinlanmis", homeName: "A", awayName: "B", score: { home: 2, away: 1 }, squads: { home: [{ id: 1, name: "Ali", number: 9 }, { id: 2, name: "Can" }], away: [{ id: 3, name: "Ege" }] },
    events: [{ olay_kodu: "GOAL_OPEN", oyuncu_id: 1, dakika: 12 }, { olay_kodu: "GOAL_OPEN", oyuncu_id: 1, dakika: 40 }, { olay_kodu: "ASSIST", oyuncu_id: 2 }, { olay_kodu: "PENALTY_MISS_GOAL", oyuncu_id: 3 }],
  };
  it("öne çıkanlar önce golcü", () => {
    const l = guestLists(live);
    expect(l.star.map((p) => [p.name, p.note])).toEqual([["Ali", "2 gol"], ["Can", "1 asist"]]);
    expect(l.away).toHaveLength(1);
  });
  it("notlar ve başlık maçtan", () => {
    expect(guestNotes(live, { playerId: 1, side: "home" }, { matches: 10, goals: 8 })).toEqual(["Bu maçta 2 gol attı (12', 40')", "Takımı 2-1 kazandı", "Ligde 10 maçta 8 gol attı"]);
    expect(titleForMoment(live)).toBe("MAÇ SONU RÖPORTAJI");
    expect(titleForMoment({ status: "canli", phase: "halftime" })).toBe("DEVRE ARASI RÖPORTAJ");
  });
});

describe("içerik kartları ve bildirim", () => {
  it("her kartın grubu var; ikinci oyuncu isteyen kart ikisi seçilmeden sorgu yapmaz", () => {
    expect(new Set(INFO_TYPES.map((t) => t.key)).size).toBe(INFO_TYPES.length);
    expect(INFO_TYPES.every((t) => t.group)).toBe(true);
    const vs = INFO_TYPES.find((t) => t.second).key;
    expect(infoSceneQuery(vs, { player: { id: 1 } })).toBeNull();
    expect(infoSceneQuery(vs, { player: { id: 1 }, player2: { id: 2 } }).opts).toEqual({ playerId: 1, playerId2: 2 });
  });
});
