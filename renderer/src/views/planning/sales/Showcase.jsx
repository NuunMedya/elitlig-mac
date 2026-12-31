// Satılacak saatler: rakip bekleyenler önce (tek takım yeter), altında boş
// saatler gün gün, saha saha. "Listeyi paylaş" WhatsApp metni ya da görsele
// konacak düz metin üretir. Site ve masaüstünde aynıdır.
import React, { useMemo, useState } from "react";
import { Dialog, Icon, cls, copyText, openUrl, store } from "../calldesk/kit";
import { dayCompact, dayLong, feeText, filterSlots, fitsWish, groupInventory, holdLeft, hoursText, isNight, slotKeyOf, slotTitle, timeText } from "./salesUtils";
import { Failed, Loading, useSales } from "./shared";

const RANGES = [["", "Bütün günler"], ["today", "Bugün"], ["tomorrow", "Yarın"], ["weekend", "Hafta sonu"], ["1", "Pazartesi"], ["2", "Salı"], ["3", "Çarşamba"], ["4", "Perşembe"], ["5", "Cuma"], ["6", "Cumartesi"], ["7", "Pazar"]];

export function ShareHours({ items, onClose }) {
  const { meta, notice } = useSales();
  const [style, setStyle] = useState("whatsapp");
  const [only, setOnly] = useState("all"); // all | half
  const [evening, setEvening] = useState(false);
  const [days, setDays] = useState(3);
  const dates = useMemo(() => [...new Set(items.map((slot) => slot.date))].sort(), [items]);
  const made = useMemo(() => hoursText(items.filter((slot) => (only === "all" || slot.status === "half") && (!evening || slot.hour >= 18 || isNight(slot)) && (!days || dates.slice(0, days).includes(slot.date))), { style, city: meta.city.name }), [items, style, only, evening, days, dates, meta]);
  const [edited, setEdited] = useState(null);
  const text = edited?.source === made ? edited.text : made;
  return (
    <Dialog title="Boş saatleri paylaş" wide onClose={onClose} footer={<><button type="button" className={cls.btn} disabled={!text} onClick={() => openUrl(`https://wa.me/?text=${encodeURIComponent(text)}`)}><Icon name="message" /> WhatsApp'ta aç</button><button type="button" className={cls.primary} disabled={!text} onClick={() => copyText(text).then(() => notice("Liste kopyalandı."), () => notice("Kopyalanamadı.", "error"))}><Icon name="copy" /> Kopyala</button></>}>
      <div className="cd-stack">
        <div className="cd-row">
          <div className={cls.seg} role="group" aria-label="Biçim"><button type="button" className={cls.segBtn(style === "whatsapp")} aria-pressed={style === "whatsapp"} onClick={() => setStyle("whatsapp")}>WhatsApp metni</button><button type="button" className={cls.segBtn(style === "plain")} aria-pressed={style === "plain"} onClick={() => setStyle("plain")}>Görsel için düz metin</button></div>
          <select className={`${cls.input} cd-select`} aria-label="Kaç gün" value={days} onChange={(event) => setDays(Number(event.target.value))}><option value={1}>İlk gün</option><option value={3}>İlk 3 gün</option><option value={7}>İlk 7 gün</option><option value={0}>Hepsi</option></select>
          <label className="cd-check"><input type="checkbox" checked={only === "half"} onChange={(event) => setOnly(event.target.checked ? "half" : "all")} /> Rakip bekleyen</label>
          <label className="cd-check"><input type="checkbox" checked={evening} onChange={(event) => setEvening(event.target.checked)} /> 18:00 sonrası</label>
        </div>
        {text || edited ? <textarea rows={14} aria-label="Paylaşılacak metin" value={text} onChange={(event) => setEdited({ source: made, text: event.target.value })} /> : <p className="cd-muted">Bu seçimde boş saat yok.</p>}
        <small>Vitrindeki süzgeçler geçerlidir. Tutulan saatler listeye girmez.</small>
      </div>
    </Dialog>
  );
}

export default function Showcase({ inventory, slot, preferred, flash, canWrite, allHours = false, onAllHours, onPick, onHold, onRelease }) {
  const [filter, setFilterState] = useState(() => store.get("sales-slots", { district: "", range: "" }));
  const setFilter = (values) => { const next = { ...filter, ...values }; setFilterState(next); store.set("sales-slots", next); };
  const [share, setShare] = useState(false);
  const [more, setMore] = useState(3);
  const items = useMemo(() => inventory.data?.items || [], [inventory.data]);
  const districts = useMemo(() => [...new Set(items.map((item) => item.district).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr")), [items]);
  // Hatırlanan ilçede artık saat yoksa süzgeç boşa düşmesin.
  const district = districts.includes(filter.district) ? filter.district : "";
  const shown = useMemo(() => filterSlots(items, { district, range: filter.range }), [items, district, filter.range]);
  const { half, open } = useMemo(() => groupInventory(shown, preferred), [shown, preferred]);
  const active = slotKeyOf(slot);
  const rule = inventory.data?.campaign;
  const wish = (item) => fitsWish(item, preferred) === true;
  return (
    <aside className={`sd-pane sd-show${flash ? " is-flash" : ""}`} aria-label="Satılacak saatler">
      <header><h3>Satılacak saatler</h3><button type="button" className="cd-link" disabled={!shown.length} onClick={() => setShare(true)}>Listeyi paylaş</button></header>
      <div className="sd-show__filter">
        <select className={`${cls.input} cd-select`} aria-label="Gün" value={filter.range} onChange={(event) => { setFilter({ range: event.target.value }); setMore(3); }}>{RANGES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
        {districts.length ? <select className={`${cls.input} cd-select`} aria-label="İlçe" value={district} onChange={(event) => setFilter({ district: event.target.value })}><option value="">Bütün ilçeler</option>{districts.map((name) => <option key={name}>{name}</option>)}</select> : null}
      </div>
      {rule ? <p className="sd-show__note"><span>{rule.name} kampanyasının saatleri</span>{rule.hidden ? <button type="button" className="cd-link" onClick={() => onAllHours(true)}>Bütün saatleri göster</button> : null}</p>
        : allHours ? <p className="sd-show__note"><span>Bütün saatler görünüyor</span><button type="button" className="cd-link" onClick={() => onAllHours(false)}>Kampanya saatlerine dön</button></p> : null}
      {inventory.error && !inventory.data ? <Failed text={inventory.error} onRetry={inventory.reload} /> : !inventory.data ? <Loading>Saatler yükleniyor…</Loading> : !shown.length ? <p className="cd-muted cd-pad">{items.length ? "Bu süzgeçte satılacak saat yok." : rule ? "Kampanyanın saatlerinde satılacak yer kalmadı." : "Önümüzdeki günlerde satılacak saat yok."}</p> : (
        <div className="sd-show__body">
          {half.length ? (
            <section><h4>Rakip bekliyor · {half.length}</h4>
              <ul className="sd-half">{half.map((item) => { const taken = item.hold && !item.hold.mine; const on = slotKeyOf(item) === active; return (
                <li key={item.key} className={`${on ? "is-on" : ""}${taken ? " is-taken" : ""}`}>
                  <button type="button" disabled={taken} aria-pressed={on} onClick={() => onPick(item)}>
                    <b>{dayCompact(item.date)}{isNight(item) ? " gecesi" : ""} <span>{timeText(item)}</span></b>
                    <small>{[item.venue_name, item.opponent?.team_name ? `${item.opponent.team_name} bekliyor` : ""].filter(Boolean).join(" · ")}</small>
                    <small>{taken ? `${item.hold.by} tutuyor · ${holdLeft(item.hold)} dk` : [wish(item) ? "İsteğine uyuyor" : "", item.suitable_teams + item.suitable_prospects ? `${item.suitable_teams + item.suitable_prospects} uygun kişi` : "", feeText(item.fee)].filter(Boolean).join(" · ")}</small>
                  </button>
                  {canWrite && !taken ? <button type="button" className="cd-link" onClick={() => (item.hold ? onRelease(item) : onHold(item))}>{item.hold ? `Bırak · ${holdLeft(item.hold)} dk` : "Tut"}</button> : null}
                </li>
              ); })}</ul></section>
          ) : null}
          {open.length ? (
            <section><h4>Boş saat</h4>
              {open.slice(0, more).map((day) => <div key={day.date} className="sd-day"><b>{dayLong(day.date)}</b>{day.venues.map((venue) => (
                <div key={venue.venue_id}><small>{[venue.venue_name, venue.district].filter((text, index, all) => text && (index === 0 || !all[0].includes(text))).join(" · ")}</small>
                  <div className="cd-chips">{venue.slots.map((item) => { const taken = item.hold && !item.hold.mine; const on = item.key === active; return <button key={item.key} type="button" className={`cd-slot${on ? " is-on" : ""}${wish(item) ? " is-fit" : ""}${item.hold ? " is-held" : ""}`} disabled={taken} aria-pressed={on} title={isNight(item) ? slotTitle(item) : taken ? `${item.hold.by} tutuyor` : item.hold ? "Siz tutuyorsunuz" : wish(item) ? "İsteğine uyuyor" : undefined} onClick={() => onPick(item)}>{timeText(item)}</button>; })}</div></div>
              ))}</div>)}
              {open.length > more ? <button type="button" className="cd-link" onClick={() => setMore(more + 7)}>Sonraki günler ({open.length - more})</button> : null}</section>
          ) : null}
        </div>
      )}
      {share ? <ShareHours items={shown} onClose={() => setShare(false)} /> : null}
    </aside>
  );
}
