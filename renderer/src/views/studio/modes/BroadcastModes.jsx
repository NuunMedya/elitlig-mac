// Yayın Stüdyosu — YAYIN MODLARI: TEKRAR · VAR · RÖPORTAJ · ÖZET (sözleşme: ./index.js).
//
// Her mod kendi dok sekmesinde kurulur; içerik seçilince (tekrar satırı / açı, sekmedeki
// "Önizlemeye al", R / V) mod ÖNİZLEME'ye çizilir [önizleme-geçiş: sekme açmak önizlemeyi değiştirmez]
// (previewOverride). GEÇİŞ (Studio › take) önizlemedeki yükü seçilen geçişle PROGRAM'a verir
// (programOverride: geçişi, ek katmanları ve grafikleri kendisi çizer),
// "Canlıya dön" sahneye geri geçer. Karıştırıcı yalnız şunu yapar:
//   önizleme: previewOverride ? previewOverride.draw(pctx, { width, height, now }) : sahne
//   program:  programOverride ? programOverride.draw(ctx, { width, height, now, drawBase }) : sahne + grafikler
// drawBase(ctx): program SAHNESİNİ grafiksiz çizer (geçişin öbür ucu);
// verilmezse engine.drawScene, o da yoksa yayına alma anındaki kare dondurulur.
import React, { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { MODES, MODE_IDLE, isOnAirState, modeOf, modeReducer, modeTransitionAt, normalizeModeSettings } from "../../../lib/studio/modes";
import { DEFAULT_BRANDING } from "../../../lib/studio/stinger";
import { drawReplayBadge } from "../../../lib/studio/scorebug";
import { useCanvasImage } from "../useCompositor";
import { drawGraphicsSafe } from "../scenes/graphicsBridge";
import { useVar } from "../var/useVar";
import { drawExtras, drawModeGraphics, makeScratch, paintTransition } from "./drawModes";
import { useReplayMode } from "./useReplayMode";
import { clampRate, deckKeyAction } from "../../../lib/studio/replayDeck";
import { useInterviewMode } from "./useInterviewMode";
import { useHighlightMode } from "./useHighlightMode";
import ModeTab, { ModeControl } from "./ModeTab";
import logoInline from "../../../assets/elitlig-beyaz.png?inline";
import "./modes.css";

const NOOP = () => {};
const passiveApi = (api) => ({ ...api, setPreview: NOOP, clearPreview: NOOP });
const asSources = (s) => (Array.isArray(s) ? { list: s, runtimeRef: null } : { list: s?.list || [], runtimeRef: s?.runtimeRef || null, programIds: s?.programIds || null });

// [önizleme-geçiş] takeRef: Studio'nun tek GEÇİŞ işlevi (önizleme → program). Sekmelerdeki
// "Yayına al" da onu çağırır; yoksa (Studio dışı kullanım) kip doğrudan yayına alınır.
export function useBroadcastModes({ engine, live, g, sources, scenes, settings, audio, replays, toast, ask, matchId: matchIdProp, imagesRef: imagesRefProp, takeRef = null, nav = null } = {}) {
  const matchId = matchIdProp ?? live?.match?.id ?? null;
  const src = asSources(sources);
  const cfg = useMemo(() => normalizeModeSettings(settings?.value), [settings?.value]);
  const onChangeRef = useRef(settings?.onChange);
  onChangeRef.current = settings?.onChange;
  const setCfg = useCallback((fn) => onChangeRef.current?.((prev) => {
    const cur = normalizeModeSettings(prev);
    return typeof fn === "function" ? fn(cur) : { ...cur, ...fn };
  }), []);
  const [state, dispatchState] = useReducer(modeReducer, MODE_IDLE);
  const stateRef = useRef(state);
  stateRef.current = state;
  // Eşzamanlı durum: yükleyip aynı anda GEÇİŞ (önizleme → program) güncel durumu okur [önizleme-geçiş].
  const dispatch = useCallback((action) => { stateRef.current = modeReducer(stateRef.current, action); dispatchState(action); }, []);
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const say = useCallback((m, o) => toastRef.current?.(m, o || { tone: "warn" }), []);

  /* ───────── marka, görseller, grafikler ───────── */
  const branding = g?.branding || DEFAULT_BRANDING;
  const defaultLogo = useCanvasImage(logoInline, { inline: true });
  const brandLogo = useCanvasImage(g?.branding?.logoUrl || null);
  const homeLogo = useCanvasImage(live?.logos?.home || null);
  const awayLogo = useCanvasImage(live?.logos?.away || null);
  const logo = brandLogo || defaultLogo;
  const brandRef = useRef(null);
  brandRef.current = { logo, branding };
  const ownImages = useRef({});
  ownImages.current = { logo, home: homeLogo, away: awayLogo, branding };
  const imagesRef = imagesRefProp || ownImages;
  const gRef = useRef(g);
  gRef.current = g;
  const snapshotOf = () => gRef.current?.snapshotRef?.current || gRef.current?.snapshot || null;

  const airMode = isOnAirState(state) ? state.air : null;
  const previewMode = state.preview;

  /* ───────── mod denetleyicileri ───────── */
  const endRef = useRef(() => {});
  const setReplayRate = useCallback((v) => setCfg((c) => ({ ...c, rate: clampRate(v) })), [setCfg]);
  const rm = useReplayMode({
    replays, rate: cfg.rate, setRate: setReplayRate, audio, between: cfg.between, brandRef,
    onFinished: () => endRef.current(), onError: (m) => say(m, { tone: "error", timeout: 5000 }), previewing: previewMode === "tekrar",
    sources: src.list, runtimeRef: src.runtimeRef, squads: live?.squads || null,
  });
  const setVarSettings = useCallback((fn) => setCfg((c) => ({ ...c, var: typeof fn === "function" ? fn(c.var) : fn })), [setCfg]);
  const vr = useVar({
    settings: cfg.var, onSettings: setVarSettings, replays: replays?.replays || [], sources: src.list, runtimeRef: src.runtimeRef, audio,
    onAir: airMode === "var", previewing: previewMode === "var", brandRef, onError: (m) => say(m),
  });
  const im = useInterviewMode({ matchId, g, encoding: Boolean(engine?.active), toast, scene: cfg.interview, sources: src.list, runtimeRef: src.runtimeRef, brandRef, drawProgram: engine?.drawScene || null });
  const hm = useHighlightMode({ matchId, live, audio, imagesRef, onAir: airMode === "ozet", previewing: previewMode === "ozet", onFinished: () => endRef.current() });

  // Ses bağlamı: yayındaki moda göre yönlendirme.
  const setAirMode = audio?.setAirMode;
  useEffect(() => { setAirMode?.(airMode); }, [airMode, setAirMode]);

  /* ───────── çizim ───────── */
  const ctrl = useRef(null);
  ctrl.current = { rm, vr, im, hm, cfg, src };
  const drawFull = useCallback((mode, ctx, W, H, now, target) => {
    const { rm: R, vr: V, im: I, hm: Hm, cfg: C, src: S } = ctrl.current;
    const layers = C.layers[mode];
    if (mode === "tekrar") (target === "program" ? R.drawProgram : R.drawPreview)(ctx, W, H, now);
    else if (mode === "var") V.draw(ctx, W, H, now);
    else if (mode === "roportaj") I.draw(ctx, W, H, now);
    else if (mode === "ozet") Hm.draw(ctx, W, H, now);
    drawExtras(ctx, W, H, layers, mode, S.list, S.runtimeRef?.current, now);
    const ev = mode === "tekrar" ? R.event(target) : null;
    drawModeGraphics(ctx, W, H, snapshotOf(), layers, mode, drawGraphicsSafe, ev ? { replayEvent: ev } : null);
    if (mode === "tekrar") { if (target === "program") R.drawProgramTop(ctx, W, H, now); else drawReplayBadge(ctx, W); }
  }, []);

  const scratch = useMemo(makeScratch, []);
  const frozenRef = useRef(null);
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const drawBase = useCallback((ctx, W, H, now, info) => {
    if (info?.drawBase) info.drawBase(ctx);
    else if (engineRef.current?.drawScene) engineRef.current.drawScene(ctx, W, H, now);
    else if (frozenRef.current) ctx.drawImage(frozenRef.current, 0, 0, W, H);
    else { ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); }
    const snap = snapshotOf();
    if ((info?.drawBase || engineRef.current?.drawScene) && drawGraphicsSafe && snap) {
      try { drawGraphicsSafe(ctx, { width: W, height: H, now: Date.now() }, snap); } catch { /* yoksay */ }
    }
  }, []);

  const previewOverride = useMemo(() => (previewMode ? {
    id: `mode:${previewMode}`, label: modeOf(previewMode).label, mode: previewMode, graphics: false,
    draw: (ctx, { width, height, now = performance.now() }) => drawFull(previewMode, ctx, width, height, now, "preview"),
  } : null), [previewMode, drawFull]);

  const air = state.air && state.stage !== "idle" ? state.air : null;
  const programOverride = useMemo(() => (air ? {
    id: `mode:${air}`, label: modeOf(air).label, mode: air, graphics: false,
    draw: (ctx, info = {}) => {
      const W = info.width || ctx.canvas.width;
      const H = info.height || ctx.canvas.height;
      const now = info.now ?? performance.now();
      const s = stateRef.current;
      if (!s.air) { drawBase(ctx, W, H, now, info); return; }
      const at = modeTransitionAt(s, now);
      const toMode = (c) => drawFull(s.air, c, W, H, now, "program");
      if (!at) { toMode(ctx); return; }
      const base = (c) => drawBase(c, W, H, now, info);
      if (at.dir === "in") paintTransition(ctx, W, H, at, s.from ? (c) => drawFull(s.from, c, W, H, now, "program") : base, toMode, scratch, brandRef.current);
      else paintTransition(ctx, W, H, at, toMode, base, scratch, brandRef.current);
    },
  } : null), [air, drawBase, drawFull, scratch]);

  /* ───────── yayına al / canlıya dön ───────── */
  // Geçiş bitince durum ilerler.
  useEffect(() => {
    const tr = state.transition;
    if (!tr) return undefined;
    const t = setTimeout(() => dispatch({ type: "tick", now: performance.now() }), Math.max(0, tr.startedAt + tr.ms - performance.now()) + 16);
    return () => clearTimeout(t);
  }, [state.transition]);

  // Yayından çıkan modun temizliği (geçiş bittikten sonra).
  const lastAir = useRef(null);
  useEffect(() => {
    const cleanup = (prev) => {
      const { rm: R, im: I, hm: Hm } = ctrl.current;
      if (prev === "tekrar") R.stop(false);
      // Röportaj bandı burada kapatılmaz: bant yalnız Röportaj sekmesindeki anahtarla açılır / kapanır.
      if (prev === "roportaj" && I.scene.autoRecord && I.iv.recording) I.iv.stop();
      if (prev === "ozet") { try { Hm.el.pause(); } catch { /* yoksay */ } }
    };
    if (state.stage === "onair") {
      if (lastAir.current && lastAir.current !== state.air) cleanup(lastAir.current);
      lastAir.current = state.air;
    } else if (state.stage === "idle") {
      if (lastAir.current) cleanup(lastAir.current);
      lastAir.current = null;
    }
  }, [state.stage, state.air]);

  const freeze = useCallback(() => {
    const p = engineRef.current?.program;
    if (engineRef.current?.drawScene || !p?.width) return;
    const c = frozenRef.current || document.createElement("canvas");
    c.width = p.width; c.height = p.height;
    try { c.getContext("2d").drawImage(p, 0, 0); frozenRef.current = c; } catch { frozenRef.current = null; }
  }, []);

  /**
   * Kipi yayına al. payload: önizlemenin yükü (lib/studio/previewTake › planTake) —
   * tekrarda yayına AYNEN o gider (klip, açı, giriş / çıkış, görünüm, hız) [önizleme-geçiş].
   */
  const takeToAir = useCallback(async (transition, modeArg, payload) => {
    const s = stateRef.current;
    const mode = modeArg || s.preview;
    if (!mode) { say("Önce bir modu (Tekrar / VAR / Röportaj / Özet) önizlemeye al."); return false; }
    const { rm: R, vr: V, im: I, hm: Hm, cfg: C } = ctrl.current;
    if (s.air === mode && (s.stage === "onair" || s.stage === "entering")) {
      if (mode === "tekrar") return R.start(payload); // yayındayken: önizlemedeki yeni tekrar yayındakinin yerine
      return true;
    }
    if (mode === "tekrar") { const ok = await R.start(payload); if (!ok) return false; }
    if (mode === "var") V.onStart();
    if (mode === "ozet" && !Hm.ready) { say("Önce özeti oluştur (Özet sekmesi)."); return false; }
    if (mode === "roportaj") {
      if (!I.ready) { say("Ayrı röportaj sahnesi kurulmadı: bandı yayındaki sahnenin üstüne Röportaj sekmesindeki “Bant” anahtarıyla aç."); return false; }
      if (I.scene.autoRecord && !I.iv.recording && engineRef.current?.active) I.iv.start(I.scene.label, { band: false });
    }
    if (!s.air) freeze();
    dispatch({ type: "take", mode, transition: transition || C.transition, now: performance.now() });
    return true;
  }, [freeze, say]);

  const endOnAir = useCallback((transition) => {
    const s = stateRef.current;
    if (!s.air || s.stage === "leaving") return;
    dispatch({ type: "end", transition: transition || ctrl.current.cfg.transition, now: performance.now() });
  }, []);
  endRef.current = () => endOnAir();

  const setPreview = useCallback((mode) => dispatch({ type: "preview", mode }), []);
  const clearPreview = useCallback((mode) => dispatch({ type: "clearPreview", mode }), []);

  /* ───────── kısayollar / dış işlevler ───────── */
  // [önizleme-geçiş] Hiçbiri doğrudan yayına vermez: içerik ÖNİZLEME'ye yüklenir, yayına
  // yalnız GEÇİŞ (Studio › take) alır — önizlemede ne varsa o.
  /** Tekrarı (seçilen açılarla) önizlemeye yükle. */
  const loadReplay = useCallback((replay, opts) => {
    if (!ctrl.current.rm.load(replay, opts)) { say("Bu tekrarın oynatılabilir açısı yok."); return false; }
    setPreview("tekrar");
    return true;
  }, [say, setPreview]);
  /** Pozisyonun seçili açılarını önizlemeye gönder (rate: isteğe bağlı hız). */
  const sendToPreview = useCallback((replay, opts) => {
    if (!ctrl.current.rm.sendToPreview(replay, opts)) { say("Bu pozisyonun oynatılabilir açısı yok."); return false; }
    setPreview("tekrar");
    return true;
  }, [say, setPreview]);
  /** Son tekrarı önizlemeye yükle (R). */
  const loadLatest = useCallback(() => {
    if (!ctrl.current.rm.loadLatest()) { say("Henüz tekrar yok: GOL'e bas ya da ÖNEMLİ AN (B) ile kaydet."); return false; }
    setPreview("tekrar");
    return true;
  }, [say, setPreview]);
  /** Eski "Tekrar kuyruğu": pozisyonlar arası liste yok — ilk pozisyon (seçili açılarıyla) önizlemeye. */
  const loadQueue = useCallback((list) => {
    if (!ctrl.current.rm.loadQueue(list)) { say("Oynatılabilir açı yok."); return false; }
    setPreview("tekrar");
    return true;
  }, [say, setPreview]);
  /** VAR (V): yayındaysa canlıya döner, değilse önizlemeye alınır. */
  const toggleVar = useCallback(() => {
    const s = stateRef.current;
    if (s.air === "var" && s.stage !== "leaving") { endOnAir(); return "end"; }
    setPreview("var");
    return "preview";
  }, [endOnAir, setPreview]);
  const openReplay = loadReplay;
  /** Önizlemenin yükü (eşzamanlı): kip önizlemedeyse { mode, payload }, değilse null. */
  const previewNow = useCallback(() => {
    const mode = stateRef.current.preview;
    if (!mode) return null;
    return { mode, payload: mode === "tekrar" ? ctrl.current.rm.payload() : null };
  }, []);
  /** Yayındaki kip (eşzamanlı): { mode, stage, payload } ya da null. */
  const airNow = useCallback(() => {
    const s = stateRef.current;
    if (!s.air || s.stage === "idle") return null;
    return { mode: s.air, stage: s.stage, payload: s.air === "tekrar" ? ctrl.current.rm.airPayload() : null };
  }, []);
  const takeRefRef = useRef(takeRef);
  takeRefRef.current = takeRef;
  /** Sekmedeki "Yayına al": önizlemede bu kip varsa tek GEÇİŞ yoluyla yayına, değilse önizlemeye. */
  const takeMode = useCallback((mode) => {
    if (stateRef.current.preview !== mode) { setPreview(mode); return false; }
    const t = takeRefRef.current?.current;
    if (t) { t(); return true; }
    return takeToAir(null, mode, previewNow()?.payload);
  }, [previewNow, setPreview, takeToAir]);

  /* ───────── tekrar destesi tuşları (J / K / L, ←/→, +/−, 1–6, A / S, Enter, Esc) ───────── */
  // Tekrar önizlemede ya da yayındayken (ve "tekrar tuşları" açıkken) stüdyo kısayollarından
  // önce yakalanır: rakamlar hız, L ileri vb. Odak bir deste yüzeyindeyse (data-deck) o deste,
  // değilse program yayındaysa program, değilse önizleme. G (gol) sonrası tuşa dokunulmaz.
  const lastKeyRef = useRef({ key: "", at: 0 });
  useEffect(() => {
    const onKey = (e) => {
      const prev = lastKeyRef.current;
      lastKeyRef.current = { key: String(e.key || "").toLowerCase(), at: performance.now() };
      const { rm: R } = ctrl.current;
      const s = stateRef.current;
      const inReplay = s.preview === "tekrar" || (s.air === "tekrar" && s.stage !== "idle" && s.stage !== "leaving");
      if (!R.keysOn || !inReplay || (e.repeat && !/^Arrow/.test(e.key))) return;
      if (prev.key === "g" && performance.now() - prev.at < 2500) return;
      if (document.querySelector(".modal-backdrop, .st-pop, .st-set")) return;
      // [2.33] Tam ekran gösterimde Esc yalnız tam ekranı kapatır (canlıya dönmez).
      if (e.key === "Escape" && document.querySelector(".st-fs")) return;
      const host = e.target?.closest?.("[data-deck]");
      const act = deckKeyAction(e, { focused: Boolean(host) });
      if (!act) return;
      if (act.type === "take" && s.preview !== "tekrar") return;
      const want = host?.dataset?.deck;
      const d = want && R.decks[want]?.active ? R.decks[want] : R.focusedDeck;
      const take = () => { const t = takeRefRef.current?.current; if (t) t(); else takeToAir(null, "tekrar", R.payload()); };
      if (R.runKey(act, d, { take, live: () => endOnAir() })) { e.preventDefault(); e.stopPropagation(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [endOnAir, takeToAir]);

  /* ───────── sekmeler ───────── */
  // Tekrar listesinde satır / açı / kuyruk seçmek önizlemeyi tekrara alır (sütun kipinde de) [önizleme-geçiş].
  const rmApi = useMemo(() => ({
    ...rm,
    setCursor: (v) => { rm.setCursor(v); setPreview("tekrar"); },
    // Açı seçmek önizlemeyi DEĞİŞTİRMEZ; yalnız "ÖNİZLEMEYE GÖNDER" (sendToPreview) değiştirir.
    sendToPreview: (r, o) => { const ok = rm.sendToPreview(r, o); if (ok) setPreview("tekrar"); return ok; },
    load: (r, o) => { const ok = rm.load(r, o); if (ok) setPreview("tekrar"); return ok; },
    // Yan yana tekrar: açılar bölünmüş ekranda önizlemeye.
    openSplit: (r, angles, o) => { const ok = rm.openSplit(r, angles, o); if (ok) setPreview("tekrar"); return ok; },
  }), [rm, setPreview]);
  const api = {
    state, cfg, setCfg, setReplayRate, takeToAir, takeMode, endOnAir, setPreview, clearPreview, airMode, previewMode,
    rm: rmApi, vr, im, hm, replays, sources: src, scenes, live, g, audio, engine, toast, ask, matchId, imagesRef, brandRef,
    openSettings: nav?.openSettings || null, openControl: nav?.openControl || null,
  };
  const apiRef = useRef(api);
  apiRef.current = api;
  const tabs = MODES.map((m) => ({
    key: m.key,
    label: m.label,
    icon: m.icon,
    count: airMode === m.key ? "●" : m.key === "tekrar" ? (replays?.replays?.length || null) : null,
    // Sekme / sütun açmak önizlemeyi değiştirmez (tüm kiplerde pasif) [önizleme-geçiş];
    // önizleme yalnız içerik seçilince ya da "Önizlemeye al" ile değişir.
    render: (opts) => <ModeTab key={m.key} mode={m.key} api={opts?.passive ? passiveApi(apiRef.current) : apiRef.current} />,
  }));

  // [2.33] Özet / Röportaj'ın yan sütunları Kontrol merkezinde (ModeControl).
  const controls = {
    ozet: () => <ModeControl api={apiRef.current} mode="ozet" />,
    roportaj: () => <ModeControl api={apiRef.current} mode="roportaj" />,
  };

  return {
    tabs,
    controls,
    previewOverride,
    programOverride,
    takeToAir,
    endOnAir,
    isOnAir: Boolean(airMode),
    airMode,
    previewMode,
    stage: state.stage,
    setPreview,
    clearPreview,
    openReplay,
    // [önizleme-geçiş] yükleyiciler (önizlemeye) + eşzamanlı önizleme / yayın durumu (Studio › take)
    loadReplay, loadLatest, loadQueue, sendToPreview, previewNow, airNow,
    replay: { loadLatest, loadQueue, stop: () => endOnAir(), playing: airMode === "tekrar", index: rm.player.index, total: rm.player.total, item: rm.player.item },
    // Önizleme ekranındaki tekrar düzenleyicisi (modes/ReplayPreviewOverlay): yakınlaştır / kaydır,
    // zaman çizelgesi, giriş–çıkış noktası, hız. rate: ağır çekim (yayında anında uygulanır).
    // decks: önizleme / program destesi (yayındaki tekrarın canlı denetimi: hız, sar, yakınlaştır, açı).
    replayEditor: {
      rm: rmApi, rate: cfg.rate, setRate: setReplayRate, sources: src.list, previewing: previewMode === "tekrar", onAir: airMode === "tekrar",
      decks: rm.decks, focus: rm.focus, setFocus: rm.setFocus, live: () => endOnAir(), keysOn: rm.keysOn, setKeysOn: rm.setKeysOn,
    },
    // [2.33] vr: VAR çerçeveleri (ayarlar, setSlot) — önizleme kaplaması (VarOverlay) bunu kullanır.
    var: { toggle: toggleVar, preview: () => setPreview("var"), active: airMode === "var", previewing: previewMode === "var", vr },
    interview: im.iv,
    highlights: hm.hl,
    micWarning: airMode === "var" && audio ? !audio.micMuted && !audio.killAll : false,
    settings: cfg,
  };
}
