// Yayın Stüdyosu · YAYIN GRAFİKLERİ kancası.
//
//   const g = useGraphics({ matchId, live });
//   drawGraphics(ctx, { width, height, now }, g.snapshotRef.current);   // her karede
//
// Programdaki grafik (skorboard çeşidi, altyazı, röportaj bandı, sahne bazlı
// görünürlük g.visibility) stüdyoya özgü durumdur (maç başına localStorage;
// bir maçtaki değişiklik başka maça yazılmaz). "Web ile eşitle" açıkken seçilen
// çeşit / röportaj modu PUT overlay-status ile OBS'teki web kaplamasına da
// yazılır. Altyazı satırları ve röportaj konukları yayın masasından
// (broadcast-state) gelir; web /altyazi ve /skoroverlay ile ortaktır.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import logoInline from "../../../assets/elitlig-beyaz.png?inline";
import { useToast } from "../../../components/ui";
import { friendlyError } from "../../../lib/studio/manage";
import {
  INTERVIEW_VARIANTS, addHeadlinePatch, currentLedMode, currentOverlayMode, editAt, interviewPatch, moveItem, removeAt,
} from "../../../lib/studio/manageBroadcast";
import {
  VISIBILITY_KEYS, buildGraphicsSnapshot, normalizeNotices, normalizeThemes, normalizeVisibility, normalizeVisibilityValue, patchMatchGraphics, preloadImages, readMatchGraphics, snapshotImageUrls,
} from "../../../lib/studio/graphics";
import { LED_MODES, SCOREBOARD_VARIANTS, initialViewFor, isWebVariant, normalizeLedMode, normalizeVariant } from "../../../lib/studio/graphics/variants";
import { applyPackageToSnapshot, findPackage, materializePackage } from "../../../lib/studio/graphics/packages";
import { qrOverlay } from "../../../lib/studio/links";
import { useDesk } from "../manage/useDesk";
import { usePackageStore } from "./packageStore";
import * as api from "./graphicsApi";
import { useBranding } from "./useBranding";
import { useLeague } from "./useLeague";
import { useSponsorAir } from "./useSponsorAir";

// Yayın görünümü (bu bilgisayarda, bütün maçlarda): olay bildirimleri, altyazıda istatistik.
// themes: 2.39'dan kalan seçim; yalnız maçta grafik paketi yokken kullanılır.
const LOOK_KEY = "studio.airLook.v1";
const readLook = () => { let v = null; try { v = JSON.parse(localStorage.getItem(LOOK_KEY) || "null"); } catch { /* yoksay */ } return { themes: normalizeThemes(v?.themes), goalCard: v?.goalCard !== false, tickerStats: v?.tickerStats !== false, notices: normalizeNotices(v?.notices) }; };


