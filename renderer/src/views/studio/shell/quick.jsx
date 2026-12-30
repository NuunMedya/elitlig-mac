// Yeni düzen · HIZLI DÜĞMELER: anahtar → { etiket, simge, durum, eylem } (Studio'nun railCtx'i üstünden).
import { startTimer, stopTimer, timerOf } from "../shortcuts/wkit";
import { SCOREBOARD_VARIANTS } from "../../../lib/studio/graphics/variants";
import { ON_AIR_SLOTS, onAirPatch, sponsorHas } from "../../../lib/studio/manageBroadcast";
import { getMacros } from "../shortcuts/macros";
import { fireMacroButton } from "../shortcuts/wGenel";
import { keyText } from "../settings/settings";
import { buildInfoCard } from "../../../lib/studio/infoCards";
import { PANELS, QUICK, panelDef, quickDef } from "./shellModel";

const SILENCE = "shell:silence";
const mem = { sponsor: 0, score: null };

/** Sessize alma: 5 sn sonra kendiliğinden açılır; tekrar basınca hemen açılır. */
export function silence(ctx, sec = 5) {
  const A = ctx.mixer;
  if (!A?.setKillAll) return;
  if (timerOf(SILENCE)) { stopTimer(SILENCE, true, () => A.setKillAll(false)); return; }
  if (A.killAll) { A.setKillAll(false); return; }
  A.setKillAll(true);
  startTimer(SILENCE, sec * 1000, () => A.setKillAll(false));
}

export function sponsorState(g) {
  const desk = g?.desk;
  const list = (desk?.sponsors || []).filter((s) => sponsorHas(s, "lower_third") || ON_AIR_SLOTS.some((x) => sponsorHas(s, x.key)));
  const on = desk?.state?.onAir && (!desk.onAirEndsAt || desk.onAirEndsAt > Date.now()) ? desk.state.onAir : null;
  const slotOf = (s) => (sponsorHas(s, "lower_third") ? "lower_third" : ON_AIR_SLOTS.find((x) => sponsorHas(s, x.key))?.key);
  return {
    list, cur: on ? list.find((s) => Number(s.id) === Number(on.sponsorId)) || { name: "Sponsor" } : null, busy: Boolean(desk?.saving),
    show: (s) => desk.save(onAirPatch(s, slotOf(s), "default"), `${s.name} yayında.`),
    off: () => desk.save({ onAir: null }, "Sponsor yayından kaldırıldı."),
    next() { if (this.list.length) { const s = this.list[mem.sponsor % this.list.length]; mem.sponsor += 1; this.show(s); } },
  };
}

export function scorebugState(g) {
  const cur = g?.scorebugVariant;
  const on = Boolean(cur && cur !== "off");
  if (on) mem.score = cur;
  return { on, toggle: () => g.setScorebugVariant(on ? "off" : mem.score || SCOREBOARD_VARIANTS.find((v) => v.key !== "off")?.key) };
}

