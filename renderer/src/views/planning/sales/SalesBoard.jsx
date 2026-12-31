// Pano: ekibin canlı görünümü, huni, verimli saatler, kayıp nedenleri; hedef,
// arama saati ve ücret ayarları. Site ve masaüstünde aynıdır.
import React, { useState } from "react";
import { Dialog, cls } from "../calldesk/kit";
import { ago, durationText } from "../calldesk/callDeskUtils";
import { share } from "./salesUtils";
import { Failed, Field, Loading, useLoad, useSales } from "./shared";

const Bars = ({ items, tone }) => { const top = Math.max(1, ...items.map((item) => item.count)); return <ul className="sd-bars">{items.map((item) => <li key={item.key}><span>{item.label}</span><div><i className={tone ? `is-${tone}` : ""} style={{ width: `${item.count ? Math.max(2, (item.count / top) * 100) : 0}%` }} /></div><b>{item.count}</b></li>)}</ul>; };
const Goal = ({ value, goal }) => <>{value}{goal ? <><small className="sd-inline"> / {goal}</small><div className="cd-bar" aria-hidden="true"><i style={{ width: `${share(value, goal)}%` }} /></div></> : null}</>;

function Settings({ onClose, onSaved }) {
  const { call, meta, notice, reloadMeta } = useSales();
  const targets = useLoad("/targets");
  const [goals, setGoals] = useState(null);
  const [own, setOwn] = useState({});
  const [hours, setHours] = useState(meta.settings.call_hours);
  const [fee, setFee] = useState(meta.settings.default_fee ?? "");
  const [fees, setFees] = useState(() => Object.fromEntries(meta.venues.map((venue) => [venue.id, meta.settings.venue_fees[venue.id] ?? ""])));
  const [places, setPlaces] = useState(() => Object.fromEntries(meta.venues.map((venue) => [venue.id, meta.settings.venue_districts[venue.id] || venue.district || ""])));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const base = goals || targets.data?.default || {};
  const KEYS = [["calls", "Arama"], ["reached", "Ulaşma"], ["matches", "Maç"]];
  const read = (id, key) => own[id]?.[key] ?? targets.data?.items.find((item) => item.user_id === id)?.[key] ?? "";
  const save = async () => {
    setBusy(true); setError("");
    try {
      const users = Object.fromEntries(Object.keys(own).map((id) => [id, Object.fromEntries(KEYS.map(([key]) => [key, read(Number(id), key)]))]));
      await call("put", "/targets", { body: { default: base, users } });
      const changed = Object.fromEntries(meta.venues.filter((venue) => places[venue.id] !== (meta.settings.venue_districts[venue.id] || venue.district || "")).map((venue) => [venue.id, places[venue.id]]));
      await call("put", "/settings", { body: { call_hours: { from: Number(hours.from), to: Number(hours.to) }, default_fee: fee === "" ? null : String(fee), venue_fees: Object.fromEntries(Object.entries(fees).map(([id, value]) => [id, value === "" ? null : String(value)])), venue_districts: changed } });
      notice("Ayarlar kaydedildi."); reloadMeta(); onSaved(); onClose();
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  const number = (value, onChange, label) => <input type="number" min={0} max={1000} inputMode="numeric" className={`${cls.input} sd-num`} aria-label={label} placeholder="–" value={value ?? ""} onChange={(event) => onChange(event.target.value)} />;
  return (
    <Dialog title="Hedef ve ayarlar" wide onClose={onClose} footer={<><button type="button" className={cls.btn} onClick={onClose}>Vazgeç</button><button type="button" className={cls.primary} disabled={busy || !targets.data} onClick={save}>Kaydet</button></>}>
      {!targets.data ? targets.error ? <Failed text={targets.error} onRetry={targets.reload} /> : <Loading /> : <div className="cd-stack">
        <section><h3>Günlük hedef</h3><div className="cd-tablewrap"><table className="cd-table"><thead><tr><th>Görevli</th>{KEYS.map(([key, label]) => <th key={key}>{label}</th>)}</tr></thead><tbody>
          <tr><td><b>Herkes</b></td>{KEYS.map(([key, label]) => <td key={key}>{number(base[key], (value) => setGoals({ ...base, [key]: value }), `Herkes için ${label}`)}</td>)}</tr>
          {targets.data.items.map((item) => <tr key={item.user_id}><td>{item.name}</td>{KEYS.map(([key, label]) => <td key={key}>{number(read(item.user_id, key), (value) => setOwn({ ...own, [item.user_id]: { ...own[item.user_id], [key]: value } }), `${item.name} ${label}`)}</td>)}</tr>)}
        </tbody></table></div><small>Boş bırakılan kişi "Herkes" hedefini kullanır.</small></section>
        <section><h3>İzinli arama saatleri</h3><div className="cd-row">{number(hours.from, (value) => setHours({ ...hours, from: value }), "Başlangıç saati")}<span>:00 –</span>{number(hours.to, (value) => setHours({ ...hours, to: value }), "Bitiş saati")}<span>:00</span></div></section>
        <section><h3>Maç ücreti ve saha ilçesi</h3><div className="cd-form"><Field label="Genel ücret (TL)" hint="Yalnız konuşma metninde ve vitrinde görünür; muhasebeye yazılmaz."><input inputMode="decimal" className={cls.input} value={fee} onChange={(event) => setFee(event.target.value)} /></Field></div>
          <div className="cd-tablewrap"><table className="cd-table"><tbody>{meta.venues.map((venue) => <tr key={venue.id}><td><b>{venue.name}</b></td><td><input inputMode="decimal" className={`${cls.input} sd-num`} aria-label={`${venue.name} ücreti`} placeholder="Genel" value={fees[venue.id]} onChange={(event) => setFees({ ...fees, [venue.id]: event.target.value })} /></td><td><select className={`${cls.input} cd-select`} aria-label={`${venue.name} ilçesi`} value={places[venue.id]} onChange={(event) => setPlaces({ ...places, [venue.id]: event.target.value })}><option value="">İlçe seçin</option>{(meta.districts || []).map((name) => <option key={name}>{name}</option>)}</select></td></tr>)}</tbody></table></div></section>
        {error ? <p className="cd-error" role="alert">{error}</p> : null}
      </div>}
    </Dialog>
  );
}

export default function SalesBoard() {
  const { meta } = useSales();
  const [days, setDays] = useState(1);
  const [settings, setSettings] = useState(false);
  const board = useLoad("/board", { days }, { every: 30 });
  const data = board.data;
  if (board.error && !data) return <Failed text={board.error} onRetry={board.reload} />;
  if (!data) return <Loading />;
  const { totals } = data;
  const top = Math.max(1, ...data.hours.map((item) => item.calls));
  const people = data.agents.filter((item) => item.calls || item.target?.calls || item.target?.matches);
  return (
    <div className="cd-stack">
      <div className="cd-toolbar">
        <div className={cls.seg} role="group" aria-label="Dönem">{[[1, "Bugün"], [7, "7 gün"], [30, "30 gün"]].map(([value, label]) => <button key={value} type="button" className={cls.segBtn(days === value)} aria-pressed={days === value} onClick={() => setDays(value)}>{label}</button>)}</div>
        {data.now.length ? <span className="cd-status"><i className="cd-dot is-green" />{data.now.map((item) => `${item.user} → ${item.name}`).join(", ")}</span> : null}
        <span className="cd-grow" />{meta.can?.manage ? <button type="button" className={cls.btn} onClick={() => setSettings(true)}>Hedef ve ayarlar</button> : null}
      </div>
      <div className="cd-tiles">{[["Arama", totals.calls], ["Ulaşılan", totals.reached, totals.calls ? `%${share(totals.reached, totals.calls)}` : ""], ["Teklif", totals.offers], ["Maç", totals.matches, totals.reached ? `ulaşılanın %${share(totals.matches, totals.reached)} kadarı` : ""]].map(([label, value, note]) => <div key={label} className="cd-tile"><span>{label}</span><b>{value}</b>{note ? <small>{note}</small> : null}</div>)}</div>
      {!totals.calls ? <div className="sd-pane cd-empty"><b>Bu dönemde arama yok</b><p>Görevliler aramaya başlayınca sayılar burada görünür.</p></div> : (
        <div className="sd-board">
          <section className="cd-box is-full"><h3>Görevliler</h3><div className="cd-tablewrap"><table className="cd-table"><thead><tr><th>Görevli</th><th className="is-num">Arama</th><th className="is-num">Ulaşılan</th><th className="is-num">İlgilenen</th><th className="is-num">Teklif</th><th className="is-num">Maç</th><th className="is-num">Ort. süre</th><th className="is-num">Son arama</th></tr></thead>
            <tbody>{people.map((item) => { const goal = days === 1 ? item.target || {} : {}; return <tr key={item.user_id}><td><b>{item.name}</b></td><td className="is-num"><Goal value={item.calls} goal={goal.calls} /></td><td className="is-num"><Goal value={item.reached} goal={goal.reached} /></td><td className="is-num">{item.interested}</td><td className="is-num">{item.offers}</td><td className="is-num"><Goal value={item.matches} goal={goal.matches} /></td><td className="is-num">{durationText(item.avg_duration) || "—"}</td><td className="is-num">{item.last_call_at ? ago(item.last_call_at) : "—"}</td></tr>; })}</tbody></table></div></section>
          <section className="cd-box"><h3>Aramadan maça</h3><Bars items={data.funnel} /></section>
          <section className="cd-box"><h3>Saat saat ulaşma</h3>
            <div className="sd-hours" role="img" aria-label={data.hours.map((item) => `${item.hour}:00 ${item.calls} arama ${item.reached} ulaşılan`).join(", ")}>{data.hours.map((item) => <div key={item.hour} title={`${item.hour}:00 · ${item.calls} arama, ${item.reached} ulaşılan`}><span style={{ height: `${(item.calls / top) * 100}%` }}><i style={{ height: `${share(item.reached, item.calls)}%` }} /></span><small>{item.hour}</small></div>)}</div>
            <p className="sd-legend"><span><i />Arama</span><span><i className="is-reached" />Ulaşılan</span>{data.best_hours.length ? <span>Son 30 günde en verimli: {data.best_hours.map((item) => `${item.hour}:00 (%${item.rate})`).join(", ")}</span> : null}</p></section>
          <section className="cd-box"><h3>İstememe nedenleri</h3>{data.loss_reasons.length ? <Bars items={data.loss_reasons} tone="red" /> : <p className="cd-muted">Bu dönemde yok.</p>}</section>
          <section className="cd-box"><h3>Kampanyalar</h3>{data.campaigns.length ? <ul className="sd-camplist">{data.campaigns.map((item) => <li key={item.id}><b>{item.name}</b><small>{item.progress.called}/{item.progress.total} arandı · {item.progress.matches}{item.goal_matches ? `/${item.goal_matches}` : ""} maç · dönüş %{item.progress.conversion}</small></li>)}</ul> : <p className="cd-muted">Süren kampanya yok.</p>}</section>
        </div>
      )}
      {settings ? <Settings onClose={() => setSettings(false)} onSaved={board.reload} /> : null}
    </div>
  );
}