export function useGraphics({ matchId, live } = {}) {
  const toast = useToast();
  const id = Number(matchId) > 0 ? Number(matchId) : null;
  const brand = useBranding(id);
  const desk = useDesk(id);
  const match = live?.match && Number(live.match.id) === id ? live.match : null;

  /* ------------------------------ yerel durum ------------------------------ */
  // Bellekteki durum hangi maçın olduğunu taşır: maç değişince eski maçın
  // durumu yeni maçın kaydına asla yazılmaz (ilk karede bile).
  const [store, setStore] = useState(() => ({ id, v: readMatchGraphics(id) }));
  const local = store.id === id ? store.v : readMatchGraphics(id);
  const [variantSince, setVariantSince] = useState(() => Date.now());
  const [subtitleEpoch, setSubtitleEpoch] = useState(() => Date.now());
  const [interviewSince, setInterviewSince] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setStore({ id, v: readMatchGraphics(id) }); setVariantSince(Date.now()); }, [id]);
  const patchLocal = useCallback((patch) => setStore((cur) => ({ id, v: patchMatchGraphics(id, patch, { base: cur.id === id ? cur.v : undefined }) })), [id]);

  const syncWeb = local.syncWeb !== false;
  const serverOverlay = match ? currentOverlayMode(match) : null;
  const variant = normalizeVariant(local.variant || serverOverlay || "scoreboard");
  const ledMode = normalizeLedMode(local.ledMode || (match ? currentLedMode(match) : "scoreboard"));

  // Başka bir reji web modunu değiştirdiyse (eşitleme açıkken) programı da izle.
  const lastServer = useRef(null);
  useEffect(() => {
    if (!serverOverlay) return;
    if (lastServer.current && lastServer.current !== serverOverlay && syncWeb && serverOverlay !== local.variant && serverOverlay !== "interview") {
      patchLocal({ variant: serverOverlay });
      setVariantSince(Date.now());
    }
    lastServer.current = serverOverlay;
  }, [serverOverlay]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -------------- ilk açılış: skorboard ve LED "Maç öncesi" kartıyla başlar -------------- */
  // Maç bu bilgisayarda ilk kez açılınca (kayıtta initView yok) ve maç başlamamışsa program grafiği ve
  // LED "Maç öncesi" görünümüyle başlar; eşitleme açıksa web kaplaması / LED de aynı moda alınır.
  // Operatör skorboarda geçince seçim maç başına saklanır (yeniden açılışta korunur).
  const initDone = useRef(null);
  useEffect(() => {
    if (!id || !match || initDone.current === id) return;
    initDone.current = id;
    const cur = readMatchGraphics(id);
    if (cur.initView) return;
    const view = cur.variant || cur.ledMode ? null : initialViewFor(match);
    patchLocal({ initView: Date.now(), ...(view ? { variant: view, ledMode: view } : {}) });
    if (!view) return;
    setVariantSince(Date.now());
    if (cur.syncWeb === false) return;
    lastServer.current = view;
    Promise.all([api.setOverlayStatus(id, view), api.setLedStatus(id, view)]).then(() => live?.refresh?.()).catch(() => {});
  }, [id, match]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ------------------------------ skorboard / LED ------------------------------ */
  const setScorebugVariant = useCallback(async (key, { web = syncWeb } = {}) => {
    const v = normalizeVariant(key);
    patchLocal({ variant: v });
    setVariantSince(Date.now());
    if (!web || !id || !isWebVariant(v)) return true;
    lastServer.current = v;
    const res = await api.setOverlayStatus(id, v);
    if (!res.ok) { toast(friendlyError(res, "Web skorboard modu değiştirilemedi (stüdyoda uygulandı)."), { tone: "warn", timeout: 5000 }); return false; }
    live?.refresh?.();
    return true;
  }, [id, live, patchLocal, syncWeb, toast]);

  const setLedMode = useCallback(async (key) => {
    const k = normalizeLedMode(key);
    if (!id) return false;
    setBusy(true);
    const res = await api.setLedStatus(id, k);
    setBusy(false);
    if (!res.ok) { toast(friendlyError(res, "LED ekran içeriği değiştirilemedi."), { tone: "error", timeout: 6000 }); return false; }
    patchLocal({ ledMode: k });
    toast(`LED ekran: ${LED_MODES.find((m) => m.key === k)?.label || k}.`, { tone: "success" });
    live?.refresh?.();
    return true;
  }, [id, live, patchLocal, toast]);

  const setSyncWeb = useCallback((on) => patchLocal({ syncWeb: Boolean(on) }), [patchLocal]);

  /* ------------------------- sahne bazlı görünürlük ------------------------- */
  const visibility = useMemo(() => normalizeVisibility(local.visibility), [local.visibility]);
  /** setVisibility("subtitle", "all" | [sceneId…]) — yalnız bu maç. */
  const setVisibility = useCallback((key, value) => {
    if (!VISIBILITY_KEYS.includes(key)) return;
    setStore((cur) => {
      const base = cur.id === id ? cur.v : readMatchGraphics(id);
      const vis = { ...normalizeVisibility(base.visibility), [key]: normalizeVisibilityValue(value) };
      return { id, v: patchMatchGraphics(id, { visibility: vis }, { base }) };
    });
  }, [id]);

  /* --------------------------------- altyazı --------------------------------- */
  const subtitleSettings = desk.state.subtitle;
  const lines = subtitleSettings.customHeadlines || [];
  const setSubtitleOnAir = useCallback((on) => {
    patchLocal({ subtitleOnAir: Boolean(on) });
    if (on) setSubtitleEpoch(Date.now());
  }, [patchLocal]);
  const saveLines = useCallback((next, note) => desk.save({ subtitle: { customHeadlines: next, sections: { custom: true } } }, note), [desk]);
  const addLine = useCallback((tag, text) => {
    const patch = addHeadlinePatch(subtitleSettings, tag, text);
    if (!patch) { toast("Satır boş ya da en çok sayıya ulaşıldı (20).", { tone: "warn" }); return Promise.resolve(false); }
    return desk.save(patch, "Altyazı satırı eklendi.");
  }, [desk, subtitleSettings, toast]);
  const removeLine = useCallback((i) => saveLines(removeAt(lines, i), "Satır kaldırıldı."), [lines, saveLines]);
  const moveLine = useCallback((i, dir) => saveLines(moveItem(lines, i, dir)), [lines, saveLines]);
  const editLine = useCallback((i, patch) => saveLines(editAt(lines, i, patch)), [lines, saveLines]);
  const setSubtitleSettings = useCallback((patch, note) => desk.save({ subtitle: patch }, note), [desk]);

  /* --------------------------------- röportaj --------------------------------- */
  const iv = desk.state.interview;
  const interviewStyle = INTERVIEW_VARIANTS.some((v) => v.key === iv.variant) ? iv.variant : "classic";
  const setInterviewOnAir = useCallback(async (on, { web = syncWeb } = {}) => {
    patchLocal({ interviewOnAir: Boolean(on), ...(on ? { webBefore: variant } : {}) });
    if (on) setInterviewSince(Date.now());
    if (!web || !id) return true;
    const status = on ? "interview" : isWebVariant(local.webBefore || variant) && (local.webBefore || variant) !== "interview" ? (local.webBefore || variant) : "scoreboard";
    lastServer.current = status;
    const res = await api.setOverlayStatus(id, status);
    if (!res.ok) toast(friendlyError(res, "Web kaplaması röportaj moduna alınamadı (stüdyoda yayında)."), { tone: "warn", timeout: 5000 });
    else live?.refresh?.();
    return res.ok;
  }, [id, live, local.webBefore, patchLocal, syncWeb, toast, variant]);

  /** { title, style, people, sponsorId } → broadcast-state.interview (web de okur). */
  const saveInterview = useCallback((next, note = "Röportaj bandı kaydedildi.") => desk.save(interviewPatch({
    title: next.title ?? iv.title, variant: next.style ?? next.variant ?? iv.variant, sponsorId: next.sponsorId !== undefined ? next.sponsorId : iv.sponsorId, people: next.people ?? iv.people,
  }), note), [desk, iv]);
  const setInterviewStyle = useCallback((style) => saveInterview({ style }, null), [saveInterview]);

  /* ------------------------- skorbord kısa adları (maç başına) ------------------------- */
  const teamCodes = useMemo(() => ({ home: local.teamCodes?.home || null, away: local.teamCodes?.away || null }), [local.teamCodes?.home, local.teamCodes?.away]);
  const setTeamCodes = useCallback((codes) => patchLocal({ teamCodes: { home: codes?.home || null, away: codes?.away || null } }), [patchLocal]);

  /* ------------------------- grafik paketi (maç başına) ------------------------- */
  // Etkin paket studio.gfxPackages.v1 deposunda (maç başına kimlik + takım renkleri);
  // masaüstü ekleri (gömülü yazı tipi, açık palet, köşe, öğe renkleri, geçiş renkleri)
  // anlık görüntüye girer — ana çizim ve program işçisi aynı görünümü çizer.
  const [pkgStore] = usePackageStore();
  const pkgRec = pkgStore.active[String(id || 0)] || null;
  const pkgBase = pkgRec ? findPackage(pkgStore, pkgRec.id) : null;
  const pkg = useMemo(() => (pkgBase ? materializePackage(pkgBase, { teams: pkgRec?.teams || null }) : null), [pkgBase, pkgRec?.teams?.home, pkgRec?.teams?.away]); // eslint-disable-line react-hooks/exhaustive-deps
  // Paket değişince eski görünüm yenisine karışır (0,7 sn): beginFade() değişiklikten hemen önce çağrılır.
  const [fade, setFade] = useState(null);
  const fadeTimer = useRef(null);
  const beginFade = useCallback((ms = 700) => {
    const cur = snapshotRef.current;
    if (!cur?.branding) return;
    setFade({ branding: cur.branding, brandingFor: cur.brandingFor || null, themes: cur.themes || null, at: Date.now(), ms });
    clearTimeout(fadeTimer.current);
    fadeTimer.current = setTimeout(() => setFade(null), ms + 250);
  }, []);
  useEffect(() => () => clearTimeout(fadeTimer.current), []);
  // Programda QR kartı (YouTube / maç sayfası bağlantısı), isteğe bağlı N sn.
  const [qr, setQr] = useState(null);
  const qrTimer = useRef(null);
  const showQr = useCallback((url, opts = {}) => {
    const v = qrOverlay(url, opts);
    setQr(v);
    clearTimeout(qrTimer.current);
    if (v?.until) qrTimer.current = setTimeout(() => setQr((cur) => (cur === v ? null : cur)), v.until - Date.now() + 500);
    return Boolean(v);
  }, []);
  const hideQr = useCallback(() => {
    clearTimeout(qrTimer.current);
    // Kısa çıkış hareketi için bitişi şimdiye çek.
    setQr((cur) => (cur ? { ...cur, until: Date.now() + 380 } : null));
    qrTimer.current = setTimeout(() => setQr(null), 600);
  }, []);
  useEffect(() => () => clearTimeout(qrTimer.current), []);

  /* ------------------ temalar, lig verisi, köşe kartı, sponsor yayını ------------------ */
  const [look, setLookState] = useState(readLook);
  const setLook = useCallback((patch) => setLookState((l) => { const n = { ...l, ...patch }; try { localStorage.setItem(LOOK_KEY, JSON.stringify(n)); } catch { /* yoksay */ } return n; }), []);
  /** Gol, kart ve değişiklik bildirimleri: { goal, card, size, pos }. */
  const setNotices = useCallback((patch) => setLookState((l) => { const n = { ...l, notices: normalizeNotices({ ...l.notices, ...patch }) }; try { localStorage.setItem(LOOK_KEY, JSON.stringify(n)); } catch { /* yoksay */ } return n; }), []);
  const league = useLeague(match);
  const [info, setInfo] = useState(null); // { card, id, corner, since, until }
  const infoTimer = useRef(null);
  const showInfo = useCallback((card, { id: cardId = null, corner = "tr", sec = 15 } = {}) => {
    const since = Date.now();
    clearTimeout(infoTimer.current);
    const v = { card, id: cardId, corner, since, until: sec ? since + sec * 1000 : 0 };
    setInfo(v);
    if (sec) infoTimer.current = setTimeout(() => setInfo((c) => (c === v ? null : c)), sec * 1000 + 200);
  }, []);
  const hideInfo = useCallback(() => {
    clearTimeout(infoTimer.current);
    setInfo((c) => (c ? { ...c, until: Date.now() + 500 } : null));
    infoTimer.current = setTimeout(() => setInfo(null), 640);
  }, []);
  useEffect(() => { setInfo(null); return () => clearTimeout(infoTimer.current); }, [id]);
  const sponsorAir = useSponsorAir({ matchId: id, live, sponsors: desk.sponsors, toast });

  /* --------------------------------- snapshot --------------------------------- */
  const baseSnapshot = useMemo(() => buildGraphicsSnapshot(live, {
    branding: brand.branding,
    defaultLogo: logoInline,
    variant,
    variantSince,
    visibility,
    sponsors: desk.sponsors,
    subtitle: { onAir: Boolean(local.subtitleOnAir), settings: subtitleSettings, epoch: subtitleEpoch },
    interview: { onAir: Boolean(local.interviewOnAir), style: interviewStyle, title: iv.title, people: iv.people, sponsorId: iv.sponsorId, since: interviewSince },
    teamCodes, themes: look.themes, goalCard: look.goalCard, notices: look.notices, league: local.subtitleOnAir ? league.data : null, tickerStats: look.tickerStats,
  }), [look, league.data, live, brand.branding, variant, variantSince, visibility, desk.sponsors, local.subtitleOnAir, local.interviewOnAir, subtitleSettings, subtitleEpoch, interviewStyle, iv, interviewSince, teamCodes]);
  const snapshot = useMemo(() => {
    const s = applyPackageToSnapshot(baseSnapshot, pkg);
    const media = sponsorAir.media;
    return fade || qr || info || media ? { ...s, ...(fade ? { fade } : {}), ...(qr ? { qr } : {}), ...(info ? { info } : {}), ...(media ? { sponsorMedia: media } : {}) } : s;
  }, [baseSnapshot, pkg, fade, qr, info, sponsorAir.media]);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  useEffect(() => { preloadImages(snapshotImageUrls(snapshot)); }, [snapshot]);

  return {
    matchId: id,
    ready: Boolean(match),
    busy: busy || brand.saving || desk.saving,
    // marka
    branding: snapshot.branding,          // çözülmüş (renkler, yazı tipi, logo)
    brandingDraft: brand.branding,        // düzenlenen (web biçimi + extras)
    brand,
    // skorboard / LED
    variants: SCOREBOARD_VARIANTS, scorebugVariant: variant, setScorebugVariant,
    ledModes: LED_MODES, ledMode, setLedMode,
    syncWeb, setSyncWeb,
    // sahne bazlı görünürlük (maç başına)
    visibility, setVisibility,
    // altyazı
    subtitle: { onAir: Boolean(local.subtitleOnAir), lines, settings: subtitleSettings, blocks: snapshot.subtitle.blocks },
    setSubtitleOnAir, addLine, removeLine, moveLine, editLine, setSubtitleSettings,
    // röportaj
    interview: { onAir: Boolean(local.interviewOnAir), style: interviewStyle, title: iv.title, people: iv.people, sponsorId: iv.sponsorId },
    setInterviewOnAir, saveInterview, setInterviewStyle,
    // skorbord kısa adları (boşsa takım adından)
    teamCodes, setTeamCodes,
    // yayın masası (sponsorlar vb.)
    desk,
    // ön ayarlar
    presets: brand.presets, presetsRemote: brand.presetsRemote,
    applyPreset: brand.applyPreset, savePreset: brand.savePreset, renamePreset: brand.renamePreset,
    deletePreset: brand.deletePreset, overwritePreset: brand.overwritePreset,
    baseSnapshot, // paketsiz (galeri önizlemeleri paketi bunun üstüne uygular)
    // grafik paketi (maç başına; uygulama Studio'daki usePackageControl ile)
    package: pkg, packageId: pkg?.id || null, beginFade,
    // programda QR kartı
    qr, showQr, hideQr,
    // olay bildirimleri, altyazı istatistikleri (bu bilgisayarda)
    look, setLook, setNotices,
    // lig verisi, köşe kartı, sponsor yayını
    league, info, showInfo, hideInfo, sponsorAir,
    // çizim
    snapshot, snapshotRef,
  };
}