/** Düğmenin görünümü ve işi. Bilinmeyen (silinmiş makro / sahne) → null. */
export function quickView(key, ctx) {
  if (key.startsWith("mk:")) {
    const m = getMacros().find((x) => x.id === key.slice(3));
    return m ? { label: m.name || "Makro", icon: "zap", run: () => fireMacroButton(ctx, m) } : null;
  }
  if (key.startsWith("sc:")) {
    const s = (ctx.scenes || []).find((x) => x.id === key.slice(3));
    return s ? { label: s.name, icon: "layers", on: ctx.sceneTile.programId === s.id, run: () => ctx.sceneTile.onPreview(s.id) } : null;
  }
  if (key.startsWith("pn:")) {
    const p = panelDef(key.slice(3));
    return p ? { label: `${p.label} paneli`, icon: p.icon, run: () => ctx.openPanel(p.key) } : null;
  }
  const d = quickDef(key);
  if (!d) return null;
  const g = ctx.g?.matchId ? ctx.g : null;
  const kbd = d.hk && ctx.hotkeys?.[d.hk]?.[0] ? keyText(ctx.hotkeys[d.hk][0]) : null;
  const noMatch = "Önce maç seç";
  const v = { label: d.label, icon: d.icon, kbd };
  if (d.info) {
    const on = Boolean(g?.info && g.info.id === d.info && (!g.info.until || g.info.until > Date.now()));
    const card = g && ctx.match ? buildInfoCard(d.info, { data: g.league?.data, live: ctx.match }) : null;
    return { ...v, on, label: on ? `${d.label}: kaldır` : v.label, off: !g ? noMatch : !on && !card && "Bu bilgi henüz yok", run: () => (on ? g.hideInfo() : g.showInfo(card, { id: d.info, corner: "tr", sec: 15 })) };
  }
  const M = ctx.music;
  const noMusic = !M?.tracks?.length && "Müzik listesi boş; Ses panelinden şarkı ekle";
  const sounding = Boolean(M?.playing && M.now.status !== "paused");
  switch (key) {
    case "mcal": return { ...v, on: sounding, icon: sounding ? "pause" : "play", label: sounding ? "Müziği duraklat" : M?.playing ? "Müziğe devam et" : v.label, off: noMusic, run: () => M.toggle() };
    case "msonra": return { ...v, off: noMusic, run: () => M.next() };
    case "monce": return { ...v, off: noMusic, run: () => M.prev() };
    case "mrast": return { ...v, off: noMusic, run: () => M.random() };
    case "mkis": return { ...v, on: Boolean(M?.ducked), label: M?.ducked ? "Müziğin sesini aç" : v.label, off: !M?.playing && "Müzik çalmıyor", run: () => M.setDuck() };
    case "mdur": return { ...v, off: !M?.playing && "Müzik çalmıyor", run: () => M.stop() };
    case "saat": {
      const f = ctx.matchFlow, b = f?.pause || f?.next;
      return { ...v, on: Boolean(f?.pause), icon: f?.pause ? "pause" : "play", label: b ? b.label : v.label, off: !ctx.match ? noMatch : (!b && "Maç bitti") || (f.busy && "Kaydediliyor"), run: () => f.run(b) };
    }
    case "golev": return { ...v, off: !ctx.event.live && "Önce maçı başlat", run: () => ctx.goal("home") };
    case "goldep": return { ...v, off: !ctx.event.live && "Önce maçı başlat", run: () => ctx.goal("away") };
    case "yayina": return { ...v, off: !ctx.transition.canTake && "Sırada bir şey yok", run: () => ctx.transition.take() };
    case "yerel": { const r = ctx.live.localRec, on = Boolean(r?.enabled); return { ...v, on, label: `Bilgisayara kayıt: ${on ? "açık" : "kapalı"}`, off: !r && "Bu bilgisayarda kayıt yok", run: () => r.set(!on) }; }
    case "songol": return { ...v, off: !ctx.replay.list?.length && "Henüz tekrar yok", run: () => ctx.replay.playLatest() };
    case "an": return { ...v, off: !ctx.live.onAir && "Yayın ya da prova açıkken çalışır", run: () => ctx.moment() };
    case "var": return { ...v, on: ctx.var.active, label: ctx.var.active ? "VAR'dan çık" : ctx.var.previewing ? "VAR sırada" : v.label, run: () => ctx.var.toggle() };
    case "mik": return { ...v, on: !ctx.mic.muted, icon: ctx.mic.muted ? "micOff" : "mic", label: ctx.mic.muted ? "Mikrofon kapalı" : "Mikrofon açık", run: () => ctx.mic.toggle() };
    case "sus": return { ...v, warn: Boolean(ctx.mixer?.killAll), label: ctx.mixer?.killAll ? "Sesi aç" : v.label, off: !ctx.mixer?.setKillAll && "Ses karıştırıcı hazır değil", run: () => silence(ctx) };
    case "spon": {
      // Önce web'den yüklenen görsel ve videolar (seçilen biçimde, sırayla); yoksa eski logo bandı.
      const A = g?.sponsorAir, s = sponsorState(g), on = Boolean(A?.cur || s.cur), media = A?.items || [];
      return { ...v, on, label: on ? "Sponsoru kaldır" : v.label, off: !g ? noMatch : !on && !media.length && !s.list.length ? "Bu maçta sponsor yok" : s.busy && "Kaydediliyor",
        run: () => { if (A?.cur) A.hide(); else if (s.cur) s.off(); else if (media.length) { A.show(media[mem.sponsor % media.length]); mem.sponsor += 1; } else s.next(); } };
    }
    case "alt": return { ...v, on: Boolean(g?.subtitle?.onAir), off: !g && noMatch, run: () => g.setSubtitleOnAir(!g.subtitle?.onAir) };
    case "bol": return { ...v, off: !ctx.live.onAir && "Yayın ya da prova açıkken çalışır", run: () => ctx.chapter.add() };
    case "muz": return { ...v, on: Boolean(ctx.goalMusic?.playing), label: ctx.goalMusic?.playing ? "Müziği kes" : v.label, off: !ctx.goalMusic && noMatch, run: () => (ctx.goalMusic.playing ? ctx.goalMusic.stop() : ctx.goalMusic.play()) };
    case "siy": { const on = ctx.pgmFx.kind === "black"; return { ...v, warn: on, label: on ? "Siyahtan çık" : v.label, run: () => ctx.pgmFx.set(on ? null : "black") }; }
    case "sko": { const s = scorebugState(g); return { ...v, on: s.on, off: !g && noMatch, run: s.toggle }; }
    case "olay": return { ...v, off: !ctx.event.live && "Önce maçı başlat", run: () => ctx.openEvent() };
    case "sonsahne": return { ...v, off: !ctx.transition.lastSceneName && "Önceki sahne yok", run: () => ctx.transition.lastScene() };
    case "dis": return { ...v, warn: ctx.outMute.on, label: ctx.outMute.on ? "Hoparlörü aç" : v.label, run: () => ctx.outMute.toggle() };
    case "roband": return { ...v, on: Boolean(g?.interview?.onAir), off: !g && noMatch, run: () => g.setInterviewOnAir(!g.interview?.onAir) };
    case "rokay": { const i = ctx.interview; return { ...v, warn: Boolean(i?.recording), label: i?.recording ? "Kaydı bitir" : v.label, off: i?.recording ? false : (!i?.available && "Bu bilgisayarda kayıt yok") || (!ctx.live.onAir && "Yayın ya da prova açıkken çalışır"), run: () => (i.recording ? i.stop() : i.start()) }; }
    case "led": return { ...v, on: ctx.led.live, label: ctx.led.live ? "LED'i normale döndür" : v.label, off: !ctx.led.available && "LED ekranı bu bilgisayarda açılamıyor", run: () => ctx.led.toggleLive() };
    case "tam": return { ...v, run: () => ctx.fullscreen("program") };
    case "foto": return { ...v, run: () => ctx.screenshot("program") };
    case "bas": return { ...v, run: () => ctx.ready.go("start") };
    case "dev": return { ...v, run: () => ctx.ready.go("break") };
    case "bit": return { ...v, run: () => ctx.ready.go("end") };
    default: return null;
  }
}

