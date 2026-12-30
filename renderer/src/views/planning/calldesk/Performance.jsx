// Arama performansı: gün / hafta / ay. Arama sayısı, ulaşma ve olumlu oranı,
// ayarlanan maç; zamana göre aramalar, sonuç dağılımı, cevap alınan saatler ve
// kişi bazında tablo. Site ve masaüstünde aynıdır.
import React, { useCallback, useEffect, useState } from "react";
import { Icon, Menu, cls, load, saveTable, store } from "./kit";
import { bestHours, change, durationText, hhmm, outcomeOf, percent, periodTitle, seriesLabel, seriesTitle, shiftPeriod } from "./callDeskUtils";
import "./callDesk.css";

const RANGES = [["day", "Gün"], ["week", "Hafta"], ["month", "Ay"]];
const localDay = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };

const Tile = ({ label, value, note, diff }) => (
  <div className="cd-tile"><span>{label}</span><b>{value}</b><small>{note}{note && diff ? " · " : ""}{diff ? <em className={diff.up ? "is-up" : diff.down ? "is-down" : ""}>{diff.text}</em> : null}</small></div>
);

/** Arama / ulaşma sütunları: tek renk, koyu bölüm ulaşılan. */
function Columns({ rows, label, title }) {
  const [active, setActive] = useState(null);
  const max = Math.max(1, ...rows.map((row) => row.calls));
  const every = Math.ceil(rows.length / 16);
  const shown = active !== null ? rows[active] : null;
  return (
    <figure className="cd-chart">
      <figcaption><span><i className="cd-key is-all" />Arama</span><span><i className="cd-key is-hit" />Ulaşıldı</span><output>{shown ? `${title(shown)}: ${shown.calls} arama, ${shown.reached} ulaşıldı` : `En çok ${max}`}</output></figcaption>
      <div className="cd-columns" style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }} onMouseLeave={() => setActive(null)}>
        {rows.map((row, index) => (
          <button key={row.key ?? row.hour} type="button" className="cd-column" aria-label={`${title(row)}: ${row.calls} arama, ${row.reached} ulaşıldı`} onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} onBlur={() => setActive(null)}>
            <span className="cd-column__plot"><i className="is-all" style={{ height: `${(row.calls / max) * 100}%` }}><i className="is-hit" style={{ height: `${percent(row.reached, row.calls)}%` }} /></i></span>
            <small>{index % every === 0 ? label(row) : ""}</small>
          </button>
        ))}
      </div>
    </figure>
  );
}

/** Neden dağılımı: en sık neden üstte. */
function Reasons({ rows, empty }) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  return rows.length ? <ul className="cd-outcomes">{rows.map((row) => <li key={row.reason || "yok"}><span>{row.label}</span><div className="cd-bar" aria-hidden="true"><i style={{ width: `${(row.count / max) * 100}%` }} /></div><b>{row.count}</b></li>)}</ul> : <p className="cd-muted">{empty}</p>;
}

