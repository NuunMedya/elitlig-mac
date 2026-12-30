// Muhasebe → Özet: nakit, bu ay, alacak / borç, sıradaki ödemeler, 90 günlük tahmin.
import React, { useState } from "react";
import { Btn, Empty, Icon, money, useBook, useNotify, useSection } from "./kit";
import { Bars, DueText, Load, PayDialog, Stat, cx, shortDate } from "./parts";
import { today } from "./booksUtils";

const change = (now, before) => {
  if (!before) return now ? "geçen ay kayıt yok" : "";
  const p = Math.round(((now - before) / Math.abs(before)) * 100);
  return `geçen aya göre ${p > 0 ? "+" : ""}${p.toLocaleString("tr-TR")}%`;
};

/** Haftalık giriş / çıkış çubukları ve bakiye çizgisi. */
const Forecast = ({ data }) => {
  const [hover, setHover] = useState(null);
  const { points } = data;
  const W = 620; const H = 200; const pad = { l: 8, r: 8, t: 12, b: 24 };
  const top = Math.max(1, data.start, ...points.map((p) => Math.max(p.balance, p.in, p.out)));
  const low = Math.min(0, ...points.map((p) => p.balance));
  const y = (v) => pad.t + ((top - v) / (top - low)) * (H - pad.t - pad.b);
  const slot = (W - pad.l - pad.r) / points.length;
  const x = (i) => pad.l + slot * i + slot / 2;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.balance)}`).join("");
  const at = hover == null ? null : points[hover];
  return (
    <figure className="ac-forecast" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`90 günlük nakit tahmini: bugün ${money(data.start)}, sonunda ${money(data.end)}, en düşük ${money(data.lowest.balance)}`}>
        <path className="ac-forecast__area" d={`${line}L${x(points.length - 1)},${y(0)}L${x(0)},${y(0)}Z`} />
        <line className="ac-forecast__zero" x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} />
        {points.map((p, i) => (
          <g key={p.from} onMouseEnter={() => setHover(i)}>
            <rect className={cx("ac-forecast__hit", hover === i && "is-active")} x={x(i) - slot / 2} y={0} width={slot} height={H - pad.b + 4} />
            {p.in > 0 && <rect className="is-in" x={x(i) - 8} y={y(p.in)} width={7} height={y(0) - y(p.in)} rx={2} />}
            {p.out > 0 && <rect className="is-out" x={x(i) + 1} y={y(p.out)} width={7} height={y(0) - y(p.out)} rx={2} />}
            {i % 2 === 0 && <text x={x(i)} y={H - 6} textAnchor="middle">{shortDate(p.from)}</text>}
          </g>
        ))}
        <path className="ac-forecast__line" d={line} />
        {at && <circle className="ac-forecast__dot" cx={x(hover)} cy={y(at.balance)} r={4} />}
      </svg>
      <figcaption>{at
        ? <><b>{shortDate(at.from)} – {shortDate(at.to)}</b><span className="ac-in">+{money(at.in)}</span><span className="ac-out">−{money(at.out)}</span><span>Bakiye <b>{money(at.balance)}</b></span></>
        : <><span><i className="ac-key is-in" />Girecek {money(data.income)}</span><span><i className="ac-key is-out" />Çıkacak {money(data.expense)}</span><span><i className="ac-key is-line" />Bakiye</span></>}
      </figcaption>
    </figure>
  );
};

export default function Overview({ accounts = [], go, onChanged }) {
  const res = useBook("/overview");
  const notify = useNotify();
  const [pay, setPay] = useState(null);
  const [all, setAll] = useState(false);
  useSection({ primary: { label: "Yeni kayıt", onClick: () => go("on-muhasebe", "new") }, menu: [
    { label: "Yeni fatura", icon: "invoice", onSelect: () => go("faturalar", "new") }, { label: "Banka hareketi aktar", icon: "upload", onSelect: () => go("on-muhasebe", "import") },
  ] });
  const done = (message) => { setPay(null); notify(message); res.reload(); onChanged?.(); };

  return (
    <div className="ac">
      <Load res={res}>{(d) => {
        const { month: m } = d;
        const shown = all ? d.due : d.due.slice(0, 8);
        if (d.empty) return <div className="ac-card"><Empty icon="wallet" title="Muhasebeye başlayın" text="Kasa ya da banka hesabınızı açın, sonra ilk gelir veya giderinizi yazın." action={<div className="ac-row"><Btn kind="primary" icon="bank" onClick={() => go("hesaplar")}>Hesap aç</Btn><Btn icon="plus" onClick={() => go("on-muhasebe", "new")}>Kayıt ekle</Btn></div>} /></div>;
        return (
          <>
            <div className="ac-stats ac-stats--4">
              <Stat tone="hero" icon="wallet" label="Toplam nakit" value={d.cash.total} hint={d.cash.cards ? `Kart borcu ${money(Math.abs(d.cash.cards))}` : d.cash.accounts.length ? `${d.cash.accounts.length} hesap` : "Henüz hesap yok"} onClick={() => go("hesaplar")} />
              <Stat tone={m.net < 0 ? "bad" : "ok"} icon={m.net < 0 ? "down" : "up"} label="Bu ay net" value={m.net} hint={change(m.net, m.previous.net)} onClick={() => go("raporlar")} />
              <Stat icon="in" label="Tahsil edilecek" value={d.receivable.total} hint={d.receivable.overdue ? <span className="is-bad">{money(d.receivable.overdue)} gecikti</span> : `${d.receivable.count} kayıt`} onClick={() => go("cariler", "receivable")} />
              <Stat icon="out" label="Ödenecek" value={d.payable.total} hint={d.payable.overdue ? <span className="is-bad">{money(d.payable.overdue)} gecikti</span> : `${d.payable.count} kayıt`} onClick={() => go("cariler", "payable")} />
            </div>
            <div className="ac-split">
              <section className="ac-card">
                <header className="ac-card__head"><h3>Sıradaki ödemeler</h3><small>Gecikenler ve 14 gün</small></header>
                {!d.due.length && <Empty icon="check" title="Yaklaşan ödeme yok" text="Vadesi 14 gün içinde olan alacak ve borçlar burada görünür." />}
                <ul className="ac-list">
                  {shown.map((x) => (
                    <li key={x.key} className="ac-item">
                      <span className={cx("ac-dir", x.type === "income" ? "is-in" : "is-out")}><Icon name={x.source === "recurring" ? "repeat" : x.type === "income" ? "in" : "out"} /></span>
                      <button type="button" className="ac-item__main" onClick={() => (x.invoice_id ? go("faturalar", x.invoice_id) : x.source === "recurring" ? go("duzenli") : x.source === "ledger" ? go("on-muhasebe", x.id) : go("hesaplar"))}>
                        <strong>{x.title}</strong><small>{x.party && `${x.party} · `}<DueText due={x.due_date} overdue={x.overdue} /></small>
                      </button>
                      <b className={x.type === "income" ? "ac-in" : "ac-out"}>{x.estimated && "~"}{money(x.amount)}</b>
                      <Btn small aria-label={`${x.title}: ${x.type === "income" ? "tahsil et" : "öde"}`} onClick={() => setPay({ ...x, kind: x.source === "ledger" ? "entry" : x.source === "entry" ? "finance" : "recurring" })}>{x.type === "income" ? "Tahsil et" : "Öde"}</Btn>
                    </li>
                  ))}
                </ul>
                {d.due.length > 8 && <button type="button" className="ac-more" onClick={() => setAll(!all)}>{all ? "Daha az göster" : `Tümünü göster (${d.due_count})`}</button>}
              </section>
              <div className="ac-stack">
                <section className="ac-card">
                  <header className="ac-card__head"><h3>90 günlük nakit tahmini</h3></header>
                  <Forecast data={d.forecast} />
                  {d.forecast.lowest.balance < 0
                    ? <p className="ac-callout is-bad"><Icon name="alert" /> {shortDate(d.forecast.lowest.date)} civarında nakit {money(d.forecast.lowest.balance)} seviyesine iniyor.</p>
                    : <p className="ac-hint">En düşük: {money(d.forecast.lowest.balance)}{d.forecast.lowest.date > today() ? `, ${shortDate(d.forecast.lowest.date)}` : ""}</p>}
                </section>
                <section className="ac-card">
                  <header className="ac-card__head"><h3>Bu ay</h3></header>
                  <dl className="ac-pairs"><div><dt>Gelir</dt><dd className="ac-in">{money(m.income)}</dd><small>{change(m.income, m.previous.income)}</small></div><div><dt>Gider</dt><dd className="ac-out">{money(m.expense)}</dd><small>{change(m.expense, m.previous.expense)}</small></div></dl>
                  {d.top_expenses.length > 0 && <><h4>En büyük giderler</h4><Bars tone="out" rows={d.top_expenses.map((c) => ({ label: c.name, value: c.total, hint: c.previous ? change(c.total, c.previous) : "" }))} /></>}
                </section>
              </div>
            </div>
          </>
        );
      }}</Load>
      {pay && <PayDialog target={pay} accounts={accounts} onClose={() => setPay(null)} onDone={done} />}
    </div>
  );
}
