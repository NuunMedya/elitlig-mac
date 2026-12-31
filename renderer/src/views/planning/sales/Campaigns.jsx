// Kampanyalar: üç adımda kurulum (kime, hangi saat ve teklif, hedef ve ekip) ve
// ilerleme. Site ve masaüstünde aynıdır.
import React, { useEffect, useMemo, useState } from "react";
import { Dialog, Menu, cls, useAsk } from "../calldesk/kit";
import { DECLINE_REASONS, WEEKDAYS_SHORT, dayShort } from "../calldesk/callDeskUtils";
import { fillSales, share } from "./salesUtils";
import { Chips, Failed, Field, Loading, useLoad, useSales } from "./shared";

const DAYS = [1, 2, 3, 4, 5, 6, 7].map((day) => [day, WEEKDAYS_SHORT[day]]);
const STATUS = { active: ["green", "Sürüyor"], paused: ["amber", "Durdu"], done: ["gray", "Bitti"] };
const HINTS = { lapsed: "Son maçının üzerinden seçtiğiniz süre geçmiş, önünde maçı olmayan takımlar.", never_played: "Kayıtlı ama hiç maç yapmamış takımlar.", day_hour: "En çok bu gün ve saatlerde oynayanlar ile bu zamanı isteyen adaylar.", district: "Adaylar ilçesine, takımlar en çok oynadığı sahanın ilçesine göre.", new_prospects: "Eklenmiş ama hiç aranmamış adaylar.", declined: "Son bir yılda bu nedenle istemeyenler.", low_matches: "Puan durumunda en çok bu kadar maçı görünen takımlar." };
const START = { lapsed: { days: 30 }, day_hour: { days: [], from: 19, to: 23 }, district: { districts: [] }, declined: { reasons: ["price", "time"] }, low_matches: { max: 3 } };

