// Satış masasının çalışma ekranı: SOL sıra, ORTA aranan kişi + konuşma + sonuç
// tuşları, SAĞ satılacak saatler. Seçilen saat konuşmaya ve WhatsApp metnine
// işlenir; sonuç kaydedilince sıradaki kendiliğinden gelir. Dar ekranda üç
// sütun üç adıma dönüşür. Site ve masaüstünde aynıdır.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dialog, Icon, cls, copyText, openUrl, store } from "../calldesk/kit";
import { DECLINE_REASONS, ago, callbackPresets, clock, durationText, toLocalInput } from "../calldesk/callDeskUtils";
import TeamScore from "../calldesk/TeamScore";
import { GROUPS, OUTCOMES, STEPS, fillSales, groupTone, holdLeft, keyAllowed, missingIn, newClientId, nextPerson, outcomeLabel, personKey, preferredText, share, slotBody, slotCompact, slotKeyOf, slotTitle, telLink, whatsappLink } from "./salesUtils";
import { Failed, Loading, useLoad, useSales } from "./shared";
import Showcase from "./Showcase";
import { FixtureFields, useFixture } from "./FixtureFields";
import useFitHeight from "./useFitHeight";

const dialogOpen = () => Boolean(document.querySelector("[role='dialog'], [role='alertdialog'], [role='menu']"));
const WEEKDAYS = [[1, "Pzt"], [2, "Sal"], [3, "Çar"], [4, "Per"], [5, "Cum"], [6, "Cmt"], [7, "Paz"]];
const HOURS = Array.from({ length: 24 }, (_, index) => (index + 9) % 24);

/** Günlük hedef: hedef yoksa yalnız sayılar görünür. */
export function TodayBar({ today }) {
  if (!today) return null;
  const items = [["calls", "Arama"], ["reached", "Ulaşılan"], ["matches", "Maç"]];
  return (
    <div className="sd-today" role="group" aria-label="Bugünkü hedefim">
      {items.map(([key, label]) => { const goal = today.target?.[key]; const value = today[key] || 0; return (
        <div key={key} className={goal && value >= goal ? "is-done" : ""}>
          <span>{label}</span><b>{value}{goal ? <small> / {goal}</small> : null}</b>
          {goal ? <div className="cd-bar" role="progressbar" aria-label={`${label} hedefi`} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(goal, value)}><i style={{ width: `${share(value, goal)}%` }} /></div> : null}
        </div>
      ); })}
    </div>
  );
}

/** İhtiyaç adımı: sorular ve öğrenilen gün/saat. Aday için kaydedilir, takımda yalnız vitrini sıralar. */
function Needs({ questions, vars, person, preferred, district, districts, onPreferred, onDistrict }) {
  const days = [...new Set(preferred.map((item) => Number(item.day)).filter(Boolean))];
  const hour = preferred.find((item) => item.hour !== null && item.hour !== undefined)?.hour ?? "";
  const write = (nextDays, nextHour) => { const value = nextHour === "" ? null : Number(nextHour); onPreferred(nextDays.length ? nextDays.map((day) => ({ day, hour: value })) : value === null ? [] : [{ day: null, hour: value }]); };
  return (
    <>
      <ul className="sd-needs">{questions.map((text) => <li key={text}>{fillSales(text, vars)}</li>)}</ul>
      <div className="sd-wish">
        <div className="cd-chips" role="group" aria-label="Uygun günleri">{WEEKDAYS.map(([day, label]) => <button key={day} type="button" className={`cd-chip${days.includes(day) ? " is-on" : ""}`} aria-pressed={days.includes(day)} onClick={() => write(days.includes(day) ? days.filter((item) => item !== day) : [...days, day], hour)}>{label}</button>)}</div>
        <select className={`${cls.input} cd-select`} aria-label="Uygun saati" value={hour} onChange={(event) => write(days, event.target.value)}><option value="">Saat fark etmez</option>{HOURS.map((value) => <option key={value} value={value}>{String(value).padStart(2, "0")}:00 civarı</option>)}</select>
        {person.kind === "prospect" ? <select className={`${cls.input} cd-select`} aria-label="İlçesi" value={district} onChange={(event) => onDistrict(event.target.value)}><option value="">İlçe seçin</option>{districts.map((name) => <option key={name}>{name}</option>)}</select> : null}
      </div>
      {preferred.length ? <p className="cd-muted">Uyan saatler sağda öne alındı.</p> : null}
    </>
  );
}

