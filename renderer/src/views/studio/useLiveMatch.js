// Yayın Stüdyosu — tek maçın canlı durumu ve reji eylemleri (mobil
// components/live/useLiveMatch ile aynı kurallar):
//
//   SAAT   sunucu sayacı; yerelde saniyede bir ilerletilir. Devre 25 dakika.
//   SKOR   olaylardan hesaplanır, her olaydan sonra maç kaydına yazılır
//          (elle / hükmen tescilde kayıttaki skor esas).
//   OLAY   createEvent / deleteEvent; client_event_id ile çift gönderim güvenli.
//   YOKLAMA maç 15 sn, olaylar 6 sn, saat 10 sn; kadro 5 dk.
//
// Web /skoroverlay aynı kayıtları okuduğu için buradan girilen her şey sitedeki
// yayın grafiğinde de görünür.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as api from "./studioApi";
import { updateEvent as putEvent } from "./manage/manageApi";
import { BUG_EVENT_MS, GOAL_CARD_MS, TIMELINE_CODES, bugEventOf, controlSteps, goalCardOf, noticeOf, eventBody, isGoalCode, isManualResult, livePhase, normalizeMatchStatus, scoreFromEvents, sortEvents, timerNowMs, toSquad } from "../../lib/studio/match";
import { eventUpdateBody, fullEventBody } from "../../lib/studio/manage";
import { mergeEvents } from "../../lib/studio/goalClips";
// 2.35.0: yoklama aynı veriyi döndürdüyse eski nesne kalır (kök durum değişmez → ağaç yeniden çizilmez).
import { keepIfSame } from "../../lib/perf/same";

function usePoll(fn, ms, enabled) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!enabled) return undefined;
    ref.current();
    const t = setInterval(() => ref.current(), ms);
    return () => clearInterval(t);
  }, [ms, enabled]);
}