export default function Performance({ refreshKey = 0, onNotice, compact = false }) {
  const [range, setRange] = useState(() => store.get("performance-range", "week"));
  const [day, setDay] = useState(localDay);
  const [person, setPerson] = useState("");
  const [staff, setStaff] = useState([]);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const fetchData = useCallback(() => {
    let off = false;
    setError("");
    load("/call-desk/stats", { range, date: day, userId: person }).then((body) => { if (!off) setData(body); }).catch((failure) => { if (!off) setError(failure.message); });
    return () => { off = true; };
  }, [range, day, person]);
  useEffect(() => fetchData(), [fetchData, refreshKey]);
  useEffect(() => { load("/call-desk/staff").then((body) => setStaff(body.items || [])).catch(() => {}); }, []);
  const pickRange = (value) => { setRange(value); store.set("performance-range", value); };

  const totals = data?.totals;
  const before = data?.previous;
  const best = bestHours(data?.hours);
  const losses = data?.losses;
  const maxOutcome = Math.max(1, ...(data?.outcomes || []).map((row) => row.count));
  const download = async (kind) => {
    try {
      await saveTable(`Arama performansı ${data.from}`, [["Kişi", (row) => row.name, 160], ["Arama", (row) => row.calls, 80], ["Ulaşılan", (row) => row.reached, 80], ["Ulaşma %", (row) => row.reach_rate, 90], ["Olumlu", (row) => row.positive, 80], ["Olumlu %", (row) => row.positive_rate, 90], ["Mesaj", (row) => row.messages, 80], ["Ayarlanan maç", (row) => row.matches, 110], ["Ort. süre (sn)", (row) => row.avg_duration ?? "", 110]], data.people, kind);
    } catch { onNotice?.("Dosya kaydedilemedi. Yeniden deneyin.", "error"); }
  };

  return (
    <div className={`cd-scope cd-perf${compact ? " is-compact" : ""}`}>
      <div className="cd-toolbar">
        <div className={cls.seg} role="group" aria-label="Dönem">{RANGES.map(([key, text]) => <button key={key} type="button" className={cls.segBtn(range === key)} aria-pressed={range === key} onClick={() => pickRange(key)}>{text}</button>)}</div>
        <div className="cd-row cd-period"><button type="button" className={cls.icon} aria-label="Önceki dönem" onClick={() => setDay(shiftPeriod(range, day, -1))}><Icon name="chevronLeft" /></button><b>{periodTitle(range, data?.from || day, data?.to || day)}</b><button type="button" className={cls.icon} aria-label="Sonraki dönem" disabled={Boolean(data && data.to >= localDay())} onClick={() => setDay(shiftPeriod(range, day, 1))}><Icon name="chevronRight" /></button></div>
        <span className="cd-grow" />
        {staff.length > 1 ? <select className={`${cls.input} cd-select`} value={person} aria-label="Kişi" onChange={(event) => setPerson(event.target.value)}><option value="">Bütün ekip</option>{staff.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select> : null}
        {data?.people?.length && !compact ? <Menu label="İndir" items={[{ label: "Excel (.xlsx)", icon: "download", onClick: () => download("xlsx") }, { label: "CSV", icon: "download", onClick: () => download("csv") }]} /> : null}
      </div>
      {error ? <div className="cd-empty" role="alert"><b>Performans yüklenemedi</b><p>{error}</p><button type="button" className={cls.btn} onClick={fetchData}>Yeniden dene</button></div> : !data ? <p className="cd-muted cd-pad">Hesaplanıyor…</p> : !totals.calls && !totals.matches && !totals.messages && !losses?.cancelled ? (
        <div className="cd-empty"><b>Bu dönemde arama yok</b><p>Aramalar sayfasından kaydedilen her sonuç burada görünür.</p></div>
      ) : (
        <>
          <div className="cd-tiles">
            <Tile label="Arama" value={totals.calls} note={`${totals.teams} takım`} diff={change(totals.calls, before.calls)} />
            <Tile label="Ulaşma oranı" value={`%${totals.reach_rate}`} note={`${totals.reached} görüşme`} diff={before.calls ? change(totals.reach_rate, before.reach_rate, " puan") : null} />
            <Tile label="Olumlu oranı" value={`%${totals.positive_rate}`} note={`${totals.positive} takım maç istedi`} diff={before.reached ? change(totals.positive_rate, before.positive_rate, " puan") : null} />
            <Tile label="Ayarlanan maç" value={totals.matches} note={totals.avg_duration ? `Ortalama görüşme ${durationText(totals.avg_duration)}` : ""} diff={change(totals.matches, before.matches)} />
          </div>
          <div className="cd-grid">
            <section className="cd-box is-wide"><h3>Aramalar</h3><Columns rows={data.series} label={(row) => seriesLabel(range, row.key)} title={(row) => seriesTitle(range, row.key)} /></section>
            <section className="cd-box"><h3>Sonuçlar</h3>
              <ul className="cd-outcomes">{data.outcomes.map((row) => <li key={row.outcome}><span>{outcomeOf(row.outcome).label}</span><div className="cd-bar" aria-hidden="true"><i style={{ width: `${(row.count / maxOutcome) * 100}%` }} /></div><b>{row.count}</b></li>)}</ul>
            </section>
            {!compact && losses && (losses.decline_reasons.length || losses.cancelled) ? (
              <section className="cd-box is-full"><h3>Neden maç olmadı?</h3>
                <div className="cd-losses">
                  <div><h4>İstemeyen takımlar</h4><Reasons rows={losses.decline_reasons} empty="Bu dönemde istemeyen takım yok." /></div>
                  <div><h4>Bozulan maçlar{losses.cancelled ? `: ${losses.cancelled}, yeri dolan ${losses.recovered}` : ""}</h4><Reasons rows={losses.cancel_reasons} empty="Bu dönemde bozulan maç yok." /></div>
                </div>
              </section>
            ) : null}
            {!compact ? (
              <section className="cd-box is-full"><h3>Saatlere göre</h3>
                <p className="cd-muted">{best.length ? `En çok cevap alınan saatler: ${best.map((row) => `${hhmm(row.hour)} (%${row.rate})`).join(", ")}` : "Güvenilir bir saat önerisi için henüz yeterli arama yok."}</p>
                <Columns rows={data.hours} label={(row) => hhmm(row.hour)} title={(row) => `${hhmm(row.hour)}–${hhmm((row.hour + 1) % 24)}`} />
              </section>
            ) : null}
            {!compact ? (
              <section className="cd-box is-full"><h3>Kişiler</h3>
                <div className="cd-tablewrap"><table className="cd-table"><thead><tr><th>Kişi</th><th className="is-num">Arama</th><th className="is-num">Ulaşma</th><th className="is-num">Olumlu</th><th className="is-num">Mesaj</th><th className="is-num">Maç</th><th className="is-num">Ort. süre</th></tr></thead>
                  <tbody>{data.people.map((row) => <tr key={row.user_id || "yok"}><td><b>{row.name}</b></td><td className="is-num">{row.calls}</td><td className="is-num">%{row.reach_rate}</td><td className="is-num">%{row.positive_rate}</td><td className="is-num">{row.messages}</td><td className="is-num">{row.matches}</td><td className="is-num">{durationText(row.avg_duration) || "–"}</td></tr>)}</tbody></table></div>
              </section>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
