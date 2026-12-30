// Muhasebe → Cariler: müşteri / tedarikçi listesi, kart, ekstre, tahsilat ve ödeme.
import React, { useEffect, useMemo, useState } from "react";
import { Btn, Empty, Field, Icon, Menu, Modal, books, copyText, exportSections, inputClass, money, openLink, pdfDoc, printDoc, useAsk, useBook, useNotify, useSection } from "./kit";
import { Chip, Detail, DueText, ErrorBox, Load, PayDialog, Search, Segment, Stat, cx, shortDate } from "./parts";
import { formatIban, lower, methodLabel, reminderText, today, whatsappLink } from "./booksUtils";
import { reportHtml, trDate } from "./docs";

export const KIND = { customer: "Müşteri", supplier: "Tedarikçi", both: "Müşteri ve tedarikçi" };
const AGING = [["current", "Vadesi gelmedi"], ["d30", "0–30 gün"], ["d60", "31–60"], ["d90", "61–90"], ["d90p", "90+"]];

export const PartyForm = ({ party, onClose, onSaved }) => {
  const [form, setForm] = useState({ name: "", kind: "both", contact_name: "", phone: "", email: "", tax_no: "", tax_office: "", iban: "", address: "", note: "", ...Object.fromEntries(Object.entries(party || {}).filter(([, v]) => v != null)) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const input = (k, label, extra = {}) => <Field label={label} wide={extra.wide}><input className={inputClass} value={k === "iban" ? formatIban(form[k]) : form[k]} onChange={set(k)} {...extra} wide={undefined} /></Field>;
  const save = async (merge = false) => {
    setBusy(true);
    const fields = ["name", "kind", "contact_name", "phone", "email", "tax_no", "tax_office", "iban", "address", "note"];
    const body = { ...Object.fromEntries(fields.map((k) => [k, form[k]])), ...(merge ? { merge: true } : {}) };
    let res;
    if (party?.id) res = await books.patch(`/parties/${party.id}`, body);
    else {
      // Kartı olmayan cari: önce eski adıyla kart açılır, ad değiştiyse kayıtlar da taşınır.
      res = await books.post("/parties", party?.name ? { ...body, name: party.name } : body);
      if (res.ok && party?.name && party.name !== form.name.trim()) res = await books.patch(`/parties/${res.data.item.id}`, body);
    }
    setBusy(false);
    if (res.ok) onSaved(res.data.item); else setError(res.error);
  };
  return (
    <Modal title={party?.name ? "Cari bilgileri" : "Yeni cari"} onClose={onClose} footer={<><span className="ac-grow" /><Btn onClick={onClose}>Vazgeç</Btn><Btn kind="primary" disabled={busy || !form.name.trim()} onClick={() => save()}>{busy ? "Kaydediliyor…" : "Kaydet"}</Btn></>}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <ErrorBox error={error} />
        {error?.code === "DUPLICATE_PARTY" && party?.id && <Btn small icon="merge" onClick={() => save(true)}>İki cariyi birleştir</Btn>}
        <div className="ac-form">
          {input("name", "Ad / unvan", { wide: true, autoFocus: true, maxLength: 120 })}
          <Field label="Tür"><select className={inputClass} value={form.kind} onChange={set("kind")}>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          {input("contact_name", "Yetkili kişi")}
          {input("phone", "Telefon", { type: "tel" })}
          {input("email", "E-posta", { type: "email" })}
          {input("tax_office", "Vergi dairesi")}
          {input("tax_no", "Vergi / T.C. no", { inputMode: "numeric" })}
          {input("iban", "IBAN", { wide: true, placeholder: "TR…" })}
          {input("address", "Adres", { wide: true })}
          <Field label="Not" wide><textarea className={inputClass} rows={2} value={form.note} onChange={set("note")} /></Field>
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
};

const Reminder = ({ data, onClose }) => {
  const settings = useBook("/settings");
  const notify = useNotify();
  const [text, setText] = useState(null);
  const auto = useMemo(() => reminderText({ party: data.party.name, contact: data.party.contact_name || "", open: data.open, company: settings.data?.company }), [data, settings.data]);
  const value = text ?? auto;
  return (
    <Modal title="Ödeme hatırlatması" onClose={onClose} footer={<><Btn icon="copy" onClick={() => { copyText(value); notify("Metin kopyalandı."); }}>Kopyala</Btn><span className="ac-grow" /><Btn kind="primary" icon="whatsapp" onClick={() => { openLink(whatsappLink(data.party.phone, value)); onClose(); }}>WhatsApp'ta aç</Btn></>}>
      <Field label="Mesaj"><textarea className={inputClass} rows={11} value={value} onChange={(e) => setText(e.target.value)} /></Field>
      {!data.party.phone && <p className="ac-hint">Bu carinin telefonu kayıtlı değil; WhatsApp'ta kişiyi siz seçersiniz.</p>}
    </Modal>
  );
};

const PartyDetail = ({ name, accounts, onBack, onRename, onChanged, go }) => {
  const [range, setRange] = useState({ from: "", to: "" });
  const [dialog, setDialog] = useState(null);
  const res = useBook("/parties/statement", { name, ...(range.from ? { from: range.from } : {}), ...(range.to ? { to: range.to } : {}) });
  const settings = useBook("/settings");
  const notify = useNotify();
  const ask = useAsk();
  const refresh = (message) => { setDialog(null); if (message) notify(message); res.reload(); onChanged(); };
  const data = res.data;
  const party = data?.party;

  const sections = () => [{
    title: "Ekstre", columns: [{ label: "Tarih" }, { label: "İşlem", width: 260 }, { label: "Belge no" }, { label: "Borç", money: true }, { label: "Alacak", money: true }, { label: "Bakiye", money: true }],
    rows: [...(range.from ? [[trDate(range.from), "Devreden bakiye", "", "", "", data.statement.opening]] : []), ...data.statement.items.map((x) => [trDate(x.date), x.kind === "payment" ? `${x.title}${x.method ? ` (${methodLabel(x.method)})` : ""} — ${x.note}` : x.title, x.document_no, x.debit || "", x.credit || "", x.balance])],
    total: ["", "Toplam", "", data.statement.totals.debit, data.statement.totals.credit, data.statement.closing],
  }];
  const html = () => reportHtml({ title: "Cari ekstresi", subtitle: `${party.name}${range.from || range.to ? ` · ${trDate(range.from) || "…"} – ${trDate(range.to) || trDate(today())}` : ""}`, company: settings.data?.company, kpis: [["Tahsil edilecek", party.receivable], ["Ödenecek", party.payable], ["Bakiye", party.balance]], sections: sections() });
  const removeCard = async () => {
    if (!(await ask({ title: "Cari kartı silinsin mi?", message: "Telefon, vergi no ve IBAN bilgisi silinir. Kayıtlar ve bakiye durur.", confirm: "Kartı sil", danger: true }))) return;
    const r = await books.del(`/parties/${party.id}`);
    if (r.ok) refresh("Cari kartı silindi."); else notify(r.error?.message, "error");
  };

  return (
    <Detail title={party?.name || name} subtitle={party && [party.has_card && KIND[party.kind], party.contact_name, party.phone].filter(Boolean).join(" · ")} onBack={onBack} actions={party && (
      <>
        {party.receivable > 0 && <Btn kind="primary" icon="in" onClick={() => setDialog({ pay: { kind: "party", name: party.name, type: "income", amount: party.receivable, title: party.name } })}>Tahsilat</Btn>}
        {party.payable > 0 && <Btn kind={party.receivable > 0 ? "" : "primary"} icon="out" onClick={() => setDialog({ pay: { kind: "party", name: party.name, type: "expense", amount: party.payable, title: party.name } })}>Ödeme</Btn>}
        <Menu items={[
          { label: "Bilgileri düzenle", icon: "edit", onSelect: () => setDialog({ edit: true }) },
          party.receivable > 0 && { label: "Ödeme hatırlat", icon: "whatsapp", onSelect: () => setDialog({ remind: true }) },
          { label: "Fatura kes", icon: "invoice", onSelect: () => go("faturalar", { new: "sale", party: party.name }) },
          { label: "Kayıtlarını gör", icon: "search", onSelect: () => go("on-muhasebe", { party: party.name }) },
          pdfDoc && { label: "Ekstre PDF", icon: "quote", onSelect: () => pdfDoc(html(), `Ekstre ${party.name}`) },
          { label: pdfDoc ? "Ekstre yazdır" : "Ekstre yazdır / PDF", icon: "print", onSelect: () => printDoc(html(), "Cari ekstresi") },
          { label: "Ekstre Excel", icon: "excel", onSelect: () => exportSections("xlsx", `Ekstre ${party.name}`, sections()) },
          party.has_card && { label: "Kartı sil", icon: "trash", danger: true, onSelect: removeCard },
        ]} />
      </>
    )}>
      <Load res={res}>{(d) => (
        <>
          <div className="ac-stats ac-stats--3">
            <Stat tone={d.party.balance < 0 ? "bad" : d.party.balance > 0 ? "ok" : ""} label="Bakiye" value={Math.abs(d.party.balance)} hint={d.party.balance > 0 ? "Size borçlu" : d.party.balance < 0 ? "Siz borçlusunuz" : "Hesap kapalı"} />
            <Stat label="Tahsil edilecek" value={d.party.receivable} hint={d.party.overdue_receivable ? <span className="is-bad">{money(d.party.overdue_receivable)} gecikti</span> : ""} />
            <Stat label="Ödenecek" value={d.party.payable} hint={d.party.overdue_payable ? <span className="is-bad">{money(d.party.overdue_payable)} gecikti</span> : ""} />
          </div>
          {(d.party.iban || d.party.tax_no || d.party.address || d.party.note || d.party.email) && (
            <div className="ac-facts">
              {d.party.iban && <button type="button" title="Kopyala" onClick={() => { copyText(d.party.iban); notify("IBAN kopyalandı."); }}><small>IBAN</small>{formatIban(d.party.iban)} <Icon name="copy" /></button>}
              {d.party.tax_no && <span><small>Vergi no</small>{d.party.tax_no}{d.party.tax_office && ` · ${d.party.tax_office}`}</span>}
              {d.party.email && <span><small>E-posta</small>{d.party.email}</span>}
              {d.party.address && <span><small>Adres</small>{d.party.address}</span>}
              {d.party.note && <span><small>Not</small>{d.party.note}</span>}
            </div>
          )}
          {[["receivable", "Alacak yaşlandırma"], ["payable", "Borç yaşlandırma"]].filter(([k]) => d.party[k] > 0).map(([k, label]) => (
            <div key={k} className="ac-aging" aria-label={label}><strong>{label}</strong>{AGING.map(([b, l]) => <span key={b} className={cx(d.party[`aging_${k}`][b] > 0 && (b === "current" ? "is-on" : "is-late"))}><small>{l}</small>{money(d.party[`aging_${k}`][b])}</span>)}</div>
          ))}
          {d.open.length > 0 && (
            <section className="ac-card">
              <header className="ac-card__head"><h3>Açık kayıtlar</h3></header>
              <ul className="ac-list">{d.open.map((x) => (
                <li key={x.source + x.id} className="ac-item">
                  <span className={cx("ac-dir", x.type === "income" ? "is-in" : "is-out")}><Icon name={x.type === "income" ? "in" : "out"} /></span>
                  <button type="button" className="ac-item__main" onClick={() => (x.invoice_id ? go("faturalar", x.invoice_id) : x.source === "ledger" ? go("on-muhasebe", x.id) : go("hesaplar"))}><strong>{x.title}{x.installment_count ? ` (${x.installment_no}/${x.installment_count})` : ""}</strong><small>{shortDate(x.due_date)} · <DueText due={x.due_date} overdue={x.overdue} /></small></button>
                  <b className={x.type === "income" ? "ac-in" : "ac-out"}>{money(x.amount)}</b>
                  <Btn small onClick={() => setDialog({ pay: { ...x, kind: x.source === "ledger" ? "entry" : "finance", party: d.party.name } })}>{x.type === "income" ? "Tahsil et" : "Öde"}</Btn>
                </li>
              ))}</ul>
            </section>
          )}
          <section className="ac-card">
            <header className="ac-card__head"><h3>Ekstre</h3><div className="ac-range"><input type="date" className={inputClass} aria-label="Başlangıç" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /><span>–</span><input type="date" className={inputClass} aria-label="Bitiş" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></div></header>
            {d.statement.items.length ? (
              <div className="ac-table"><table>
                <thead><tr><th>Tarih</th><th>İşlem</th><th className="n">Borç</th><th className="n">Alacak</th><th className="n">Bakiye</th></tr></thead>
                <tbody>
                  {range.from && <tr className="is-muted"><td>{shortDate(range.from)}</td><td>Devreden bakiye</td><td /><td /><td className="n">{money(d.statement.opening)}</td></tr>}
                  {d.statement.items.map((x) => <tr key={x.kind + x.source + x.ref}><td>{shortDate(x.date)}</td><td><strong>{x.title}</strong><small>{[x.kind === "payment" && x.note, x.document_no, x.method && methodLabel(x.method)].filter(Boolean).join(" · ")}</small></td><td className="n">{x.debit ? money(x.debit) : ""}</td><td className="n">{x.credit ? money(x.credit) : ""}</td><td className={cx("n", x.balance < 0 && "ac-out")}><b>{money(x.balance)}</b></td></tr>)}
                </tbody>
                <tfoot><tr><td colSpan={2}>Toplam</td><td className="n">{money(d.statement.totals.debit)}</td><td className="n">{money(d.statement.totals.credit)}</td><td className="n">{money(d.statement.closing)}</td></tr></tfoot>
              </table></div>
            ) : <p className="ac-hint">Bu aralıkta hareket yok.</p>}
          </section>
        </>
      )}</Load>
      {dialog?.pay && <PayDialog target={dialog.pay} accounts={accounts} onClose={() => setDialog(null)} onDone={refresh} />}
      {dialog?.edit && <PartyForm party={party} onClose={() => setDialog(null)} onSaved={(item) => { setDialog(null); notify("Cari kaydedildi."); if (item.name !== name) onRename(item.name); else res.reload(); onChanged(); }} />}
      {dialog?.remind && <Reminder data={data} onClose={() => setDialog(null)} />}
    </Detail>
  );
};

export default function Parties({ accounts = [], arg, argSeq, go, onChanged }) {
  const res = useBook("/parties");
  const notify = useNotify();
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (arg === "receivable" || arg === "payable") { setTab(arg); setOpen(null); } else if (arg?.party) setOpen(arg.party);
  }, [arg, argSeq]);
  const all = useMemo(() => res.data?.items || [], [res.data]);
  const live = all.filter((p) => !p.archived);
  const shown = live.filter((p) => (tab === "all" || p[tab] > 0) && (!query || lower([p.name, p.contact_name, p.phone, p.tax_no].filter(Boolean).join(" ")).includes(lower(query.trim()))));
  const list = () => [{ title: "Cariler", columns: [{ label: "Cari", width: 220 }, { label: "Telefon" }, { label: "Vergi no" }, { label: "Alacak", money: true }, { label: "Borç", money: true }, { label: "Geciken", money: true }, { label: "Bakiye", money: true }], rows: shown.map((p) => [p.name, p.phone || "", p.tax_no || "", p.receivable, p.payable, p.overdue_receivable, p.balance]) }];
  useSection({ primary: open ? null : { label: "Yeni cari", onClick: () => setAdding(true) }, menu: open ? [] : [{ label: "Listeyi Excel'e aktar", icon: "excel", disabled: !shown.length, onSelect: () => exportSections("xlsx", "Cariler", list()) }] });
  const changed = () => { res.reload(); onChanged?.(); };

  return (
    <div className="ac">
      {open ? <PartyDetail key={open} name={open} accounts={accounts} go={go} onBack={() => setOpen(null)} onRename={setOpen} onChanged={changed} /> : (
        <Load res={res}>{(d) => (
          <>
            <div className="ac-stats ac-stats--3">
              <Stat icon="in" label="Tahsil edilecek" value={d.totals.receivable} />
              <Stat icon="out" label="Ödenecek" value={d.totals.payable} />
              <Stat icon="alert" tone={d.totals.overdue_receivable ? "bad" : ""} label="Geciken alacak" value={d.totals.overdue_receivable} />
            </div>
            <div className="ac-bar"><Segment label="Cari süzgeci" value={tab} onChange={setTab} options={[["all", "Tümü", live.length], ["receivable", "Bize borçlu", live.filter((p) => p.receivable > 0).length], ["payable", "Borçlu olduklarımız", live.filter((p) => p.payable > 0).length]]} /><Search value={query} onChange={setQuery} placeholder="Ad, telefon, vergi no" /></div>
            {shown.length ? (
              <ul className="ac-list ac-card ac-card--flush">{shown.map((p) => (
                <li key={p.key}><button type="button" className="ac-item ac-item--link" onClick={() => setOpen(p.name)}>
                  <span className="ac-avatar">{p.name.slice(0, 1).toLocaleUpperCase("tr-TR")}</span>
                  <span className="ac-item__main"><strong>{p.name}</strong><small>{[p.has_card ? p.contact_name || KIND[p.kind] : "", p.phone, p.last && `son hareket ${shortDate(p.last)}`].filter(Boolean).join(" · ")}</small></span>
                  {(p.overdue_receivable > 0 || p.overdue_payable > 0) && <Chip state="overdue">Gecikti</Chip>}
                  <span className="ac-item__amount"><b className={p.balance > 0 ? "ac-in" : p.balance < 0 ? "ac-out" : ""}>{money(Math.abs(p.balance))}</b><small>{p.balance > 0 ? "bize borçlu" : p.balance < 0 ? "borçluyuz" : "kapalı"}</small></span>
                  <Icon name="next" />
                </button></li>
              ))}</ul>
            ) : <div className="ac-card"><Empty icon="party" title={live.length ? "Uyan cari yok" : "Henüz cari yok"} text={live.length ? "Aramayı ya da süzgeci değiştirin." : "Kayıtlara cari adı yazdıkça burada kendiliğinden listelenir."} action={!live.length && <Btn kind="primary" icon="plus" onClick={() => setAdding(true)}>Cari ekle</Btn>} /></div>}
          </>
        )}</Load>
      )}
      {adding && <PartyForm onClose={() => setAdding(false)} onSaved={(item) => { setAdding(false); notify("Cari eklendi."); changed(); setOpen(item.name); }} />}
    </div>
  );
}
