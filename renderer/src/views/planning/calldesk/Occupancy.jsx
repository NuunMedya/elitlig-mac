// Program → Doluluk: hangi saha hangi gün ne kadar dolu, boş saatler günün
// neresinde. Koyuluk = doluluk; sayı boş saattir. Hücreye tıklayınca o gün
// açılır. Site ve masaüstünde aynıdır.
import React from "react";
import { hhmm, percent } from "./callDeskUtils";
import "./callDesk.css";

/** venues: [{ id, name, days: [{ date, total, taken }] }] · hours: [{ hour, free: { [date]: sayı } }] · days: [{ date, label, sub }] */
export default function Occupancy({ days, venues, hours, onPick }) {
  const maxFree = Math.max(1, ...hours.flatMap((row) => Object.values(row.free)));
  const open = days.filter((day) => venues.some((venue) => venue.days.some((item) => item.date === day.date && item.total)));
  if (!open.length) return <div className="cd-scope cd-empty"><b>Bu haftada açık saat kalmadı</b><p>Sonraki haftaya geçerek doluluğu görebilirsiniz.</p></div>;
  const head = <tr><th><span className="cd-sr">Satır</span></th>{open.map((day) => <th key={day.date}>{day.label}<small>{day.sub}</small></th>)}<th>Hafta</th></tr>;
  return (
    <div className="cd-scope cd-occ">
      <section className="cd-box"><h3>Sahalar</h3><div className="cd-tablewrap"><table className="cd-heat"><thead>{head}</thead>
        <tbody>{venues.map((venue) => {
          const total = venue.days.reduce((sum, day) => sum + day.total, 0);
          const taken = venue.days.reduce((sum, day) => sum + day.taken, 0);
          return <tr key={venue.id}><th scope="row">{venue.name}</th>{open.map((day) => {
            const item = venue.days.find((entry) => entry.date === day.date);
            if (!item?.total) return <td key={day.date}><span className="cd-muted">–</span></td>;
            const rate = percent(item.taken, item.total);
            return <td key={day.date}><button type="button" className="cd-cell" style={{ "--p": `${rate * 0.75}%` }} aria-label={`${venue.name} ${day.label}: %${rate} dolu, ${item.total - item.taken} boş saat`} onClick={() => onPick?.(venue.id, day.date)}><b>%{rate}</b><small>{item.total - item.taken} boş</small></button></td>;
          })}<td className="cd-heat__sum"><b>{total ? `%${percent(taken, total)}` : "–"}</b><small>{total - taken} boş</small></td></tr>;
        })}</tbody></table></div></section>
      <section className="cd-box"><h3>Boş saatler</h3><div className="cd-tablewrap"><table className="cd-heat is-hours"><thead>{head}</thead>
        <tbody>{hours.map((row) => <tr key={row.hour}><th scope="row">{hhmm(row.hour)}</th>{open.map((day) => { const free = row.free[day.date] || 0; return <td key={day.date}><span className="cd-cell" style={{ "--p": `${(free / maxFree) * 60}%` }}>{free || <span className="cd-muted">–</span>}</span></td>; })}<td className="cd-heat__sum">{open.reduce((sum, day) => sum + (row.free[day.date] || 0), 0)}</td></tr>)}</tbody></table></div></section>
    </div>
  );
}