export default function SalesCall({ focus, onFocused, onToday, campaign, onCampaign, onImport, onChanged }) {
  const { call, meta, notice, onOpenTeam, onOpenSlot } = useSales();
  const [mine, setMineState] = useState(() => store.get("sales-mine", false));
  const setMine = (value) => { setMineState(value); store.set("sales-mine", value); };
  const [group, setGroup] = useState("");
  const [query, setQuery] = useState("");
  const [current, setCurrent] = useState(null);
  const [skipped, setSkipped] = useState([]);
  const [detail, setDetail] = useState(null);
  const [slot, setSlot] = useState(null);
  const [talk, setTalk] = useState("opening");
  const [objection, setObjection] = useState("");
  const [panel, setPanel] = useState(""); // whatsapp
  const [template, setTemplate] = useState("");
  const [step, setStep] = useState("");
  const [when, setWhen] = useState("");
  const [notes, setNotes] = useState({});
  const [wishes, setWishes] = useState({});
  const [timer, setTimer] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState(null);
  const [same, setSame] = useState(null);
  const [pane, setPane] = useState("call"); // dar ekran: queue | call | slots
  const [flash, setFlash] = useState(false);
  const busyRef = useRef(false);
  const attempt = useRef({ key: "", id: "" });
  const noteRef = useRef(null);
  const canWrite = Boolean(meta.can?.manage);

  const desk = useLoad("/desk", { campaign, mine: mine ? 1 : "" }, { every: 120 });
  const reloadDesk = desk.reload;
  const playbook = useLoad("/playbook");
  const campaigns = useLoad("/campaigns", { status: "open", keep: campaign });
  const todayData = desk.data?.today;
  useEffect(() => { onToday?.(todayData || null); }, [todayData, onToday]);
  const queue = useMemo(() => desk.data?.queue || [], [desk.data]);
  const counts = desk.data?.counts || {};
  const key = personKey(current);
  const keyRef = useRef(key);
  keyRef.current = key;
  // Vitrin, kişinin kampanyasının saha/gün/saat seçimiyle süzülür; istenirse hepsi açılır.
  const slotRule = String(current?.campaign_id || campaign || "");
  const [allHours, setAllHours] = useState("");
  const inventory = useLoad("/inventory", { campaign: allHours && allHours === slotRule ? "" : slotRule }, { every: 60 });

  /* ---------- kişi ---------- */
  const choose = useCallback((item) => { setCurrent(item); setPane("call"); }, []);
  useEffect(() => { setCurrent(null); setSkipped([]); setGroup(""); }, [campaign, mine]);
  // İlk açılışta ve sıra değişince ilk kişi gelir; elle açılan kişi yenilemede yerinde kalır.
  useEffect(() => {
    if (!desk.data) return;
    setCurrent((old) => { const fresh = old && queue.find((item) => personKey(item) === personKey(old)); return fresh || old || desk.data.next; });
  }, [desk.data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!focus?.id) return; choose({ kind: focus.kind, id: focus.id, name: "", loading: true }); onFocused?.(); }, [focus?.at]); // eslint-disable-line react-hooks/exhaustive-deps

  const detailToken = useRef(0);
  const loadDetail = useCallback(async (person) => {
    detailToken.current += 1;
    const token = detailToken.current;
    if (!person) { setDetail(null); return; }
    try {
      const data = await call("get", `/contacts/${person.kind}/${person.id}`);
      if (token !== detailToken.current) return;
      setDetail({ key: personKey(person), ...data });
      setCurrent((old) => (old?.loading && personKey(old) === personKey(person) ? { ...data.item, group: null, reason: "Elle açıldı" } : old));
    } catch (failure) {
      if (token !== detailToken.current) return;
      setDetail({ key: personKey(person), failed: failure.message });
      if (person.loading) { notice(failure.message, "error"); setCurrent(null); reloadDesk(); }
    }
  }, [call, notice, reloadDesk]);
  useEffect(() => {
    setDetail(null); setStep(""); setWhen(""); setPanel(""); setTalk("opening"); setObjection(""); setTimer(null); setSlot(null);
    loadDetail(current);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const info = detail?.key === key && !detail.failed ? detail : null;
  // İki takımla dolan saatte lig sorulur; seçim kişi değişene kadar korunur.
  const fixture = useFixture({ call, slot: canWrite ? slot : null, person: current });
  const note = notes[key] || "";
  const setNote = (value) => setNotes((all) => ({ ...all, [key]: value }));
  const preferred = wishes[key] || info?.preferred || [];
  const district = info?.prospect?.district ?? current?.district ?? "";
  const vars = { person: current, slot, me: meta.me_name };
  const texts = playbook.data;
  const chosenCampaign = (campaigns.data?.items || []).find((item) => item.id === (current?.campaign_id || Number(campaign)));

  const patchProspect = async (values) => {
    if (current?.kind !== "prospect" || !canWrite) return;
    try { const { item } = await call("patch", `/prospects/${current.id}`, { body: values }); setDetail((old) => (old?.key === key ? { ...old, prospect: item, preferred: item.preferred } : old)); } catch (failure) { notice(failure.message, "error"); }
  };

  /* ---------- süre ---------- */
  useEffect(() => { if (!timer) return undefined; const tick = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(tick); }, [timer]);
  const seconds = timer ? Math.max(0, (now - timer) / 1000) : 0;
  // Ara'ya basınca kart ekranın üstüne gelir: metin ve sonuç tuşları birlikte görünür.
  const deskRef = useRef(null);
  const midRef = useRef(null);
  useFitHeight(deskRef);
  useEffect(() => { if (midRef.current) midRef.current.scrollTop = 0; }, [key, talk, panel, objection]);
  const startCall = async () => {
    if (deskRef.current?.getBoundingClientRect().bottom > window.innerHeight + 20) deskRef.current.scrollIntoView?.({ block: "start", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setTimer(Date.now()); setNow(Date.now());
    openUrl(telLink(current.phone));
    if (!canWrite) return;
    try { const claim = await call("post", "/claims", { body: { kind: current.kind, id: current.id } }); if (!claim.ok) notice(`${claim.claimed_by} bu kişiyi şu an arıyor.`, "error"); } catch { /* arama sürer */ }
  };

  /* ---------- sıra ---------- */
  const visible = useMemo(() => {
    const text = query.trim().toLocaleLowerCase("tr-TR");
    return queue.filter((item) => (!group || item.group === group) && (!text || `${item.name} ${item.contact_name} ${item.phone} ${item.phone.replace(/\s/g, "")} ${item.district}`.toLocaleLowerCase("tr-TR").includes(text)));
  }, [queue, group, query]);
  const skip = useCallback(() => {
    if (!key || busyRef.current) return;
    const list = [...skipped.filter((item) => item !== key), key];
    setSkipped(list);
    const next = nextPerson(visible, key, list);
    if (next) choose(next); else notice("Sırada başka kimse yok.");
  }, [key, skipped, visible, choose, notice]);

  /* ---------- sonuç ---------- */
  const save = useCallback(async (outcome, extra = {}) => {
    if (!current || busyRef.current || !canWrite) return;
    if (outcome === "booked" && !slot) { setStep("booked"); setFlash(true); window.setTimeout(() => setFlash(false), 1200); return; }
    busyRef.current = true;
    setBusy(true);
    // Bağlantı koparsa aynı kimlikle yeniden gönderilir; ikinci kayıt açılmaz.
    const signature = JSON.stringify([key, outcome, extra, slotKeyOf(slot), note]);
    if (attempt.current.key !== signature) attempt.current = { key: signature, id: newClientId() };
    try {
      const data = await call("post", "/results", { body: {
        kind: current.kind, id: current.id, outcome, note: note.trim() || undefined, campaign_id: current.campaign_id || undefined, client_id: attempt.current.id,
        duration_seconds: timer ? Math.round((Date.now() - timer) / 1000) : undefined, slot: slot && ["booked", "offered", "interested", "callback"].includes(outcome) ? slotBody(slot) : undefined, ...extra,
      } });
      attempt.current = { key: "", id: "" };
      setSame(null);
      setLast({ id: data.result.id, person: current, outcome, text: outcome === "booked" ? data.message : outcomeLabel(outcome), slot: outcome === "booked" ? slot : null, note, teamId: data.result.team_id, sold: outcome === "booked", state: data.slot_state, fixture: Boolean(data.match_id) });
      if (data.fixture_error) notice(data.message, "error");
      setNotes((all) => ({ ...all, [key]: "" }));
      setSkipped((all) => all.filter((item) => item !== key));
      const fresh = await desk.reload();
      const list = (fresh?.queue || queue).filter((item) => !group || item.group === group);
      setCurrent(nextPerson(list, key, skipped) || (group ? nextPerson(fresh?.queue || [], key, skipped) : null));
      if (["booked", "offered", "interested", "callback"].includes(outcome)) inventory.reload();
      if (campaign || current.campaign_id) campaigns.reload();
      onChanged?.();
    } catch (failure) {
      if (failure.code === "TEAM_EXISTS") setSame({ list: failure.details || [], message: failure.message, extra });
      else notice(failure.message, "error");
      if (["SLOT_HELD", "SLOT_UNAVAILABLE", "SLOT_OVERLAP", "SLOT_ALREADY_THEIRS"].includes(failure.code)) { setSlot(null); inventory.reload(); }
      if (failure.code === "LEAGUE_NOT_FOUND") fixture.reload();
      if (["DO_NOT_CALL", "PROSPECT_WON"].includes(failure.code)) desk.reload();
    } finally { busyRef.current = false; setBusy(false); }
  }, [current, slot, note, timer, key, canWrite, call, desk, inventory, campaigns, queue, group, skipped, campaign, notice, onChanged, fixture]);

  const press = useCallback((item) => {
    if (!current || busyRef.current) return;
    if (item.step) { setStep((value) => (value === item.outcome ? "" : item.outcome)); setWhen(""); if (item.step === "book" && !slot) { setFlash(true); window.setTimeout(() => setFlash(false), 1200); } return; }
    setStep("");
    save(item.outcome);
  }, [current, save, slot]);

  const undo = async () => {
    if (!last || busyRef.current) return;
    busyRef.current = true; setBusy(true);
    try {
      await call("delete", `/results/${last.id}`);
      const back = last;
      setLast(null);
      const fresh = await desk.reload();
      const item = (fresh?.queue || []).find((row) => personKey(row) === personKey(back.person)) || back.person;
      setCurrent(item);
      setNotes((all) => ({ ...all, [personKey(item)]: back.note }));
      inventory.reload(); onChanged?.();
      notice(`${back.person.name} için kayıt geri alındı.`);
    } catch (failure) { notice(failure.message, "error"); if ([404, 409].includes(failure.status)) setLast(null); } finally { busyRef.current = false; setBusy(false); }
  };

  /* ---------- saat ---------- */
  const pickSlot = (item) => { const on = slotKeyOf(item) === slotKeyOf(slot); setSlot(on ? null : item); if (!on) { if (["opening", "needs"].includes(talk)) setTalk("pitch"); setPane("call"); } };
  // Yanıt gecikirken kişi ya da saat değiştiyse eski saat yeni kişiye taşınmaz.
  const markHold = (who, item, value) => setSlot((old) => (keyRef.current === who && slotKeyOf(old) === slotKeyOf(item) ? { ...old, hold: value } : old));
  const hold = async (item) => {
    const who = key;
    try { const data = await call("post", "/holds", { body: { ...slotBody(item), ...(current ? { kind: current.kind, id: current.id } : {}) } }); markHold(who, item, data.hold); } catch (failure) { notice(failure.message, "error"); }
    inventory.reload();
  };
  const release = async (item) => { const who = key; try { await call("delete", `/holds/${item.hold.id}`); markHold(who, item, null); } catch (failure) { notice(failure.message, "error"); } inventory.reload(); };

  // Klavye: 1-9 sonuç, S atla, N not, Esc kapat. Yazarken ve pencere açıkken çalışmaz.
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape" && event.target === noteRef.current) { noteRef.current.blur(); return; }
      if (!current || !keyAllowed(event, dialogOpen())) return;
      const item = OUTCOMES.find((row) => row.key === event.key);
      const letter = event.key.toLocaleLowerCase("tr-TR");
      if (item && canWrite) { event.preventDefault(); press(item); } else if (letter === "s") { event.preventDefault(); skip(); } else if (letter === "n") { event.preventDefault(); noteRef.current?.focus(); } else if (event.key === "Escape") setStep("");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, press, skip, canWrite]);

  /* ---------- çizim ---------- */
  if (desk.error && !desk.data) return <Failed text={desk.error} onRetry={desk.reload} />;
  const active = OUTCOMES.find((item) => item.outcome === step);
  const pitch = chosenCampaign?.offer_text || texts?.pitch || "";
  const talkText = talk === "opening" ? texts?.opening : talk === "pitch" ? pitch : talk === "closing" ? texts?.closing : "";
  const shown = fillSales(talkText, vars);
  const answer = texts?.objections?.find((item) => item.key === objection);
  const templates = texts?.whatsapp_templates || [];
  const message = templates.find((item) => item.key === template) || templates.find((item) => item.key === (slot ? "offer" : "intro")) || templates[0];
  const messageText = message ? fillSales(message.text, vars) : "";
  const stepIndex = STEPS.findIndex(([value]) => value === talk);
  const window_ = desk.data?.call_window;
  const undoBar = last ? (
    <div className="cd-undo" role="status">
      <Icon name="check" /><span><b>{last.person.name}</b> · {last.sold && last.slot ? `${slotCompact(last.slot)} ${last.state !== "booked" ? "ayrıldı, rakip bekleniyor" : last.fixture ? "maç ayarlandı, fikstüre eklendi" : "maç ayarlandı, fikstürde değil"}` : last.text}</span>
      {last.sold && last.slot && onOpenSlot ? <button type="button" className="cd-link" onClick={() => onOpenSlot({ venue_public_id: last.slot.venue_public_id, venueId: last.slot.venue_public_id, date: last.slot.date, hour: last.slot.hour, minute: last.slot.minute })}>Programda aç</button> : null}
      <button type="button" className="cd-link" disabled={busy} onClick={undo}><Icon name="undo" /> Geri al</button>
      <button type="button" className="cd-x" aria-label="Kapat" onClick={() => setLast(null)}><Icon name="x" /></button>
    </div>
  ) : null;

  return (
    <>
      {window_ && !window_.open ? <p className="sd-warn" role="status"><Icon name="clock" /> İzinli arama saatleri {window_.from}:00 – {window_.to}:00. Şu an aramayın; mesaj atabilir, sırayı hazırlayabilirsiniz.</p> : null}
      <div className={`${cls.seg} sd-steps`} role="group" aria-label="Ekran adımı">
        {[["queue", `Sıra ${counts.total ?? ""}`], ["call", "Görüşme"], ["slots", "Saatler"]].map(([value, label]) => <button key={value} type="button" className={cls.segBtn(pane === value)} aria-pressed={pane === value} onClick={() => setPane(value)}>{label}</button>)}
      </div>
      <div ref={deskRef} className={`sd-desk is-${pane}`}>
        <aside className="sd-pane sd-queue" aria-label="Arama sırası">
          <div className="sd-queue__head">
            <select className={`${cls.input} cd-select`} aria-label="Kampanya" value={campaign} onChange={(event) => onCampaign(event.target.value)}>
              <option value="">Bütün işler</option>
              {(campaigns.data?.items || []).filter((item) => item.status !== "done" || String(item.id) === campaign).map((item) => <option key={item.id} value={item.id}>{item.name} ({item.progress.remaining})</option>)}
            </select>
            <label className="cd-check"><input type="checkbox" checked={mine} onChange={(event) => setMine(event.target.checked)} /> Yalnız benim</label>
          </div>
          {chosenCampaign && campaign ? <div className="cd-progress sd-inset"><div className="cd-bar" aria-hidden="true"><i style={{ width: `${share(chosenCampaign.progress.called, chosenCampaign.progress.total)}%` }} /></div><small>{chosenCampaign.progress.called}/{chosenCampaign.progress.total} arandı · {chosenCampaign.progress.matches}{chosenCampaign.goal_matches ? `/${chosenCampaign.goal_matches}` : ""} maç</small></div> : null}
          {GROUPS.filter((item) => counts[item.key]).length > 1 ? <div className="cd-groups sd-inset" role="group" aria-label="Nedene göre süz">{GROUPS.filter((item) => counts[item.key]).map((item) => <button key={item.key} type="button" className={`cd-chip${group === item.key ? " is-on" : ""}`} aria-pressed={group === item.key} onClick={() => setGroup(group === item.key ? "" : item.key)}><i className={`cd-dot is-${item.tone}`} />{item.label}<b>{counts[item.key]}</b></button>)}</div> : null}
          {queue.length > 8 ? <label className="cd-search sd-inset"><Icon name="search" /><input value={query} placeholder="Ad, telefon, ilçe" aria-label="Sırada ara" onChange={(event) => setQuery(event.target.value)} /></label> : null}
          {!desk.data ? <Loading>Sıra hazırlanıyor…</Loading> : (
            <ol className="cd-list">
              {visible.map((item) => { const itemKey = personKey(item); return (
                <li key={itemKey}><button type="button" className={`cd-item${itemKey === key ? " is-on" : ""}${skipped.includes(itemKey) ? " is-skipped" : ""}`} aria-current={itemKey === key ? "true" : undefined} onClick={() => choose(item)}>
                  <i className={`cd-dot is-${groupTone(item.group)}`} title={GROUPS.find((row) => row.key === item.group)?.label} />
                  <span><b>{item.name}</b><small>{item.claimed_by ? `${item.claimed_by} arıyor` : item.reason || item.campaign_name || "Hiç aranmadı"}{skipped.includes(itemKey) ? " · atlandı" : ""}</small></span>
                  {item.kind === "prospect" ? <em className="sd-kind">Aday</em> : null}
                </button></li>
              ); })}
              {!visible.length ? <li className="cd-muted cd-pad">{queue.length ? "Bu süzgeçte kimse yok." : "Sırada kimse yok."}</li> : null}
            </ol>
          )}
        </aside>

        <section className="sd-call" aria-label="Görüşme">
          {undoBar}
          {!current ? (
            desk.data ? <div className="sd-pane cd-empty"><span className="cd-empty__icon"><Icon name="check" size={22} /></span><b>{queue.length ? "Şimdi aranacak kimse kalmadı" : campaign ? "Bu kampanyada aranacak kimse kalmadı" : "Aranacak kimse yok"}</b><p>{queue.length ? "Kalanlar bugün ileride aranacak ya da başka bir görevlide. Soldan elle açabilirsiniz." : campaign ? "Bütün işlere dönebilir ya da kampanyaya yeni kişi ekleyebilirsiniz." : "Aday ekleyin ya da bir listeyi içe aktarın."}</p>{queue.length ? null : campaign ? <button type="button" className={cls.primary} onClick={() => onCampaign("")}>Bütün işlere dön</button> : <button type="button" className={cls.primary} onClick={onImport}>Aday ekle</button>}</div> : <Loading />
          ) : current.loading ? <div className="sd-pane"><Loading>Kişi açılıyor…</Loading></div> : (
            <div className="sd-pane sd-card">
              <header className="cd-card__head">
                <div className="cd-card__title">
                  <small><i className={`cd-dot is-${groupTone(current.group)}`} />{[...new Set([current.reason, current.campaign_name])].filter(Boolean).join(" · ") || "Sıradaki"}</small>
                  <h2>{current.kind === "team" && onOpenTeam ? <button type="button" title="Takım kartını aç" onClick={() => onOpenTeam(current.id)}>{current.name}</button> : current.name}</h2>
                  <p>{[current.contact_name, district, current.kind === "prospect" ? "yeni aday" : "", current.attempts ? `${current.attempts} kez arandı` : ""].filter(Boolean).join(" · ")}</p>
                </div>
                <button type="button" className={`cd-timer${timer ? " is-on" : ""}`} aria-label={timer ? `Görüşme süresi ${clock(seconds)}, sıfırla` : "Süreyi başlat"} title={timer ? "Süreyi sıfırla" : "Ara'ya basınca başlar"} onClick={() => { setTimer(timer ? null : Date.now()); setNow(Date.now()); }}><Icon name="clock" /> {clock(seconds)}</button>
              </header>
              {current.claimed_by ? <p className="sd-warn"><Icon name="alert" /> {current.claimed_by} şu an bu kişiyi arıyor. Sıradakine geçin.</p> : null}
              {info?.do_not_call ? <p className="sd-warn"><Icon name="alert" /> {info.do_not_call_elsewhere ? "Bu numara için başka bir ilde aranmasın denmiş. Aramayın." : "Bu numara aranmasın listesinde."}</p> : null}
              <div className="sd-contact">
                {telLink(current.phone) ? <button type="button" className={`${cls.primary} sd-phone`} disabled={info?.do_not_call} onClick={startCall}><Icon name="phone" /> <span>{current.phone}</span></button> : <span className="cd-muted">Telefon kayıtlı değil.</span>}
                <button type="button" className={`${cls.btn} sd-wa`} aria-expanded={panel === "whatsapp"} onClick={() => setPanel(panel ? "" : "whatsapp")}><Icon name="message" /> WhatsApp</button>
              </div>
              {slot && step !== "booked" ? (
                <div className="sd-slot">
                  <Icon name="calendar" /><span><b>{slotTitle(slot)}</b><small>{[slot.venue_name, slot.opponent ? `rakip ${slot.opponent.team_name}` : "rakip aranacak"].join(" · ")}</small></span>
                  {canWrite ? <><button type="button" className={cls.btn} onClick={() => (slot.hold?.mine ? release(slot) : hold(slot))}>{slot.hold?.mine ? `Bırak · ${holdLeft(slot.hold)} dk` : "Tut"}</button>
                    <button type="button" className={cls.primary} disabled={busy} onClick={() => setStep("booked")}>Maçı ayarla</button></> : null}
                  <button type="button" className="cd-x" aria-label="Saati kaldır" onClick={() => setSlot(null)}><Icon name="x" /></button>
                </div>
              ) : null}
              <div className="sd-mid" ref={midRef}>
              {panel === "whatsapp" ? (
                <div className="cd-panel">
                  {templates.length ? <><div className="cd-chips" role="group" aria-label="Mesaj">{templates.map((item) => <button key={item.key} type="button" className={`cd-chip${item === message ? " is-on" : ""}`} aria-pressed={item === message} onClick={() => setTemplate(item.key)}>{item.title}</button>)}</div>
                    <p className="sd-message">{messageText}</p>
                    {missingIn(messageText).length ? <p className="cd-muted">{missingIn(messageText).includes("[saat]") ? "Sağdan bir saat seçince metne işlenir." : `Eksik: ${missingIn(messageText).join(", ")}. ${missingIn(messageText).includes("[ücret]") ? "Ücret Pano → Hedef ve ayarlar'dan girilir." : ""}`}</p> : null}
                    <div className="cd-row"><button type="button" className={cls.btn} disabled={!whatsappLink(current.whatsapp || current.phone)} onClick={() => openUrl(whatsappLink(current.whatsapp || current.phone, messageText))}><Icon name="message" /> WhatsApp'ta aç</button><button type="button" className={cls.btn} onClick={() => copyText(messageText).then(() => notice("Mesaj kopyalandı."), () => notice("Kopyalanamadı.", "error"))}><Icon name="copy" /> Kopyala</button></div></> : <p className="cd-muted">Hazır mesaj yok. Konuşma metinleri sekmesinden ekleyin.</p>}
                </div>
              ) : null}

              <div className="sd-talk">
                <div className="sd-talk__steps" role="tablist" aria-label="Konuşma adımları">{STEPS.map(([value, label], index) => <button key={value} type="button" role="tab" aria-selected={talk === value} className={`${talk === value ? "is-on" : ""}${index < stepIndex ? " is-past" : ""}`} onClick={() => setTalk(value)}>{label}</button>)}</div>
                <div className="sd-talk__body" role="tabpanel">
                  {!texts ? playbook.error ? <p className="cd-muted">{playbook.error}</p> : <Loading />
                    : talk === "needs" ? <Needs questions={texts.needs} vars={vars} person={current} preferred={preferred} district={district || ""} districts={meta.districts || []} onPreferred={(value) => { setWishes((all) => ({ ...all, [key]: value })); patchProspect({ preferred: value }); }} onDistrict={(value) => patchProspect({ district: value })} />
                      : talk === "objections" ? <><div className="cd-chips" role="group" aria-label="İtirazlar">{texts.objections.map((item) => <button key={item.key} type="button" className={`cd-chip${item.key === objection ? " is-on" : ""}`} aria-expanded={item.key === objection} onClick={() => setObjection(item.key === objection ? "" : item.key)}>{item.label}</button>)}</div>{answer ? <><p className="sd-say">{fillSales(answer.answer, vars)}</p>{missingIn(fillSales(answer.answer, vars)).includes("[ücret]") ? <p className="cd-muted">Ücret girilmemiş. Pano → Hedef ve ayarlar'dan girilir.</p> : null}</> : <p className="cd-muted">Karşı tarafın söylediğine basın, cevabı çıksın.</p>}</>
                        : <><p className="sd-say">{shown}</p>{!slot && missingIn(shown).includes("[saat]") ? <p className="cd-muted">Sağdan bir saat seçin, cümleye işlensin.</p> : null}</>}
                  {stepIndex < STEPS.length - 1 ? <button type="button" className="cd-link sd-talk__next" onClick={() => setTalk(STEPS[stepIndex + 1][0])}>{STEPS[stepIndex + 1][1]} <Icon name="chevronRight" /></button> : null}
                </div>
              </div>

              <div className="sd-past">
                {detail?.failed ? <p className="cd-muted">Geçmiş yüklenemedi. <button type="button" className="cd-link" onClick={() => loadDetail(current)}>Yeniden dene</button></p> : !info ? <p className="cd-muted">Geçmiş yükleniyor…</p> : (
                  <>
                    {info.history.length ? <ul>{info.history.slice(0, 3).map((item) => <li key={item.id}><b>{item.label}</b>{item.slot ? ` · ${slotCompact(item.slot)}` : ""}{item.note ? ` · ${item.note}` : ""}<small>{[ago(item.at), item.by, durationText(item.duration_seconds)].filter(Boolean).join(" · ")}</small></li>)}</ul> : <p className="cd-muted">Bu kişiyle ilk görüşme.</p>}
                    {current.kind === "prospect" && (info.prospect?.note || info.prospect?.level || preferredText(info.preferred)) ? <p className="cd-muted">{[info.prospect.level, preferredText(info.preferred), info.prospect.note].filter(Boolean).join(" · ")}</p> : null}
                    {current.kind === "team" ? <details className="sd-score"><summary>Takım karnesi{info.card ? <small> {info.card.reliability?.label}</small> : null}</summary><TeamScore key={key} teamId={current.id} onNotice={notice} title="" /></details> : null}
                  </>
                )}
              </div>

              </div>
              {canWrite ? (
                <div className="sd-outcome">
                  <label className="cd-note"><span className="cd-sr">Görüşme notu</span><textarea ref={noteRef} rows={1} maxLength={500} value={note} placeholder="Not (N)" onChange={(event) => setNote(event.target.value)} />{note.length > 400 ? <small className="cd-muted sd-count">{note.length}/500</small> : null}</label>
                  {active ? (
                    <div className="cd-panel sd-ask">
                      {active.step === "time" ? <>
                        <b>{active.optional ? "Cevabı ne zaman soralım?" : "Ne zaman arayalım?"}</b>
                        <div className="cd-chips">{callbackPresets().map((preset) => <button key={preset.key} type="button" className="cd-chip" disabled={busy} onClick={() => save(step, { next_call_at: preset.at.toISOString() })}>{preset.label}</button>)}{active.optional ? <button type="button" className="cd-chip" disabled={busy} onClick={() => save(step)}>Zaman vermeden kaydet</button> : null}</div>
                        <div className="cd-row"><input type="datetime-local" className={`${cls.input} cd-date`} aria-label="Başka zaman" value={when} min={toLocalInput(new Date())} onChange={(event) => setWhen(event.target.value)} /><button type="button" className={cls.btn} disabled={busy || !when || new Date(when) <= new Date()} onClick={() => save(step, { next_call_at: new Date(when).toISOString() })}>Bu zamana kaydet</button></div>
                      </> : active.step === "reason" ? <><b>Neden istemiyor?</b><div className="cd-chips">{DECLINE_REASONS.map(([reason, label]) => <button key={reason} type="button" className="cd-chip" disabled={busy} onClick={() => save("declined", { reason })}>{label}</button>)}<button type="button" className="cd-link" disabled={busy} onClick={() => save("declined")}>Nedensiz kaydet</button></div></>
                        : active.step === "dnc" ? <><b>{current.name} bir daha aranmasın mı?</b><p className="cd-muted">Numara sıradan, listelerden ve kampanyalardan çıkar.</p><div className="cd-row"><button type="button" className={cls.danger} disabled={busy} onClick={() => save("dnc")}>Aranmasın listesine al</button><button type="button" className={cls.btn} onClick={() => setStep("")}>Vazgeç</button></div></>
                          : slot ? <><p className="sd-ask__title"><b>{slotTitle(slot)} · {slot.venue_name}</b><small>{slot.opponent || fixture.needed ? `Rakip ${slot.opponent?.team_name || "bu saatte bekliyor"}. Maç hemen ayarlanır.` : "Saat bu takıma ayrılır ve rakip beklenir."}{current.kind === "prospect" ? " Aday takım olarak kaydedilir." : ""}</small></p>
                            {slot.opponent || fixture.needed ? <FixtureFields fixture={fixture} busy={busy} onSave={(league) => save("booked", league)} onCancel={() => setStep("")} />
                              : <div className="cd-row"><button type="button" className={cls.primary} disabled={busy} onClick={() => save("booked")}><Icon name="ball" /> Saati ayır</button><button type="button" className={cls.btn} onClick={() => setStep("")}>Vazgeç</button></div>}</>
                            : <><b>Önce saati seçin</b><p className="cd-muted">Satılacak saatlerden birine basın.</p><button type="button" className={`${cls.btn} sd-toslots`} onClick={() => setPane("slots")}>Saatleri aç</button></>}
                      {active.step === "time" && slot ? <p className="cd-muted">Teklif edilen saat: {slotTitle(slot)}</p> : null}
                    </div>
                  ) : null}
                  <div className="sd-results" role="group" aria-label="Görüşme sonucu">
                    {OUTCOMES.map((item) => <button key={item.key} type="button" className={`cd-result is-${item.tone}${step === item.outcome ? " is-on" : ""}`} aria-keyshortcuts={item.key} aria-pressed={item.step ? step === item.outcome : undefined} disabled={busy} onClick={() => press(item)}><kbd>{item.key}</kbd><span>{item.label}</span></button>)}
                    <button type="button" className="cd-result sd-skip" aria-keyshortcuts="S" title="Sonuç yazmadan sıradakine geç" disabled={busy} onClick={skip}><kbd>S</kbd><span>Atla</span></button>
                  </div>
                </div>
              ) : <p className="cd-muted">Görüşme sonucu kaydetme yetkiniz yok.</p>}
            </div>
          )}
        </section>

        <Showcase inventory={inventory} slot={slot} preferred={preferred} flash={flash} canWrite={canWrite} allHours={Boolean(allHours) && allHours === slotRule} onAllHours={(on) => setAllHours(on ? slotRule : "")} onPick={pickSlot} onHold={hold} onRelease={release} />
      </div>
      {same ? (
        <Dialog title="Bu adda takım var" onClose={() => setSame(null)} footer={<button type="button" className={cls.btn} onClick={() => setSame(null)}>Vazgeç</button>}>
          <div className="cd-stack"><p>{same.message}</p>
            <div className="cd-chips">{same.list.map((item) => <button key={item.team_id} type="button" className={cls.primary} disabled={busy} onClick={() => save("booked", { ...same.extra, team_id: item.team_id })}>Aynı takım: {item.team_name}</button>)}<button type="button" className={cls.btn} disabled={busy} onClick={() => save("booked", { ...same.extra, create_anyway: true })}>Farklı takım, yeni oluştur</button></div></div>
        </Dialog>
      ) : null}
    </>
  );
}
