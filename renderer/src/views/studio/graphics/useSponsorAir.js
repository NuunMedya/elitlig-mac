// Yayın grafikleri · SPONSOR YAYINI: içerik listesi, elle yayına verme ve otomatik kurallar.
//   const sp = useSponsorAir({ matchId, live, sponsors, toast })
//   sp.items, sp.cur, sp.show(item), sp.hide(), sp.rules, sp.setRule(key, r), sp.auto, sp.setAuto
//   sp.media  → anlık görüntüye giren { format, type, src, since, until } ya da null
//   sp.videoRef → video öğesi (Studio sesini karıştırıcıya bağlar)
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getImage, putImage } from "../../../lib/studio/graphics";
import { airSeconds, dueItems, normalizeRule, sponsorItems } from "../../../lib/studio/sponsorAir";

export const SPONSOR_VIDEO_KEY = "sponsor-video";
const STORE = "studio.sponsorAir.v1";
const LOAD_TIMEOUT = 15_000;
const read = () => { try { const v = JSON.parse(localStorage.getItem(STORE) || "null"); return v && typeof v === "object" ? { auto: v.auto !== false, rules: v.rules || {}, sound: v.sound !== false, keep: v.keep !== false, sizes: v.sizes && typeof v.sizes === "object" ? v.sizes : {} } : null; } catch { return null; } };
const playable = (url) => (/^https?:/i.test(url) && window.elitlig ? `elitlig-media://m/${encodeURIComponent(url)}` : url);

