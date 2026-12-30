// Arama masası: sıradaki takım tek kartta; ara, notunu yaz, 1-6 ile sonucu
// kaydet, sıradakine geç. Solda kuyruk (her takım bir kez, en acil nedeniyle),
// ortada takım kartı ve sonuç tuşları, sağda takımın geçmişi.
// "Maç istiyor" saat seçimini, "Geri ara" hazır zamanları aynı ekranda açar;
// son kayıt geri alınabilir. Site ve masaüstünde aynıdır.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon, NotesPanel, cls, contact, load, openUrl, send, store } from "./kit";
import { AFTER_RESULTS, CONFIRM_RESULTS, DECLINE_REASONS, QUEUE_GROUPS, RATINGS, RESULTS, ago, callbackPresets, clock, dueText, durationText, fillText, groupOf, lower, nextTeam, outcomeOf, reasonText, slotKey, slotShort, textVars, toLocalInput } from "./callDeskUtils";
import MatchCancel from "./MatchCancel";
import SlotChoice from "./SlotChoice";
import TeamScore from "./TeamScore";
import { MessageBox, TextsDialog, useTexts } from "./CallTexts";
import "./callDesk.css";

const typing = (target) => Boolean(target?.closest?.("input, textarea, select, [contenteditable='true']"));
const dialogOpen = () => Boolean(document.querySelector("[role='dialog'], [role='alertdialog'], [role='menu']"));