export function useLiveMatch(matchId, userId) {
  const enabled = Number(matchId) > 0;
  const [match, setMatch] = useState(null);
  const [error, setError] = useState(null);
  const [rawEvents, setRawEvents] = useState(null);
  const [timer, setTimer] = useState(null);
  const [lineup, setLineup] = useState(null);
  const [teams, setTeams] = useState(null);
  const idRef = useRef(matchId);
  idRef.current = matchId;

  // [gol-klip] Yerel değişiklikler (yeni / silinen olay): olaydan ÖNCE başlayıp SONRA dönen
  // yoklama, yeni golü içermeyen eski listeyle durumu ezmesin (gol listeden ve skordan
  // kayboluyordu). Ayrıntı: lib/studio/goalClips › mergeEvents.
  const localRef = useRef({ created: new Map(), removed: new Map() });
  const merged = (list, issuedAt) => mergeEvents(list, localRef.current, Date.now(), { issuedAt });
  // Maç değişince eski maçın verisi görünmesin.
  useEffect(() => {
    localRef.current = { created: new Map(), removed: new Map() };
    setMatch(null); setError(null); setRawEvents(null); setTimer(null); setLineup(null); setTeams(null);
  }, [matchId]);

  const guard = (id, fn) => (res) => { if (idRef.current === id) fn(res); };
  const loadMatch = useCallback(() => api.getMatch(matchId).then(guard(matchId, (r) => {
    if (r.ok) { setMatch(keepIfSame(r.data)); setError(null); } else setError(keepIfSame(r.error || { message: "Maç alınamadı." }));
  })), [matchId]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadEvents = useCallback(() => {
    const issuedAt = Date.now();
    return api.getEvents(matchId).then(guard(matchId, (r) => { if (r.ok && Array.isArray(r.data)) setRawEvents(keepIfSame(merged(r.data, issuedAt))); }));
  }, [matchId]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadTimer = useCallback(() => api.getTimer(matchId).then(guard(matchId, (r) => { if (r.ok && r.data) setTimer(keepIfSame(r.data)); })), [matchId]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadLineup = useCallback(() => api.getLineup(matchId).then(guard(matchId, (r) => { if (r.ok && r.data) setLineup(keepIfSame(r.data)); })), [matchId]); // eslint-disable-line react-hooks/exhaustive-deps

  usePoll(loadMatch, 15_000, enabled);
  usePoll(loadEvents, 6_000, enabled);
  usePoll(loadTimer, 10_000, enabled);
  usePoll(loadLineup, 5 * 60_000, enabled);
  useEffect(() => {
    if (!enabled) return;
    api.getSnapshot(matchId).then(guard(matchId, (r) => { if (r.ok && r.data?.teams) setTeams(r.data.teams); }));
  }, [matchId, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const homeTeamId = Number(match?.home_team_id) || Number(teams?.home?.id) || null;
  const awayTeamId = Number(match?.away_team_id) || Number(teams?.away?.id) || null;
  const status = normalizeMatchStatus(match?.mac_durumu);
  const manual = isManualResult(match);
  const events = useMemo(() => [...(rawEvents || [])].sort(sortEvents), [rawEvents]);
  const homeName = match?.first_team_name || teams?.home?.name || "Ev sahibi";
  const awayName = match?.second_team_name || teams?.away?.name || "Deplasman";
  const squads = useMemo(() => ({ home: toSquad(lineup?.home), away: toSquad(lineup?.away) }), [lineup]);
  const nameOf = useMemo(() => {
    const map = new Map();
    [...squads.home, ...squads.away].forEach((p) => map.set(p.id, p.name));
    return (id) => (id ? map.get(String(id)) ?? null : null);
  }, [squads]);

  /* ───────── saat ───────── */
  // 2.35.0: kök durum saniyede bir DEĞİL, yalnız maç dakikası değişince (ve skorbord bandının
  // süresi dolunca) güncellenir — saniyede bir bütün stüdyo ağacı yeniden çiziliyordu. Saniyeyi
  // gösteren yerler perf/clock (LiveClockText, useSecondNow) ile kendi küçük bileşenini çizer;
  // eylemler (control / nudgeClock / olay dakikası) saati çağrı anında yeniden hesaplar.
  const [now, setNow] = useState(Date.now());
  const timerRef = useRef(timer);
  timerRef.current = timer;
  const clockNow = useCallback(() => timerNowMs(timerRef.current, Date.now()), []);
  const running0 = Boolean(timer?.running);
  useEffect(() => {
    if (!running0) return undefined;
    let t = 0;
    const arm = () => {
      const ms = timerNowMs(timerRef.current, Date.now());
      const wait = 60_000 - (ms % 60_000) + 20; // bir sonraki dakika sınırı
      t = setTimeout(() => { setNow(Date.now()); arm(); }, Math.max(250, Math.min(60_000, wait)));
    };
    arm();
    return () => clearTimeout(t);
  }, [running0, timer]);
  const clockMs = timerNowMs(timer, now);
  const period = Number(timer?.period) > 0 ? Number(timer.period) : 1;
  const running = Boolean(timer?.running);
  const minute = Math.floor(clockMs / 60000);
  const phase = livePhase({ status, period, running, clockMs });

  /* ───────── skor ───────── */
  const eventScore = useMemo(() => scoreFromEvents(events, homeTeamId, awayTeamId), [events, homeTeamId, awayTeamId]);
  const score = manual ? { home: Number(match?.first_team_score) || 0, away: Number(match?.second_team_score) || 0 } : eventScore;

  const syncScore = useCallback(async () => {
    const issuedAt = Date.now();
    const res = await api.getEvents(matchId);
    if (!res.ok || !Array.isArray(res.data)) return;
    // [gol-klip] Sunucu yeni golü henüz döndürmediyse (okuma gecikmesi) skor ESKİ listeden
    // hesaplanıp maç kaydına yazılmasın: yerel olaylarla birleştirilmiş liste esas.
    const list = merged(res.data, issuedAt);
    if (idRef.current === matchId) setRawEvents(keepIfSame(list));
    if (manual || !match) return;
    const next = scoreFromEvents(list, homeTeamId, awayTeamId);
    if (next.home !== Number(match.first_team_score) || next.away !== Number(match.second_team_score)) {
      await api.must(api.updateMatch(matchId, { first_team_score: next.home, second_team_score: next.away }), "Skor yazılamadı.");
      loadMatch();
    }
  }, [awayTeamId, homeTeamId, manual, match, matchId, loadMatch]);

  /* ───────── skorbord alt bandı: son gol / kart (12 sn) ───────── */
  const timeline = useMemo(() => events.filter((e) => TIMELINE_CODES.has(String(e.olay_kodu).toUpperCase())), [events]);
  const lastTimeline = timeline.length ? timeline[timeline.length - 1] : null;
  const seenRef = useRef(null);
  const [banner, setBanner] = useState(null);
  useEffect(() => { seenRef.current = null; setBanner(null); }, [matchId]);
  useEffect(() => {
    if (rawEvents == null) return;
    // İlk yüklemede eski olayı bant olarak gösterme.
    if (seenRef.current === null) { seenRef.current = lastTimeline ? Number(lastTimeline.id) : 0; return; }
    if (lastTimeline && Number(lastTimeline.id) > seenRef.current) {
      seenRef.current = Number(lastTimeline.id);
      if (bugEventOf(lastTimeline)) setBanner({ id: Number(lastTimeline.id), until: Date.now() + BUG_EVENT_MS });
    }
  }, [lastTimeline, rawEvents]);
  useEffect(() => {
    if (!banner) return undefined;
    const t = setTimeout(() => setNow(Date.now()), Math.max(0, banner.until - Date.now()) + 20);
    return () => clearTimeout(t);
  }, [banner]);
  const bannerEvent = useMemo(() => {
    if (!banner || banner.until < now) return null;
    const ev = events.find((e) => Number(e.id) === banner.id);
    return ev ? noticeOf(ev, { squads, homeTeamId, awayTeamId, homeName, awayName, nameOf, since: banner.until - BUG_EVENT_MS, until: banner.until }) : null;
  }, [banner, events, squads, homeTeamId, awayTeamId, homeName, awayName, nameOf, now]);

  /* ───────── gol kartı (graphics/drawGoal.js): yeni gol, golcü ve skor ───────── */
  const lastGoal = useMemo(() => events.reduce((a, e) => (isGoalCode(e.olay_kodu) && Number(e.id) > Number(a?.id || 0) ? e : a), null), [events]);
  const goalSeen = useRef(null);
  const [goalAir, setGoalAir] = useState(null);
  useEffect(() => { goalSeen.current = null; setGoalAir(null); }, [matchId]);
  useEffect(() => {
    if (rawEvents == null) return;
    const gid = Number(lastGoal?.id) || 0;
    if (goalSeen.current === null) { goalSeen.current = gid; return; }
    if (gid > goalSeen.current) { goalSeen.current = gid; const since = Date.now(); setGoalAir({ id: gid, since, until: since + GOAL_CARD_MS }); }
  }, [lastGoal, rawEvents]);
  useEffect(() => {
    if (!goalAir) return undefined;
    const t = setTimeout(() => setGoalAir(null), Math.max(0, goalAir.until - Date.now()) + 60);
    return () => clearTimeout(t);
  }, [goalAir]);
  const goalEvent = useMemo(() => {
    const ev = goalAir && events.find((e) => Number(e.id) === goalAir.id);
    return ev ? goalCardOf(ev, { events, squads, homeTeamId, awayTeamId, homeName, awayName, nameOf, since: goalAir.since, until: goalAir.until }) : null;
  }, [goalAir, events, squads, homeTeamId, awayTeamId, homeName, awayName, nameOf]);

  /* ───────── eylemler ───────── */
  const control = useCallback(async (action) => {
    const plan = controlSteps(action, { clockMs: clockNow(), manual, score: eventScore });
    for (const step of plan.steps) {
      if (step.kind === "match") await api.must(api.updateMatch(matchId, step.body), "Maç güncellenemedi.");
      else if (step.kind === "timer") setTimer(await api.must(api.putTimer(matchId, step.running, step.baseMs), "Saat güncellenemedi."));
      else if (step.kind === "period") setTimer(await api.must(api.setTimerPeriod(matchId, step.period), "Devre güncellenemedi."));
    }
    if (plan.steps.some((s) => s.kind === "match")) loadMatch();
    return plan.message;
  }, [clockNow, eventScore, manual, matchId, loadMatch]);

  const nudgeClock = useCallback(async (deltaMs) => {
    setTimer(await api.must(api.putTimer(matchId, running, Math.max(0, clockNow() + deltaMs)), "Saat düzeltilemedi."));
  }, [clockNow, matchId, running]);

  const addEvent = useCallback(async ({ side, code, playerId }) => {
    const created = await api.must(api.createEvent(matchId, eventBody({ side, code, playerId, minute: Math.floor(clockNow() / 60000), period, homeTeamId, awayTeamId, userId })), "Olay kaydedilemedi.");
    if (created?.id != null) localRef.current.created.set(Number(created.id), { ev: created, at: Date.now() });
    setRawEvents((prev) => {
      const list = prev || [];
      return list.some((e) => Number(e.id) === Number(created?.id)) ? list : [...list, created];
    });
    syncScore().catch(() => {});
    return created;
  }, [awayTeamId, homeTeamId, matchId, clockNow, period, syncScore, userId]);

  /**
   * Tam olay (reji ızgarası): form { side, code, playerId, outId, inId, minute?, period?, note }.
   * Dakika / devre boşsa maç saati yazılır.
   */
  const addFullEvent = useCallback(async (form) => {
    const body = fullEventBody({
      ...form,
      minute: form.minute === "" || form.minute == null ? Math.floor(clockNow() / 60000) : form.minute,
      period: form.period || period,
      homeTeamId, awayTeamId, userId,
    });
    const created = await api.must(api.createEvent(matchId, body), "Olay kaydedilemedi.");
    if (created?.id != null) localRef.current.created.set(Number(created.id), { ev: created, at: Date.now() });
    setRawEvents((prev) => {
      const list = prev || [];
      return list.some((e) => Number(e.id) === Number(created?.id)) ? list : [...list, created];
    });
    syncScore().catch(() => {});
    return created;
  }, [awayTeamId, homeTeamId, matchId, clockNow, period, syncScore, userId]);

  const updateEvent = useCallback(async (eventId, form) => {
    const body = eventUpdateBody({ ...form, minute: form.minute === "" ? 0 : form.minute }, { homeTeamId, awayTeamId });
    const updated = await api.must(putEvent(matchId, eventId, body), "Olay güncellenemedi.");
    await syncScore();
    return updated;
  }, [awayTeamId, homeTeamId, matchId, syncScore]);

  const removeEvent = useCallback(async (eventId) => {
    await api.must(api.deleteEvent(matchId, eventId), "Olay silinemedi.");
    localRef.current.created.delete(Number(eventId));
    localRef.current.removed.set(Number(eventId), Date.now());
    setRawEvents((prev) => (prev || []).filter((e) => Number(e.id) !== Number(eventId)));
    await syncScore();
  }, [matchId, syncScore]);

  // Arma adresleri ham hâlleriyle; tuvale çizim için CORS'lu yükleme useImage'da.
  const logos = useMemo(() => ({ home: teams?.home?.logo || null, away: teams?.away?.logo || null }), [teams]);

  return {
    enabled, match, error, loading: enabled && !match && !error,
    status, manual, homeTeamId, awayTeamId, homeName, awayName, logos,
    events, timeline, squads, nameOf,
    timer, clockMs, clockNow, minute, period, running, phase, score, bannerEvent, goalEvent,
    control, nudgeClock, addEvent, addFullEvent, updateEvent, removeEvent,
    lineup, teams,
    refresh: () => { loadMatch(); loadEvents(); loadTimer(); loadLineup(); },
    refreshLineup: loadLineup,
  };
}
