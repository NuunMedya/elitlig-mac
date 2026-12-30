// Muhasebe → Raporlar: gelir tablosu, kategoriler, KDV, nakit akışı, yaşlandırma, hesap mutabakatı.
import React, { useState } from "react";
import { Empty, Icon, exportSections, inputClass, isDesktopApp, money, pdfDoc, printDoc, useBook, useSection } from "./kit";
import { Bars, Load, Stat, cx, monthName, shortDate } from "./parts";
import { addMonths, today } from "./booksUtils";
import { reportHtml, trDate } from "./docs";

const TABS = [["income", "Gelir tablosu"], ["categories", "Kategoriler"], ["vat", "KDV özeti"], ["cash", "Nakit akışı"], ["aging", "Yaşlandırma"], ["accounts", "Hesap mutabakatı"]];
const AGING = [["current", "Gelmedi"], ["d30", "0–30"], ["d60", "31–60"], ["d90", "61–90"], ["d90p", "90+"]];
const PRESETS = [["year", "Bu yıl"], ["quarter", "Bu çeyrek"], ["month", "Bu ay"], ["last_month", "Geçen ay"], ["last_year", "Geçen yıl"], ["custom", "Özel aralık"]];
const lastDay = (first) => { const next = addMonths(first, 1); return new Date(Date.parse(`${next}T00:00:00Z`) - 86400000).toISOString().slice(0, 10); };
export const presetRange = (key, now = today()) => {
  const y = now.slice(0, 4);
  const month = `${now.slice(0, 7)}-01`;
  if (key === "month") return { from: month, to: lastDay(month) };
  if (key === "last_month") { const p = addMonths(month, -1); return { from: p, to: lastDay(p) }; }
  if (key === "quarter") { const q = `${y}-${String(Math.floor((+now.slice(5, 7) - 1) / 3) * 3 + 1).padStart(2, "0")}-01`; return { from: q, to: lastDay(addMonths(q, 2)) }; }
  if (key === "last_year") return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
  return { from: `${y}-01-01`, to: now };
};
const M = { money: true };