const GROUP_OF = { muz: "Müzik", olay: "Maç", var: "Maç", sko: "Ekrana kart", alt: "Ekrana kart", spon: "Ekrana kart", roband: "Ekrana kart", bas: "Ekrana kart", dev: "Ekrana kart", bit: "Ekrana kart" };
/** Eklenebilecek düğmeler (düzenleme kipi): hazırlar, makrolar, sahneler. */
export function quickCatalog(ctx, used) {
  return [
    ...["Yayın", "Müzik", "Maç", "Ekrana kart"].map((title) => ({ title, items: QUICK.filter((q) => (q.group || GROUP_OF[q.key] || "Yayın") === title).map((q) => ({ key: q.key, label: q.label, icon: q.icon })) })),
    { title: "Panel aç", items: PANELS.map((p) => ({ key: `pn:${p.key}`, label: `${p.label} paneli`, icon: p.icon })) },
    { title: "Makrolar", items: getMacros().map((m) => ({ key: `mk:${m.id}`, label: m.name || "Makro", icon: "zap" })) },
    { title: "Sahneler", items: (ctx.scenes || []).map((s) => ({ key: `sc:${s.id}`, label: s.name, icon: "layers" })) },
  ].map((g) => ({ ...g, items: g.items.filter((i) => !used.includes(i.key)) })).filter((g) => g.items.length);
}