export function useSponsorAir({ matchId, live, sponsors, toast }) {
  const [pref, setPref] = useState(() => read() || { auto: true, rules: {}, sound: true, keep: true, sizes: {} });
  const save = useCallback((patch) => setPref((p) => { const n = { ...p, ...patch }; try { localStorage.setItem(STORE, JSON.stringify(n)); } catch { /* yoksay */ } return n; }), []);
  const items = useMemo(() => sponsorItems(sponsors), [sponsors]);
  /* ───────── bu bilgisayardaki kopyalar ───────── */
  const store = window.elitlig?.studio?.sponsorMedia || null;
  const [saved, setSaved] = useState({});
  const savedRef = useRef(saved);
  savedRef.current = saved;
  const urls = useMemo(() => [...new Set(items.map((i) => i.url))].join("\n"), [items]);
  const syncNow = useCallback(() => { if (store && urls) store.sync(urls.split("\n")).then((s) => s && setSaved(s.files)).catch(() => {}); }, [store, urls]);
  useEffect(() => store?.onState?.((s) => setSaved(s?.files || {})), [store]);
  useEffect(() => {
    if (!pref.keep) return undefined;
    syncNow();
    window.addEventListener("online", syncNow);
    return () => window.removeEventListener("online", syncNow);
  }, [pref.keep, syncNow]);
  const setKeep = useCallback((v) => { save({ keep: Boolean(v) }); if (!v) { setSaved({}); store?.clear().catch(() => {}); } }, [save, store]);
  /** Yayında kullanılacak adres: kayıtlı kopya, yoksa sunucu. */
  const srcOf = useCallback((i) => (pref.keep && savedRef.current[i.url]?.local) || i.url, [pref.keep]);
  const srcRef = useRef(srcOf);
  srcRef.current = srcOf;
  /** Boyut (yüzde, 100 = önerilen). Yayındaysa hemen değişir. */
  const sizeOf = useCallback((k) => Number(pref.sizes[k]) || 100, [pref.sizes]);
  const sizeRef = useRef(sizeOf);
  sizeRef.current = sizeOf;
  const setSize = useCallback((k, v) => {
    setPref((p) => { const n = { ...p, sizes: { ...p.sizes, [k]: Math.round(v) } }; try { localStorage.setItem(STORE, JSON.stringify(n)); } catch { /* yoksay */ } return n; });
    setAir((a) => (a?.media && a.item.key === k ? { ...a, media: { ...a.media, scale: v / 100 } } : a));
  }, []);
  const [air, setAir] = useState(null); // { item, state: "loading" | "on", media }
  const videoRef = useRef(null);
  const run = useRef({ n: 0, timers: [], queue: [], off: null });

  const clear = useCallback(() => {
    const R = run.current;
    R.n += 1;
    R.timers.forEach(clearTimeout); R.timers = [];
    R.off?.(); R.off = null;
    videoRef.current?.pause();
  }, []);
  const startRef = useRef(null);
  const finish = useCallback(() => {
    clear();
    setAir(null);
    const next = run.current.queue.shift();
    if (next) startRef.current(next);
  }, [clear]);

  const start = useCallback((item) => {
    clear();
    const R = run.current;
    const n = R.n;
    const alive = () => R.n === n;
    const later = (fn, ms) => { R.timers.push(setTimeout(() => { if (alive()) fn(); }, ms)); };
    const fail = () => { toast(`${item.sponsor}: içerik açılamadı. İnternet bağlantısını ve webdeki dosyayı kontrol et.`, { tone: "error", timeout: 6000 }); finish(); };
    setAir({ item, state: "loading", media: null });
    later(fail, LOAD_TIMEOUT);
    const go = (src, sec) => {
      R.timers.forEach(clearTimeout); R.timers = [];
      const since = Date.now() + 200; // çizim işçisi ilk kareyi alsın
      const until = since + sec * 1000;
      setAir({ item, state: "on", media: { id: item.key, format: item.format, type: item.type, src, since, until, scale: sizeRef.current(item.key) / 100 } });
      later(finish, until - Date.now() + 100);
    };
    if (item.type === "image") {
      let src = srcRef.current(item);
      if (src !== item.url) later(() => { src = item.url; }, 3000); // kopya açılamadı: sunucudan dene
      const poll = () => { if (getImage(src)) go(src, airSeconds(item)); else later(poll, 120); };
      poll();
      return;
    }
    // Tek video öğesi: ses karıştırıcıya bir kez bağlanır.
    const el = videoRef.current || (videoRef.current = Object.assign(document.createElement("video"), { crossOrigin: "anonymous", muted: true, playsInline: true, preload: "auto" }));
    putImage(SPONSOR_VIDEO_KEY, el);
    const onPlay = () => { el.removeEventListener("playing", onPlay); if (alive()) { const sec = airSeconds(item, el.duration); el.loop = Number.isFinite(el.duration) && sec > el.duration + 0.2; go(SPONSOR_VIDEO_KEY, sec); } };
    let local = srcRef.current(item) !== item.url;
    const onErr = () => {
      if (!alive()) return;
      if (!local) { fail(); return; }
      local = false; // kopya açılamadı: sunucudan dene
      el.src = playable(item.url);
      el.play().catch((e) => { if (e?.name !== "AbortError") onErr(); });
    };
    el.addEventListener("playing", onPlay);
    el.addEventListener("error", onErr);
    R.off = () => { el.removeEventListener("playing", onPlay); el.removeEventListener("error", onErr); };
    el.loop = false;
    el.src = playable(srcRef.current(item));
    el.play().catch((e) => { if (e?.name !== "AbortError" && e?.name !== "NotSupportedError") onErr(); });
  }, [clear, finish, toast]);
  startRef.current = start;

  const show = useCallback((item) => { run.current.queue = []; start(item); }, [start]);
  const hide = useCallback(() => {
    run.current.queue = [];
    // Kısa çıkış hareketi.
    setAir((a) => (a?.media ? { ...a, media: { ...a.media, until: Date.now() + 480 } } : a));
    // Hâlâ yükleniyorsa vazgeçilir: geç gelen "oynuyor" olayı içeriği yayına çıkaramaz.
    const R = run.current;
    R.n += 1;
    R.off?.(); R.off = null;
    R.timers.forEach(clearTimeout);
    R.timers = [setTimeout(finish, 560)];
  }, [finish]);
  useEffect(() => { run.current.queue = []; clear(); setAir(null); }, [matchId, clear]);
  useEffect(() => clear, [clear]);

  /* ───────── otomatik ───────── */
  const prev = useRef(null);
  useEffect(() => { prev.current = null; }, [matchId]);
  const cur = live?.match ? { minute: live.minute, running: live.running, phase: live.phase } : null;
  const ctx = useRef(null);
  ctx.current = { items, pref, busy: Boolean(air) };
  const key = cur ? `${cur.minute}|${cur.running}|${cur.phase}` : "";
  useEffect(() => {
    const c = ctx.current;
    const due = c.pref.auto ? dueItems(c.items, c.pref.rules, prev.current, cur) : [];
    prev.current = cur;
    if (!due.length) return;
    if (c.busy) run.current.queue.push(...due);
    else { run.current.queue = due.slice(1); start(due[0]); }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const setRule = useCallback((k, r) => setPref((p) => { const v = { ...p, rules: { ...p.rules, [k]: normalizeRule(r) } }; try { localStorage.setItem(STORE, JSON.stringify(v)); } catch { /* yoksay */ } return v; }), []);
  return {
    items, cur: air?.item || null, loading: air?.state === "loading", media: air?.media || null, show, hide, videoRef,
    sizeOf, setSize, srcOf,
    keep: pref.keep, setKeep, canKeep: Boolean(store), saved, retry: syncNow,
    rules: pref.rules, setRule, auto: pref.auto, setAuto: (v) => save({ auto: Boolean(v) }), sound: pref.sound, setSound: (v) => save({ sound: Boolean(v) }),
  };
}