/** Ekrandaki tablo ile çıktı aynı bölümlerden çizilir. */
export function reportSections(d, tab) {
  if (tab === "income") {
    // Dönemin başındaki boş aylar gösterilmez (yeni başlayan defterde sütunlar boşa gitmesin).
    const full = d.income_statement;
    const first = Math.max(0, full.months.findIndex((_, i) => full.totals.income[i] || full.totals.expense[i]));
    const cut = (list) => list.slice(first);
    const s = { months: cut(full.months), income: full.income.map((r) => ({ ...r, values: cut(r.values) })), expense: full.expense.map((r) => ({ ...r, values: cut(r.values) })), totals: { ...full.totals, income: cut(full.totals.income), expense: cut(full.totals.expense), net: cut(full.totals.net) } };
    const columns = [{ label: "", width: 190 }, ...s.months.map((m) => ({ label: `${monthName(m)} ${m.slice(2, 4)}`, ...M })), { label: "Toplam", ...M }];
    const group = (title, rows, totals, total) => [{ bold: true, cells: [title, ...totals, total] }, ...rows.map((r) => [r.category, ...r.values, r.total])];
    return [{ title: "Gelir tablosu", columns, rows: [...group("Gelir", s.income, s.totals.income, s.totals.income_total), ...group("Gider", s.expense, s.totals.expense, s.totals.expense_total)], total: ["Net", ...s.totals.net, s.totals.net_total] }];
  }
  if (tab === "categories") {
    const columns = [{ label: "Kategori", width: 190 }, { label: "Kayıt", num: true }, { label: "Bu dönem", ...M }, { label: "Önceki dönem", ...M }, { label: "Fark", ...M }];
    const make = (title, list) => (list.length ? [{ title, columns, rows: list.map((c) => [c.name, String(c.count), c.total, c.previous, c.change]) }] : []);
    return [...make("Gelir", d.categories.filter((c) => c.type === "income")), ...make("Gider", d.categories.filter((c) => c.type === "expense")), ...make("Proje geliri", d.projects.filter((c) => c.type === "income")), ...make("Proje gideri", d.projects.filter((c) => c.type === "expense"))];
  }
  if (tab === "vat") {
    return [
      { title: "Aylara göre KDV", columns: [{ label: "Ay" }, { label: "Hesaplanan", ...M }, { label: "İndirilecek", ...M }, { label: "Fark", ...M }], rows: d.vat.months.map((m) => [monthName(m.month, true), m.collected, m.deductible, m.balance]), total: ["Toplam", d.vat.collected, d.vat.deductible, d.vat.balance] },
      ...(d.vat.rates.length ? [{ title: "Oranlara göre", columns: [{ label: "Oran" }, { label: "Satış matrahı", ...M }, { label: "Satış KDV", ...M }, { label: "Alış matrahı", ...M }, { label: "Alış KDV", ...M }], rows: d.vat.rates.map((r) => [`%${r.rate}`, r.sales_net, r.sales_vat, r.purchase_net, r.purchase_vat]) }] : []),
    ];
  }
  if (tab === "cash") return [{ title: "Nakit akışı", columns: [{ label: "Ay" }, { label: "Giren", ...M }, { label: "Çıkan", ...M }, { label: "Net", ...M }, { label: "Birikimli", ...M }], rows: d.cash.map((m) => [monthName(m.month, true), m.in, m.out, m.net, m.cumulative]) }];
  if (tab === "aging") {
    const columns = [{ label: "Cari", width: 200 }, ...AGING.map(([, l]) => ({ label: l, ...M })), { label: "Toplam", ...M }];
    const total = (list, k) => list.reduce((s, r) => s + Math.round(r[k] * 100), 0) / 100;
    const make = (title, list) => (list.length ? [{ title, columns, rows: list.map((r) => [r.name, ...AGING.map(([k]) => r[k]), r.total]), total: ["Toplam", ...AGING.map(([k]) => total(list, k)), total(list, "total")] }] : []);
    return [...make("Alacaklar", d.aging.receivable), ...make("Borçlar", d.aging.payable)];
  }
  return [{ title: "Hesap mutabakatı", columns: [{ label: "Hesap", width: 200 }, { label: "Açılış", ...M }, { label: "Giren", ...M }, { label: "Çıkan", ...M }, { label: "Kapanış", ...M }, { label: "Hareket", num: true }], rows: d.accounts.map((a) => [a.name + (a.city_name ? ` · ${a.city_name}` : ""), a.opening, a.in, a.out, a.closing, String(a.count)]) }];
}

const Table = ({ section, tab }) => (
  <div className="ac-table ac-table--report"><table>
    <thead><tr>{section.columns.map((c, i) => <th key={c.label + i} className={c.money || c.num ? "n" : ""}>{c.label}</th>)}</tr></thead>
    <tbody>{section.rows.map((r, i) => <tr key={i} className={r.bold ? "is-bold" : ""}>{(r.cells || r).map((v, c) => { const col = section.columns[c]; const signed = col.money && (tab === "cash" || col.label === "Fark"); return <td key={c} className={cx((col.money || col.num) && "n", col.money && !v && "is-zero", signed && v < 0 && "ac-out")}>{col.money ? (v ? money(v) : "—") : v}</td>; })}</tr>)}</tbody>
    {section.total && <tfoot><tr>{section.total.map((v, c) => <td key={c} className={cx(c && "n", c && v < 0 && "ac-out")}>{c ? money(v) : v}</td>)}</tr></tfoot>}
  </table></div>
);

