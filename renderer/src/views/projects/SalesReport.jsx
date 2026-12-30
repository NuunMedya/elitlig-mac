// Kişiler → Rapor: aşama dönüşümü, beklenen gelir (aşama olasılığı), kaynak ve
// sorumlu başarısı, ortalama kapanış süresi, kayıp nedenleri.
import React, { useEffect, useState } from "react";
import { Empty, ErrorNote, Segmented, Spinner } from "../../components/ui";
import { useResource } from "../../api";
import { BASE, money } from "./common";

const pct = (v) => (v == null ? "—" : `%${v}`);

export default function SalesReport({ ctx }) {
  const [days, setDays] = useState("");
  const res = useResource(`${BASE}/${ctx.project.id}/sales-report`, { kind: "customer", ...(days ? { days } : {}) });
  const r = res.data;
  const sign = ctx.leads.map((l) => `${l.id}${l.stage}${l.value ?? ""}`).join("");
  const { reload } = res;
  useEffect(() => { reload({ quiet: true }); }, [sign]); // eslint-disable-line react-hooks/exhaustive-deps
  const saveChance = async (key, value) => {
    const n = Math.round(Number(value));
    if (value === "" || !(n >= 0 && n <= 100)) return;
    const done = await ctx.actions.updateProject({ settings: { lead_stages: ctx.settings.lead_stages.map((s) => (s.key === key ? { ...s, probability: n } : s)) } });
    if (done?.ok) reload({ quiet: true });
  };
  if (!r) return res.loading ? <Spinner /> : <ErrorNote error={res.offline ? { message: "Rapor için internet bağlantısı gerekir." } : res.error} onRetry={reload} />;
  const seg = <Segmented size="sm" value={days} onChange={setDays} options={[["", "Tümü"], ["30", "30 gün"], ["90", "90 gün"], ["365", "1 yıl"]].map(([value, label]) => ({ value, label }))} ariaLabel="Eklenme tarihi" />;
  if (!r.total) return <><div className="pw-bar">{seg}</div><Empty icon="poll" title="Bu dönemde eklenen kişi yok" text={days ? "Daha uzun bir dönem seçin." : "Kişi ekledikçe rapor burada oluşur."} /></>;
  const maxLost = Math.max(1, ...r.lost_reasons.map((x) => x.count));
  return (
    <div className="pw-report">
      <div className="kpis kpis--compact">
        <div className="kpi kpi--blue"><span>Beklenen gelir</span><strong>{money(r.expected_value)}</strong><small>{r.open} açık · toplam {money(r.pipeline_value)}</small></div>
        <div className="kpi kpi--green"><span>Kazanılan</span><strong>{money(r.won_value)}</strong><small>{r.won} kişi</small></div>
        <div className="kpi"><span>Kazanma oranı</span><strong>{pct(r.win_rate)}</strong><small>{r.won} olumlu, {r.lost} olumsuz</small></div>
        <div className="kpi"><span>Ortalama kapanış</span><strong>{r.close_days ? `${r.close_days.average} gün` : "—"}</strong><small>{r.contacts_per_win != null ? `kazanılanda ortalama ${r.contacts_per_win} görüşme` : "henüz kazanılan yok"}</small></div>
      </div>
      <section className="card">
        <header className="card__head"><h2 className="card__title">Aşama dönüşümü</h2>{seg}</header>
        <table className="pw-funnel">
          <thead><tr><th>Aşama</th><th>Ulaşan</th><th className="num">Geçiş</th><th className="num">Şu an</th><th className="num">Değer</th><th className="num">Olasılık</th><th className="num">Beklenen</th></tr></thead>
          <tbody>{r.stages.map((s) => (
            <tr key={s.key}>
              <td><strong>{s.label}</strong></td>
              <td className="pw-funnel__bar"><span style={{ width: `${(s.reached / r.total) * 85}%`, background: s.color }} /><b>{s.reached}</b></td>
              <td className="num">{pct(s.from_previous)}</td><td className="num">{s.current}</td><td className="num">{s.value ? money(s.value) : "—"}</td>
              <td className="num">{s.won || !ctx.canEdit ? `%${s.probability}` : <label className="pw-chance">%<input key={s.probability} type="number" min="0" max="100" defaultValue={s.probability} aria-label={`${s.label} kapanma olasılığı`} onBlur={(e) => { if (String(s.probability) !== e.target.value) saveChance(s.key, e.target.value); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></label>}</td>
              <td className="num">{s.expected ? money(s.expected) : "—"}</td>
            </tr>
          ))}</tbody>
        </table>
        {r.without_value > 0 && <small className="muted">{r.without_value} açık görüşmede değer girilmemiş; beklenen gelire katılmaz.</small>}
      </section>
      <div className="pw-cols">
        {[["Kaynak başarısı", "Kaynak", r.sources.map((s) => ({ ...s, k: s.name || "-", name: s.name || "Kaynak yok" }))], ["Sorumlu başarısı", "Sorumlu", r.owners.map((s) => ({ ...s, k: s.owner_id || 0, name: s.name || "Atanmadı" }))]].map(([title, head, rows]) => (
          <section key={title} className="card"><h2 className="card__title">{title}</h2><table className="table pw-plain"><thead><tr><th>{head}</th><th className="num">Kişi</th><th className="num">Kazanılan</th><th className="num">Oran</th><th className="num">Tutar</th></tr></thead><tbody>{rows.map((s) => <tr key={s.k}><td>{s.name}</td><td className="num">{s.total}</td><td className="num">{s.won}</td><td className="num">{pct(s.win_rate)}</td><td className="num">{s.won_value ? money(s.won_value) : "—"}</td></tr>)}</tbody></table></section>
        ))}
      </div>
      {r.lost_reasons.length > 0 && <section className="card"><h2 className="card__title">Kayıp nedenleri</h2><ul className="pw-lost">{r.lost_reasons.map((x) => <li key={x.name || "-"}><span>{x.name || "Neden yazılmamış"}</span><span><i style={{ width: `${(x.count / maxLost) * 100}%` }} /></span><b>{x.count}</b></li>)}</ul></section>}
    </div>
  );
}