function Wizard({ item = null, onClose, onSaved }) {
  const { call, meta, notice } = useSales();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(() => ({ name: item?.name || "", goal_matches: item?.goal_matches || "", from: item?.from || "", to: item?.to || "", venue_ids: item?.venue_ids || [], hours: { from: item?.hours?.from ?? "", to: item?.hours?.to ?? "", days: item?.hours?.days || [] }, audience: item?.audience || { kind: "lapsed", filters: START.lapsed }, offer_text: item?.offer_text || "", agents: item?.agents || [] }));
  const [count, setCount] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { kind, filters } = form.audience;
  const set = (values) => setForm((old) => ({ ...old, ...values }));
  const setFilter = (values) => set({ audience: { kind, filters: { ...filters, ...values } } });
  const setHours = (values) => set({ hours: { ...form.hours, ...values } });
  const audienceText = JSON.stringify(form.audience);
  const waiting = kind === "district" && !filters.districts?.length;
  useEffect(() => {
    if (waiting) { setCount(null); return undefined; }
    let off = false; setCount(null);
    const timer = window.setTimeout(() => { call("post", "/campaigns/preview", { body: { audience: JSON.parse(audienceText) } }).then((data) => { if (!off) setCount(data); }).catch((failure) => { if (!off) setCount({ failed: failure.message }); }); }, 300);
    return () => { off = true; window.clearTimeout(timer); };
  }, [audienceText, waiting, call]);
  const audienceName = meta.audiences.find((row) => row.key === kind)?.label || "";
  const save = async () => {
    setBusy(true); setError("");
    const body = { ...form, name: form.name.trim() || audienceName, goal_matches: form.goal_matches ? Number(form.goal_matches) : null, from: form.from || null, to: form.to || null, hours: { from: form.hours.from === "" ? null : Number(form.hours.from), to: form.hours.to === "" ? null : Number(form.hours.to), days: form.hours.days } };
    if (item && JSON.stringify(item.audience) !== audienceText) body.refresh_audience = true;
    try { const data = item ? await call("patch", `/campaigns/${item.id}`, { body }) : await call("post", "/campaigns", { body }); notice(data.message); onSaved(data.item); onClose(); } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  const hours = Array.from({ length: 25 }, (_, hour) => hour);
  const hourSelect = (value, onChange, label, empty) => <select className={`${cls.input} cd-select`} aria-label={label} value={value} onChange={(event) => onChange(event.target.value === "" ? "" : Number(event.target.value))}>{empty ? <option value="">{empty}</option> : null}{hours.map((hour) => <option key={hour} value={hour}>{String(hour).padStart(2, "0")}:00</option>)}</select>;
  const canNext = step === 1 ? !waiting && (count?.total > 0 || item) : true;
  return (
    <Dialog title={`${item ? "Kampanyayı düzenle" : "Yeni kampanya"} · ${step}/3`} wide onClose={onClose} footer={<>{step > 1 ? <button type="button" className={cls.btn} onClick={() => setStep(step - 1)}>Geri</button> : <button type="button" className={cls.btn} onClick={onClose}>Vazgeç</button>}{step < 3 ? <button type="button" className={cls.primary} disabled={!canNext} onClick={() => setStep(step + 1)}>Devam</button> : <button type="button" className={cls.primary} disabled={busy} onClick={save}>{busy ? "Kaydediliyor…" : item ? "Kaydet" : "Kampanyayı başlat"}</button>}</>}>
      <div className="cd-stack">
        {step === 1 ? <>
          <b className="cd-stack__title">Kimi arayacağız?</b>
          <Chips label="Hedef kitle" value={kind} onChange={(value) => set({ audience: { kind: value, filters: START[value] || {} } })} items={meta.audiences.map((row) => [row.key, row.label])} />
          <p className="cd-muted">{HINTS[kind]}</p>
          {kind === "lapsed" ? <div className="cd-row"><span>Son maçı</span><select className={`${cls.input} cd-select`} aria-label="Süre" value={filters.days} onChange={(event) => setFilter({ days: Number(event.target.value) })}>{[...new Set([14, 30, 60, 90, 180, 365, filters.days])].sort((a, b) => a - b).map((days) => <option key={days} value={days}>{days} günden eski</option>)}</select></div> : null}
          {kind === "day_hour" ? <><Chips multi label="Günler" value={filters.days} onChange={(days) => setFilter({ days })} items={DAYS} /><div className="cd-row">{hourSelect(filters.from, (from) => setFilter({ from }), "Başlangıç saati")}<span>ile</span>{hourSelect(filters.to, (to) => setFilter({ to }), "Bitiş saati")}<span>arası</span></div></> : null}
          {kind === "district" ? <Chips multi label="İlçeler" value={filters.districts} onChange={(districts) => setFilter({ districts })} items={(meta.districts || []).map((name) => [name, name])} /> : null}
          {kind === "declined" ? <Chips multi label="Nedenler" value={filters.reasons} onChange={(reasons) => setFilter({ reasons })} items={DECLINE_REASONS} /> : null}
          {kind === "low_matches" ? <div className="cd-row"><span>En çok</span><input type="number" min={0} max={100} className={`${cls.input} sd-num`} aria-label="Maç sayısı" value={filters.max} onChange={(event) => setFilter({ max: Number(event.target.value) })} /><span>maç</span></div> : null}
          <p className="sd-count" role="status">{waiting ? "En az bir ilçe seçin." : !count ? "Sayılıyor…" : count.failed ? count.failed : count.total ? <><b>{count.total}</b> kişi aranacak{count.teams && count.prospects ? ` (${count.teams} takım, ${count.prospects} aday)` : ""}<small>{count.sample.join(", ")}{count.total > count.sample.length ? "…" : ""}</small></> : "Bu kitlede aranacak kimse yok."}</p>
        </> : step === 2 ? <>
          <b className="cd-stack__title">Hangi saatleri satacağız?</b>
          <div className="cd-form"><Field label="Başlangıç"><input type="date" className={cls.input} value={form.from} onChange={(event) => set({ from: event.target.value })} /></Field><Field label="Bitiş"><input type="date" className={cls.input} min={form.from} value={form.to} onChange={(event) => set({ to: event.target.value })} /></Field></div>
          {meta.venues.length > 1 ? <div className="cd-field"><span>Sahalar</span><Chips multi label="Sahalar" value={form.venue_ids} onChange={(venue_ids) => set({ venue_ids })} items={meta.venues.map((venue) => [venue.id, venue.name])} /><small>Seçmezseniz bütün sahalar.</small></div> : null}
          <div className="cd-field"><span>Günler ve saatler</span><Chips multi label="Maç günleri" value={form.hours.days} onChange={(days) => setHours({ days })} items={DAYS} /><div className="cd-row">{hourSelect(form.hours.from, (from) => setHours({ from }), "En erken", "En erken")}<span>–</span>{hourSelect(form.hours.to, (to) => setHours({ to }), "En geç", "En geç")}</div></div>
          <label className="cd-field"><span>Teklif cümlesi (isteğe bağlı)</span><textarea rows={3} maxLength={1000} value={form.offer_text} placeholder="{saat} için {saha} sahasında yerimiz var…" onChange={(event) => set({ offer_text: event.target.value })} /><small>Boşsa genel teklif metni okunur. {"{takim} {saat} {saha} {ucret}"} kendiliğinden dolar.</small></label>
          {form.offer_text ? <p className="sd-say">{fillSales(form.offer_text, { person: { name: "Örnek FK" }, me: meta.me_name })}</p> : null}
        </> : <>
          <b className="cd-stack__title">Hedef ve ekip</b>
          <div className="cd-form"><Field label="Kampanya adı"><input autoFocus className={cls.input} maxLength={120} value={form.name} placeholder={audienceName} onChange={(event) => set({ name: event.target.value })} /></Field><Field label="Maç hedefi"><input type="number" min={1} max={1000} className={cls.input} value={form.goal_matches} placeholder="Yok" onChange={(event) => set({ goal_matches: event.target.value })} /></Field></div>
          <div className="cd-field"><span>Kim arayacak?</span><Chips multi label="Görevliler" value={form.agents} onChange={(agents) => set({ agents })} items={meta.staff.map((person) => [person.id, person.name])} /><small>{form.agents.length > 1 ? "Kişiler seçilenlere eşit dağıtılır." : form.agents.length ? "Bütün kişiler bu görevliye düşer." : "Seçmezseniz herkes sırayla arar."}</small></div>
          <p className="sd-count"><b>{count?.total ?? item?.progress.total ?? 0}</b> kişi · {audienceName}</p>
        </>}
        {error ? <p className="cd-error" role="alert">{error}</p> : null}
      </div>
    </Dialog>
  );
}

export function Progress({ item }) {
  const { progress } = item;
  const steps = [["Arandı", progress.called], ["Ulaşıldı", progress.reached], ["İlgilendi", progress.interested], ["Teklif", progress.offered], ["Maç", progress.matches]];
  return (
    <div className="sd-progress">
      <div className="cd-bar" role="progressbar" aria-label="Aranan" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.called}><i style={{ width: `${share(progress.called, progress.total)}%` }} /></div>
      <dl>{steps.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}{label === "Maç" && item.goal_matches ? <small> / {item.goal_matches}</small> : label === "Arandı" ? <small> / {progress.total}</small> : null}</dd></div>)}</dl>
    </div>
  );
}