export default function Reports() {
  const [preset, setPreset] = useState("year");
  const [range, setRange] = useState(() => presetRange("year"));
  const [tab, setTab] = useState("income");
  const valid = range.from && range.to && range.from <= range.to;
  const res = useBook(valid ? "/reports" : "", range);
  const settings = useBook("/settings");
  const label = TABS.find(([k]) => k === tab)[1];
  const period = `${trDate(range.from)} – ${trDate(range.to)}`;
  const sections = res.data ? reportSections(res.data, tab) : [];
  const name = `${label} ${range.from} ${range.to}`;
  const html = () => {
    const page = reportHtml({ title: label, subtitle: period, company: settings.data?.company, sections });
    return sections.some((s) => s.columns.length > 8) ? page.replace("size:A4", "size:A4 landscape").replace("td{padding:7px 8px", "td{font-size:9.5px;padding:5px 4px") : page;
  };
  const none = !sections.some((s) => s.rows.length);
  useSection({
    primary: { label: "Excel", icon: "excel", disabled: none, onClick: () => exportSections("xlsx", name, sections) },
    menu: [
      pdfDoc && { label: "PDF kaydet", icon: "quote", disabled: none, onSelect: () => pdfDoc(html(), name) },
      { label: isDesktopApp ? "Yazdır" : "Yazdır / PDF", icon: "print", disabled: none, onSelect: () => printDoc(html(), label) },
      { label: "CSV", icon: "file", disabled: none, onSelect: () => exportSections("csv", name, sections) },
      { label: "Bütün raporlar (Excel)", icon: "excel", disabled: !res.data, onSelect: () => exportSections("xlsx", `Muhasebe raporları ${range.from} ${range.to}`, TABS.flatMap(([k, l]) => reportSections(res.data, k).map((s) => ({ ...s, title: k === "aging" || k === "categories" ? `${l} ${s.title}` : s.title })))) },
    ],
  });
  return (
    <div className="ac">
      <div className="ac-bar">
        <select className={cx(inputClass, "ac-auto")} aria-label="Dönem" value={preset} onChange={(e) => { setPreset(e.target.value); if (e.target.value !== "custom") setRange(presetRange(e.target.value)); }}>{PRESETS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        {preset === "custom" ? <div className="ac-range"><input type="date" className={inputClass} aria-label="Başlangıç" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /><span>–</span><input type="date" className={inputClass} aria-label="Bitiş" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></div> : <span className="ac-hint">{shortDate(range.from)} – {shortDate(range.to)}</span>}
      </div>
      <div className="ac-tabs" role="tablist" aria-label="Raporlar">{TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "is-active" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      <Load res={res}>{(d) => (
        <>
          {tab === "income" && <div className="ac-stats ac-stats--3"><Stat icon="in" label="Gelir" value={d.income_statement.totals.income_total} /><Stat icon="out" label="Gider" value={d.income_statement.totals.expense_total} /><Stat tone={d.income_statement.totals.net_total < 0 ? "bad" : "ok"} label="Net" value={d.income_statement.totals.net_total} /></div>}
          {tab === "vat" && <div className="ac-stats ac-stats--3"><Stat label="Hesaplanan KDV" value={d.vat.collected} hint={d.vat.withheld ? `Ayrıca ${money(d.vat.withheld)} tevkif edildi` : ""} /><Stat label="İndirilecek KDV" value={d.vat.deductible} /><Stat tone={d.vat.balance > 0 ? "bad" : "ok"} label={d.vat.balance >= 0 ? "Ödenecek KDV" : "Devreden KDV"} value={Math.abs(d.vat.balance)} /></div>}
          {tab === "categories" && !none && <div className="ac-split ac-split--even">{[["income", "Gelir"], ["expense", "Gider"]].map(([type, title]) => { const list = d.categories.filter((c) => c.type === type && c.total); return <section key={type} className="ac-card"><header className="ac-card__head"><h3>{title}</h3></header>{list.length ? <Bars tone={type === "income" ? "in" : "out"} rows={list.slice(0, 8).map((c) => ({ label: c.name, value: c.total, hint: c.previous ? `önceki dönem ${money(c.previous)}` : "" }))} /> : <p className="ac-hint">Kayıt yok.</p>}</section>; })}</div>}
          {none ? <div className="ac-card"><Empty icon="chart" title="Bu dönemde veri yok" text="Başka bir dönem seçin." /></div> : sections.map((s) => (
            <section key={s.title} className="ac-card ac-card--flush"><header className="ac-card__head"><h3>{s.title}</h3></header><Table section={s} tab={tab} /></section>
          ))}
          {tab === "vat" && <p className="ac-hint"><Icon name="info" /> KDV, belge tarihine göre ve ödenmemiş kayıtlar dahil hesaplanır. Beyanname öncesi muhasebecinizle doğrulayın.</p>}
        </>
      )}</Load>
    </div>
  );
}