export default function CallDesk({ source = "", onSource, onNotice, onOpenTeam, onChanged, onManageLists, refreshKey = 0, compact = false, focus = null }) {
  const [queue, setQueue] = useState(null);
  const [error, setError] = useState("");
  const [lists, setLists] = useState([]);
  const [staff, setStaff] = useState({ items: [], me: null });
  const [today, setToday] = useState(null);
  const [currentId, setCurrentId] = useState(null);
  const [skipped, setSkipped] = useState([]);
  const [group, setGroup] = useState("");
  const [query, setQuery] = useState("");
  const [summary, setSummary] = useState(null);
  const [free, setFree] = useState(null);
  const [notes, setNotes] = useState({});
  const [step, setStep] = useState("");
  const [chosen, setChosen] = useState([]);
  const [when, setWhen] = useState("");
  const [rating, setRating] = useState("");
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState(null);
  const [panel, setPanel] = useState("");
  const [editTexts, setEditTexts] = useState("");
  const [scriptId, setScriptId] = useState("");
  const [timer, setTimer] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [queueOpen, setQueueOpen] = useState(false);
  const [cancel, setCancel] = useState(null);
  const { texts, setTexts } = useTexts();
  const noteRef = useRef(null);
  const rootRef = useRef(null);
  const busyRef = useRef(false);

  const isList = Boolean(source) && source !== "mine";
  // Kişilere dağıtılmış listede önce kendi payı gösterilir; istenirse hepsi açılır.
  const [share, setShare] = useState({ source: "", known: false, mine: false });
  const mineOnly = isList && share.source === source && share.mine;
  // Akıllı sıra: serbest aramalarda maça dönme ihtimali yüksek takım öne geçer.
  const [smart, setSmart] = useState(() => store.get("smart-order", true));
  const params = useMemo(() => ({ ...(source === "mine" ? { mine: 1 } : source ? { list: source, mine: mineOnly ? 1 : "" } : { confirm: 1, after: 1 }), smart: smart ? 1 : "" }), [source, mineOnly, smart]);

  /* ---------- veri ---------- */
  const loadQueue = useCallback(async (keep) => {
    try {
      const data = await load("/call-desk", params);
      setQueue(data);
      setError("");
      setCurrentId((current) => { const wanted = keep === undefined ? current : keep; return data.items.some((item) => item.team_id === wanted) ? wanted : data.items[0]?.team_id ?? null; });
      return data;
    } catch (failure) { if (failure.status === 404 && source) onSource?.(""); else setError(failure.message); return null; }
  }, [params, source]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadToday = useCallback((me) => { if (me) load("/call-desk/stats", { range: "day", userId: me }).then((data) => setToday(data.totals)).catch(() => {}); }, []);
  const loadLists = useCallback(() => load("/call-lists", { status: "active" }).then((data) => setLists(data.items || [])).catch(() => {}), []);
  const loadFree = useCallback(() => load("/call-desk/free-slots", { days: 14 }).then((data) => setFree(data.items || [])).catch(() => setFree([])), []);
  useEffect(() => { setQueue(null); setSkipped([]); setGroup(""); setStep(""); setCurrentId(null); }, [source]);
  useEffect(() => { loadQueue(); }, [loadQueue, refreshKey]);
  // Komuta ekranından açılan takım.
  useEffect(() => { if (focus?.teamId) loadQueue(focus.teamId); }, [focus?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loadLists(); loadFree(); }, [loadLists, loadFree, refreshKey]);
  useEffect(() => { load("/call-desk/staff").then((data) => { setStaff({ items: data.items || [], me: data.me ?? null }); loadToday(data.me); }).catch(() => {}); }, [loadToday]);

  const items = useMemo(() => queue?.items || [], [queue]);
  const visible = useMemo(() => {
    const text = lower(query);
    const list = items.filter((item) => (!group || item.group === group) && (!text || lower(`${item.team_name} ${item.city} ${item.note}`).includes(text)));
    return [...list.filter((item) => !skipped.includes(item.team_id)), ...list.filter((item) => skipped.includes(item.team_id))];
  }, [items, group, query, skipped]);
  const current = items.find((item) => item.team_id === currentId) || null;
  const teamId = current?.team_id || null;
  // Teyit araması: maçı yaklaşan takıma "geliyor musunuz?" sorulur, sonuçlar farklıdır.
  const confirming = current?.group === "confirm" ? current.reasons.find((reason) => reason.type === "confirm")?.match || null : null;
  // Maç sonrası arama: "nasıldı, haftaya aynı saat olur mu?"
  const played = current?.group === "after" ? current.reasons.find((reason) => reason.type === "after")?.match || null : null;
  const results = useMemo(() => (confirming ? CONFIRM_RESULTS.filter((item) => item.confirm !== "cancel" || confirming.can_cancel) : played ? AFTER_RESULTS : RESULTS), [confirming, played]);
  const person = contact(queue?.teams, teamId);
  const note = notes[teamId] || "";
  const setNote = (value) => setNotes((all) => ({ ...all, [teamId]: value }));
  const me = staff.items.find((item) => item.id === staff.me);

  const summaryRequest = useRef(0);
  const loadSummary = useCallback((id) => {
    summaryRequest.current += 1;
    const token = summaryRequest.current;
    if (!id) { setSummary(null); return; }
    load(`/teams/${id}/summary`).then((data) => { if (summaryRequest.current === token) setSummary({ id, ...data }); }).catch(() => { if (summaryRequest.current === token) setSummary({ id, failed: true }); });
  }, []);
  useEffect(() => { setStep(""); setChosen([]); setWhen(""); setPanel(""); setRating(""); setTimer(null); setSummary(null); loadSummary(teamId); }, [teamId, loadSummary]);

  useEffect(() => {
    if (!timer) return undefined;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [timer]);
  const seconds = timer ? Math.max(0, (now - timer) / 1000) : 0;

  const listed = queue?.list || lists.find((item) => item.list_id === source) || null;
  const canShare = isList && ((listed?.people || []).length > 1 || listed?.unassigned > 0) && listed.people.some((item) => item.id === staff.me);
  useEffect(() => {
    if (!isList || !listed || !staff.me || (share.source === source && share.known)) return;
    setShare({ source, known: true, mine: Boolean(listed.people?.some((item) => item.id === staff.me && item.called < item.total)) });
  }, [isList, listed, staff.me, source, share]);
  const listReason = current?.reasons.find((reason) => reason.type === "list") || null;
  const suggested = useMemo(() => {
    const all = [...(current?.slots || []), ...((summary?.id === teamId && summary?.recommended_slots) || [])];
    const open = new Map((free || []).map((slot) => [slotKey(slot), slot]));
    return all.filter((slot, index) => all.findIndex((other) => slotKey(other) === slotKey(slot)) === index).map((slot) => open.get(slotKey(slot))).filter(Boolean);
  }, [current, summary, teamId, free]);
  const vars = textVars({ teamName: current?.team_name, contactName: person.name, slot: confirming?.slot || played?.slot || chosen[0] || suggested[0] || null, me: me?.name });
  const script = texts.scripts.find((item) => item.id === scriptId) || texts.scripts.find((item) => item.id === listed?.script_id)
    || texts.scripts.find((item) => item.id === (confirming ? "confirm-ask" : ["after", "lapsed"].includes(current?.group) ? current.group : current?.group === "stale" ? "season" : ["overdue", "today", "waiting"].includes(current?.group) ? "callback" : "slot")) || texts.scripts[0];

  /* ---------- işlemler ---------- */
  const choose = (id) => { setCurrentId(id); setQueueOpen(false); };
  const skip = useCallback(() => {
    if (!teamId || busyRef.current) return;
    const nextSkipped = [...skipped.filter((id) => id !== teamId), teamId];
    setSkipped(nextSkipped);
    const next = nextTeam(visible, teamId, nextSkipped);
    if (next) setCurrentId(next.team_id);
  }, [teamId, skipped, visible]);

  const save = useCallback(async (outcome, extra = {}) => {
    if (!teamId || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const next = nextTeam(visible, teamId, skipped);
    try {
      const data = await send("post", "/call-desk/results", {
        teamId, outcome, note: note.trim() || undefined, durationSeconds: timer ? Math.round((Date.now() - timer) / 1000) : undefined, listId: listReason?.list_id, ...extra,
        ...(played ? { after: { venueId: played.slot.venue_public_id, date: played.slot.date, hour: played.slot.hour, minute: played.slot.minute, rating: rating || undefined } } : {}),
      });
      setLast({ callId: data.item.call_id, teamId, name: current.team_name, label: outcomeOf(outcome).label, retry: data.retry_at || extra.callbackAt, held: data.held, options: data.options_added, dropped: data.options_skipped?.length || 0, note });
      setNotes((all) => ({ ...all, [teamId]: "" }));
      const fresh = await loadQueue(next?.team_id ?? null);
      if (fresh && !fresh.items.length) setCurrentId(null);
      if (listReason) loadLists();
      if (outcome === "interested") loadFree();
      loadToday(staff.me);
      onChanged?.();
    } catch (failure) { onNotice?.(failure.message, "error"); if (extra.rebook && failure.code === "SLOT_UNAVAILABLE") setStep("interested"); } finally { busyRef.current = false; setBusy(false); }
  }, [teamId, visible, skipped, note, timer, played, rating, listReason, current, loadQueue, loadFree, loadLists, loadToday, staff.me, onChanged, onNotice]);

  const confirm = useCallback(async (status) => {
    if (!confirming || busyRef.current) return;
    if (status === "cancel") { setCancel({ teamId, match: { slot: confirming.slot, teams: confirming.teams } }); return; }
    busyRef.current = true;
    setBusy(true);
    const { slot } = confirming;
    const body = { venueId: slot.venue_public_id, date: slot.date, hour: slot.hour, minute: slot.minute, teamId };
    const next = nextTeam(visible, teamId, skipped);
    try {
      await send("post", "/call-desk/confirmations", { ...body, status, note: note.trim() || undefined, durationSeconds: timer ? Math.round((Date.now() - timer) / 1000) : undefined });
      setLast({ confirm: body, teamId, name: current.team_name, label: outcomeOf(status).label, note });
      setNotes((all) => ({ ...all, [teamId]: "" }));
      await loadQueue(next?.team_id ?? null);
      loadToday(staff.me);
      onChanged?.();
    } catch (failure) { onNotice?.(failure.message, "error"); if (failure.status === 409) loadQueue(); } finally { busyRef.current = false; setBusy(false); }
  }, [confirming, teamId, current, visible, skipped, note, timer, loadQueue, loadToday, staff.me, onChanged, onNotice]);

  const press = useCallback((result) => {
    if (!teamId) return;
    if (result.confirm) { confirm(result.confirm); return; }
    if (result.rebook) { setStep(""); save(result.outcome, { rebook: true }); return; }
    if (result.step) {
      setStep((value) => (value === result.outcome ? "" : result.outcome));
      setWhen("");
      if (result.step === "slots") setChosen((value) => (value.length ? value : suggested.filter((slot) => (current?.slots || []).some((wanted) => slotKey(wanted) === slotKey(slot)))));
      return;
    }
    setStep("");
    save(result.outcome);
  }, [teamId, save, confirm, suggested, current]);

  const undo = useCallback(async () => {
    if (!last || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      if (last.confirm) await send("post", "/call-desk/confirmations", { ...last.confirm, status: "clear" });
      else {
        const data = await send("delete", `/call-desk/results/${last.callId}`);
        if (data.hold_kept) onNotice?.("Görüşme geri alındı. Ayrılan saate rakip bulunduğu için maç duruyor.");
      }
      setNotes((all) => ({ ...all, [last.teamId]: last.note }));
      setLast(null);
      await loadQueue(last.teamId);
      setCurrentId(last.teamId);
      loadFree();
      loadToday(staff.me);
      onChanged?.();
    } catch (failure) { onNotice?.(failure.message, "error"); if (failure.status === 404 || failure.status === 409) setLast(null); } finally { busyRef.current = false; setBusy(false); }
  }, [last, loadQueue, loadFree, loadToday, staff.me, onChanged, onNotice]);

  const call = (href) => { setTimer(Date.now()); setNow(Date.now()); openUrl(href); };

  const assign = async (userId) => {
    const task = current.reasons.find((reason) => reason.task_id);
    try {
      if (task) await send("patch", `/tasks/${task.task_id}`, { assignedTo: userId || null });
      else if (listReason) await send("patch", `/call-lists/${listReason.list_id}/items`, { itemIds: [listReason.item_id], action: "assign", assignedTo: userId || null });
      else await send("post", "/tasks", { kind: "contact", teamId, assignedTo: userId });
      await loadQueue(teamId);
      onChanged?.();
    } catch (failure) { onNotice?.(failure.message, "error"); }
  };
  const finishList = async () => {
    try { await send("patch", `/call-lists/${source}`, { status: "done" }); onNotice?.(`“${listed?.name}” tamamlandı.`); loadLists(); onSource?.(""); } catch (failure) { onNotice?.(failure.message, "error"); }
  };

  // Klavye: 1-6 sonuç, S atla, N not. Yazı alanındayken ve pencere açıkken çalışmaz.
  useEffect(() => {
    const onKey = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || !teamId) return;
      if (compact && !rootRef.current?.contains(event.target)) return;
      if (event.key === "Escape" && rootRef.current?.contains(document.activeElement) && typing(document.activeElement)) { document.activeElement.blur(); return; }
      if (typing(event.target) || dialogOpen()) return;
      const result = results.find((item) => item.key === event.key);
      if (result) { event.preventDefault(); press(result); } else if (event.key.toLowerCase() === "s") { event.preventDefault(); skip(); } else if (event.key.toLowerCase() === "n") { event.preventDefault(); noteRef.current?.focus(); } else if (event.key === "Escape") setStep("");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [compact, teamId, press, skip, results]);

  /* ---------- çizim ---------- */
  const sourceSelect = (
    <select className={`${cls.input} cd-select`} value={source} aria-label="Hangi sıra" onChange={(event) => onSource?.(event.target.value)}>
      <option value="">Bütün işler</option>
      <option value="mine">Bana atananlar</option>
      {isList && !lists.some((item) => item.list_id === source) ? <option value={source}>{listed?.name || "Liste"}</option> : null}
      {lists.length ? <optgroup label="Arama listeleri">{lists.map((item) => <option key={item.list_id} value={item.list_id}>{item.name} ({item.progress.remaining})</option>)}</optgroup> : null}
    </select>
  );
  const undoBar = last ? (
    <div className="cd-undo" role="status">
      <Icon name="check" /><span><b>{last.name}</b> · {last.label}{last.held ? ` · ${slotShort(last.held)} ayrıldı` : ""}{last.options ? ` · ${last.options} saat eklendi` : ""}{last.dropped ? ` · ${last.dropped} saat dolduğu için eklenmedi` : ""}{last.retry ? ` · ${dueText(last.retry).label} yeniden aranacak` : ""}</span>
      <button type="button" className="cd-link" disabled={busy} onClick={undo}><Icon name="undo" /> Geri al</button>
      <button type="button" className="cd-x" aria-label="Kapat" onClick={() => setLast(null)}><Icon name="x" /></button>
    </div>
  ) : null;

  if (error && !queue) return <div className="cd-scope cd-empty" role="alert"><b>Arama sırası açılamadı</b><p>{error}</p><button type="button" className={cls.btn} onClick={() => loadQueue()}>Yeniden dene</button></div>;

  const position = current ? visible.findIndex((item) => item.team_id === teamId) + 1 : 0;
  const activeResult = RESULTS.find((item) => item.outcome === step);
  const firstMessage = confirming ? "confirm-ask" : ["after", "lapsed"].includes(current?.group) ? current.group : "";
  const recent = (summary?.id === teamId && summary?.recent_matches) || [];
  const upcoming = (summary?.id === teamId && summary?.upcoming_matches) || [];
  const calls = (summary?.id === teamId && summary?.calls) || [];

  return (
    <div className={`cd-scope cd${compact ? " is-compact" : ""}`} ref={rootRef}>
      <aside className={`cd-queue${queueOpen ? " is-open" : ""}`} aria-label="Arama sırası">
        <div className="cd-queue__head">
          {sourceSelect}
          {onManageLists ? <button type="button" className={cls.icon} title="Arama listeleri" aria-label="Arama listeleri" onClick={onManageLists}><Icon name="list" /></button> : null}
        </div>
        <button type="button" className="cd-queue__toggle" aria-expanded={queueOpen} onClick={() => setQueueOpen(!queueOpen)}><span>Sırada {items.length} takım</span><Icon name={queueOpen ? "chevronUp" : "chevronDown"} /></button>
        <div className="cd-queue__body">
          {isList && listed ? (
            <div className="cd-progress"><div className="cd-bar" aria-hidden="true"><i style={{ width: `${listed.progress.total ? (listed.progress.called / listed.progress.total) * 100 : 0}%` }} /></div><small>{listed.progress.called}/{listed.progress.total} arandı · {listed.progress.reached} ulaşıldı · {listed.progress.positive} olumlu</small>{canShare ? <label className="cd-check"><input type="checkbox" checked={mineOnly} onChange={(event) => setShare({ source, known: true, mine: event.target.checked })} /> Yalnız bana atananlar</label> : null}</div>
          ) : (
            <div className="cd-groups" role="group" aria-label="Nedene göre süz">
              {QUEUE_GROUPS.filter((item) => queue?.counts?.[item.key]).map((item) => <button key={item.key} type="button" className={`cd-chip${group === item.key ? " is-on" : ""}`} aria-pressed={group === item.key} onClick={() => setGroup(group === item.key ? "" : item.key)}><i className={`cd-dot is-${item.tone}`} />{item.label} <b>{queue.counts[item.key]}</b></button>)}
            </div>
          )}
          {items.length > 8 ? <label className="cd-search"><Icon name="search" /><input value={query} placeholder="Sırada ara" aria-label="Sırada takım ara" onChange={(event) => setQuery(event.target.value)} /></label> : null}
          {items.length > 1 ? <div className="cd-order"><label className="cd-check" title="Teyitler ve zamanı gelen aramalar her zaman önce gelir"><input type="checkbox" checked={smart} onChange={(event) => { setSmart(event.target.checked); store.set("smart-order", event.target.checked); }} /> İhtimali yüksek olan önce</label></div> : null}
          {!queue ? <p className="cd-muted cd-pad">Sıra hazırlanıyor…</p> : (
            <ol className="cd-list">
              {visible.map((item) => (
                <li key={item.team_id}><button type="button" className={`cd-item${item.team_id === teamId ? " is-on" : ""}${skipped.includes(item.team_id) ? " is-skipped" : ""}`} aria-current={item.team_id === teamId ? "true" : undefined} onClick={() => choose(item.team_id)}>
                  <i className={`cd-dot is-${groupOf(item.group).tone}`} title={groupOf(item.group).label} />
                  <span><b>{item.team_name}</b><small>{isList ? (item.last_call ? `${ago(item.last_call.created_at)}: ${outcomeOf(item.last_call.outcome).label}` : "Hiç aranmadı") : reasonText(item)}{skipped.includes(item.team_id) ? " · atlandı" : ""}</small></span>
                  {item.chance?.level === "high" && item.group !== "confirm" ? <em className="cd-tag" title={item.chance.reasons.join(" · ")}>Yüksek</em> : null}
                  {item.assigned_name ? <em title={`Sorumlu: ${item.assigned_name}`}>{item.assigned_name.split(" ").map((part) => part[0]).join("").slice(0, 2)}</em> : null}
                </button></li>
              ))}
              {!visible.length && items.length ? <li className="cd-muted cd-pad">Bu süzgeçte takım yok.</li> : null}
            </ol>
          )}
        </div>
        {today ? <p className="cd-today">Bugün <b>{today.calls}</b> arama · <b>{today.reached}</b> ulaşıldı · <b>{today.positive}</b> olumlu</p> : null}
      </aside>

      <section className="cd-main" aria-label="Sıradaki takım">
        {undoBar}
        {queue && !current ? (
          <div className="cd-empty">
            <span className="cd-empty__icon"><Icon name="check" size={22} /></span>
            <b>{isList ? "Bu listede aranacak takım kalmadı" : source === "mine" ? "Size atanmış arama yok" : "Sırada kimse yok"}</b>
            {mineOnly && listed?.progress.remaining ? (
              <><p>Size düşen takımlar bitti. Listede {listed.progress.remaining} takım daha var.</p><button type="button" className={cls.btn} onClick={() => setShare({ source, known: true, mine: false })}>Kalanları göster</button></>
            ) : isList && listed ? (
              <>
                <p>{listed.progress.called} takım arandı, {listed.progress.reached} takıma ulaşıldı, {listed.progress.positive} olumlu yanıt alındı.{listed.progress.remaining ? ` Ulaşılamayan ${listed.progress.remaining} takım yarın yeniden sıraya girer.` : ""}</p>
                {!listed.progress.remaining && listed.kind !== "queue" ? <button type="button" className={cls.primary} onClick={finishList}>Listeyi tamamla</button> : <button type="button" className={cls.btn} onClick={() => onSource?.("")}>Bütün işlere dön</button>}
              </>
            ) : <><p>Bir takım listesinden arama listesi oluşturarak devam edebilirsiniz.</p>{onManageLists ? <button type="button" className={cls.primary} onClick={onManageLists}>Arama listesi oluştur</button> : null}</>}
          </div>
        ) : !current ? <div className="cd-empty"><p className="cd-muted">Yükleniyor…</p></div> : (
          <div className="cd-card">
            <header className="cd-card__head">
              <div className="cd-card__title">
                <small><i className={`cd-dot is-${groupOf(current.group).tone}`} />{reasonText(current)}{position ? <span> · sırada {position}/{visible.length}</span> : null}</small>
                <h2>{onOpenTeam ? <button type="button" title="Takım kartını aç" onClick={() => onOpenTeam(teamId)}>{current.team_name}</button> : current.team_name}</h2>
                <p>{[person.name, current.city].filter(Boolean).join(" · ") || "Yetkili kaydı yok"}</p>
              </div>
              <select className={`${cls.input} cd-select cd-owner`} aria-label="Sorumlu" value={current.assigned_to || ""} onChange={(event) => assign(event.target.value)}>
                <option value="">Sorumlu yok</option>
                {current.assigned_to && !staff.items.some((item) => item.id === current.assigned_to) ? <option value={current.assigned_to}>{current.assigned_name}</option> : null}
                {staff.items.map((item) => <option key={item.id} value={item.id}>{item.name}{item.id === staff.me ? " (ben)" : ""}</option>)}
              </select>
            </header>

            <div className="cd-contact">
              {person.tel ? <button type="button" className={`${cls.primary} cd-call`} onClick={() => call(person.tel)}><Icon name="phone" /> {person.phone}</button> : <span className="cd-muted">Telefon kayıtlı değil. Takım notlarından ekleyebilirsiniz.</span>}
              {person.tel2 ? <button type="button" className={cls.btn} onClick={() => call(person.tel2)}><Icon name="phone" /> {person.phone2}</button> : null}
              <button type="button" className={cls.btn} aria-expanded={panel === "message"} onClick={() => setPanel(panel === "message" ? "" : "message")}><Icon name="message" /> Mesaj</button>
              <button type="button" className={cls.btn} aria-expanded={panel === "script"} onClick={() => setPanel(panel === "script" ? "" : "script")}><Icon name="script" /> Konuşma metni</button>
              <button type="button" className={`cd-timer${timer ? " is-on" : ""}`} aria-label={timer ? `Görüşme süresi ${clock(seconds)}, durdur` : "Süreyi başlat"} title={timer ? "Süreyi durdur ve sıfırla" : "Ara'ya basınca kendiliğinden başlar"} onClick={() => { setTimer(timer ? null : Date.now()); setNow(Date.now()); }}><Icon name="clock" /> {clock(seconds)}</button>
            </div>

            {panel === "message" ? <div className="cd-panel"><MessageBox key={firstMessage || "call"} messages={firstMessage ? [...texts.messages].sort((a, b) => Number(b.id === firstMessage) - Number(a.id === firstMessage)) : texts.messages} vars={vars} wa={person.wa} onNotice={onNotice} onEdit={() => setEditTexts("messages")} /></div> : null}
            {panel === "script" ? (
              <div className="cd-panel cd-script">
                <div className="cd-row cd-row--between">
                  <div className="cd-chips">{texts.scripts.map((item) => <button key={item.id} type="button" className={`cd-chip${item.id === script?.id ? " is-on" : ""}`} aria-pressed={item.id === script?.id} onClick={() => setScriptId(item.id)}>{item.title}</button>)}</div>
                  <button type="button" className="cd-link" onClick={() => setEditTexts("scripts")}>Düzenle</button>
                </div>
                <p>{script ? fillText(script.text, vars) : "Konuşma metni yok."}</p>
              </div>
            ) : null}

            {confirming ? <p className="cd-confirm"><Icon name="ball" /><span><b>{slotShort(confirming.slot)}</b> · {confirming.slot.venue_name}{confirming.opponent_name ? ` · rakip ${confirming.opponent_name}` : ""}<small>Maça geliyorlar mı?</small></span></p> : null}

            {played ? (
              <div className="cd-confirm"><Icon name="ball" /><span><b>{slotShort(played.slot)}</b> · {played.slot.venue_name}{played.opponent_name ? ` · rakip ${played.opponent_name}` : ""}<small>Maç nasıldı?</small></span>
                <div className="cd-chips" role="group" aria-label="Maç nasıldı?">{RATINGS.map(([key, label, tone]) => <button key={key} type="button" className={`cd-chip${rating === key ? " is-on" : ""}`} aria-pressed={rating === key} onClick={() => setRating(rating === key ? "" : key)}><i className={`cd-dot is-${tone}`} />{label}</button>)}</div></div>
            ) : null}
            {!confirming && current.chance?.level === "high" ? <p className="cd-chance"><i className="cd-dot is-green" /><span><b>Maça dönme ihtimali yüksek.</b> {current.chance.reasons.join(" · ")}</span></p> : null}
            {current.note ? <p className="cd-lastnote"><Icon name="note" /> {current.note}</p> : null}

            <label className="cd-note"><span className="cd-sr">Görüşme notu</span>
              <textarea ref={noteRef} rows={2} maxLength={500} value={note} placeholder="Görüşme notu" onChange={(event) => setNote(event.target.value)} /></label>

            <div className={`cd-results${confirming ? " is-confirm" : ""}`} role="group" aria-label="Görüşme sonucu">
              {results.map((result) => (
                <button key={result.key} type="button" className={`cd-result is-${result.tone}${result.step && step === result.outcome ? " is-on" : ""}`} aria-pressed={result.step ? step === result.outcome : undefined} aria-keyshortcuts={result.key} disabled={busy} onClick={() => press(result)}>
                  <kbd>{result.key}</kbd><Icon name={result.icon} /><span>{result.label}</span>
                </button>
              ))}
            </div>

            {activeResult?.step === "slots" ? (
              <div className="cd-panel">
                <SlotChoice slots={free || []} loading={!free} suggested={suggested} value={chosen} onChange={setChosen} />
                <div className="cd-row cd-row--end"><button type="button" className={cls.btn} onClick={() => setStep("")}>Vazgeç</button><button type="button" className={cls.primary} disabled={busy} onClick={() => save("interested", { options: chosen })}>{chosen.length ? `${chosen.length} saatle kaydet` : "Saat seçmeden kaydet"}</button></div>
              </div>
            ) : null}
            {activeResult?.step === "reason" ? (
              <div className="cd-panel">
                <b className="cd-panel__title">Neden istemiyor?</b>
                <div className="cd-chips">
                  {DECLINE_REASONS.map(([key, label]) => <button key={key} type="button" className="cd-chip" disabled={busy} onClick={() => save("declined", { reason: key })}>{label}</button>)}
                  <button type="button" className="cd-link" disabled={busy} onClick={() => save("declined")}>Nedensiz kaydet</button>
                </div>
              </div>
            ) : null}
            {activeResult?.step === "time" ? (
              <div className="cd-panel">
                <b className="cd-panel__title">{activeResult.optional ? "Yeniden ne zaman arayalım?" : "Ne zaman arayalım?"}</b>
                <div className="cd-chips">
                  {callbackPresets().map((preset) => <button key={preset.key} type="button" className="cd-chip" disabled={busy} onClick={() => save(step, { callbackAt: preset.at.toISOString() })}>{preset.label}</button>)}
                  {activeResult.optional ? <button type="button" className="cd-chip" disabled={busy} onClick={() => save(step)}>Onlar dönecek</button> : null}
                </div>
                <div className="cd-row"><input type="datetime-local" className={`${cls.input} cd-date`} aria-label="Başka zaman" value={when} min={toLocalInput(new Date())} onChange={(event) => setWhen(event.target.value)} /><button type="button" className={cls.btn} disabled={busy || !when || new Date(when) <= new Date()} onClick={() => save(step, { callbackAt: new Date(when).toISOString() })}>Bu zamana kaydet</button></div>
              </div>
            ) : null}

            <footer className="cd-card__foot">
              <button type="button" className={cls.btn} disabled={busy || items.length < 2} onClick={skip}><Icon name="skip" /> Atla</button>
              <span className="cd-muted cd-keys">{confirming ? "1, 4, 5, 6" : "1–6"} sonuç · S atla · N not</span>
            </footer>
          </div>
        )}
      </section>

      {current && !compact ? (
        <aside className="cd-side" aria-label={`${current.team_name} geçmişi`}>
          <section><h3>Son görüşmeler</h3>
            {summary?.failed ? <p className="cd-muted">Geçmiş yüklenemedi. <button type="button" className="cd-link" onClick={() => loadSummary(teamId)}>Yeniden dene</button></p> : !summary ? <p className="cd-muted">Yükleniyor…</p> : calls.length ? (
              <ul className="cd-history">{calls.slice(0, 5).map((item) => <li key={item.call_id}><i className={`cd-dot is-${outcomeOf(item.outcome).tone}`} /><div><b>{outcomeOf(item.outcome).label}</b><small>{[ago(item.created_at), item.created_by_name, durationText(item.duration_seconds)].filter(Boolean).join(" · ")}</small>{item.reason_label ? <p>Neden: {item.reason_label}</p> : null}{item.note ? <p>{item.note}</p> : null}</div></li>)}</ul>
            ) : <p className="cd-muted">Bu takımla henüz görüşülmedi.</p>}
          </section>
          <TeamScore key={`score${teamId}`} teamId={teamId} onNotice={onNotice} onChanged={onChanged} />
          {recent.length || upcoming.length ? (
            <section><h3>Maçlar</h3><ul className="cd-matches">
              {upcoming.slice(0, 2).map((match) => <li key={`u${match.id}`}><b>{match.home} – {match.away}</b><small>{match.date ? slotShort({ date: match.date, hour: Number(match.time?.slice(0, 2)) || 0, minute: Number(match.time?.slice(3, 5)) || 0 }) : ""} · oynanacak</small></li>)}
              {recent.slice(0, 4).map((match) => <li key={match.id}><b>{match.home} {match.home_score ?? ""}–{match.away_score ?? ""} {match.away}</b><small>{match.date ? slotShort({ date: match.date, hour: Number(match.time?.slice(0, 2)) || 0, minute: Number(match.time?.slice(3, 5)) || 0 }) : ""}{match.venue ? ` · ${match.venue}` : ""}</small></li>)}
            </ul></section>
          ) : null}
          {summary?.habits?.played ? <section><h3>Alışkanlığı</h3><p className="cd-muted">{summary.habits.summary}</p></section> : null}
          <NotesPanel key={teamId} teamId={teamId} teamName={current.team_name} manager={queue?.teams?.[teamId]?.account_manager} />
        </aside>
      ) : null}
      {cancel ? <MatchCancel match={cancel.match} teamId={cancel.teamId} onClose={() => setCancel(null)} onNotice={onNotice} onChanged={() => { loadQueue(); loadFree(); onChanged?.(); }} /> : null}
      {editTexts ? <TextsDialog initial={editTexts} texts={texts} onClose={() => setEditTexts("")} onSaved={setTexts} onNotice={onNotice} /> : null}
    </div>
  );
}