export default function Campaigns({ onStart }) {
  const { call, meta, notice } = useSales();
  const ask = useAsk();
  const list = useLoad("/campaigns");
  const [wizard, setWizard] = useState(null);
  const items = useMemo(() => [...(list.data?.items || [])].sort((a, b) => ["active", "paused", "done"].indexOf(a.status) - ["active", "paused", "done"].indexOf(b.status)), [list.data]);
  const canWrite = Boolean(meta.can?.manage);
  const patch = async (item, body, text) => { try { await call("patch", `/campaigns/${item.id}`, { body }); notice(text); } catch (failure) { notice(failure.message, "error"); } list.reload(); };
  const remove = async (item) => { if (!(await ask({ title: "Kampanya silinsin mi?", message: `${item.name} silinir; görüşme kayıtları kalır.`, confirmLabel: "Sil", danger: true }))) return; try { await call("delete", `/campaigns/${item.id}`); notice("Kampanya silindi."); } catch (failure) { notice(failure.message, "error"); } list.reload(); };
  if (list.error && !list.data) return <Failed text={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loading />;
  return (
    <div className="cd-stack">
      {items.length ? <div className="cd-toolbar"><span className="cd-grow" />{canWrite ? <button type="button" className={cls.primary} onClick={() => setWizard({ item: null })}>Yeni kampanya</button> : null}</div> : null}
      {!items.length ? <div className="sd-pane cd-empty"><b>Henüz kampanya yok</b><p>Kimi arayacağınızı ve hangi saatleri satacağınızı seçin; sistem sırayı hazırlar ve sonucu ölçer.</p>{canWrite ? <button type="button" className={cls.primary} onClick={() => setWizard({ item: null })}>Yeni kampanya</button> : null}</div> : (
        <ul className="sd-campaigns">{items.map((item) => (
          <li key={item.id} className="sd-pane">
            <header><div><h3>{item.name}</h3><small><i className={`cd-dot is-${STATUS[item.status]?.[0]}`} /> {STATUS[item.status]?.[1]} · {item.audience_label}{item.from || item.to ? ` · ${[item.from, item.to].filter(Boolean).map(dayShort).join(" – ")}` : ""}{item.agent_names?.length ? ` · ${item.agent_names.join(", ")}` : ""}</small></div>
              <div className="cd-row">{item.status === "active" && item.progress.remaining ? <button type="button" className={cls.btn} onClick={() => onStart(item.id)}>Aramaya başla</button> : null}
                {canWrite ? <Menu label={`${item.name} işlemleri`} items={[{ label: "Düzenle", icon: "edit", onClick: () => setWizard({ item }) }, item.status !== "done" ? { label: "Yeni uygun kişileri ekle", icon: "users", onClick: () => patch(item, { refresh_audience: true }, "Kitle yenilendi.") } : null, item.status === "active" ? { label: "Duraklat", icon: "pause", onClick: () => patch(item, { status: "paused" }, "Kampanya duraklatıldı.") } : { label: "Yeniden başlat", icon: "play", onClick: () => patch(item, { status: "active" }, "Kampanya sürüyor.") }, item.status !== "done" ? { label: "Bitir", icon: "check", onClick: () => patch(item, { status: "done" }, "Kampanya bitti.") } : null, { label: "Sil", icon: "trash", danger: true, onClick: () => remove(item) }]} /> : null}</div></header>
            <Progress item={item} />
            <small>{item.progress.remaining} kişi kaldı{item.progress.waiting_rival ? ` · ${item.progress.waiting_rival} saat rakip bekliyor` : ""}{item.progress.called ? ` · arananın maça dönüşü %${item.progress.conversion}` : ""}</small>
          </li>
        ))}</ul>
      )}
      {wizard ? <Wizard item={wizard.item} onClose={() => setWizard(null)} onSaved={list.reload} /> : null}
    </div>
  );
}
