// Muhasebe → Faturalar: satış, alış ve teklif belgeleri; satır kalemleri, KDV,
// iskonto, tevkifat, stopaj; tahsilat, yazdırma, kopyalama, tekliften faturaya.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Btn, Empty, Field, Icon, Loading, Menu, MoneyInput, books, exportSections, inputClass, money, pdfDoc, printDoc, useAsk, useBook, useNotify, useSection } from "./kit";
import { Chip, Detail, ErrorBox, Files, InstallmentDialog, Load, PartyInput, PayDialog, Search, Segment, Stat, cx, shortDate, usePartyNames } from "./parts";
import { addDays, amountText, lower, methodLabel, readAmount, today } from "./booksUtils";
import { computeInvoice } from "./invoiceMath";
import { docTitle, invoiceHtml, receiptHtml, trDate } from "./docs";
import SettingsDialog from "./SettingsDialog";

const STATE_LABEL = {
  sale: { draft: "Taslak", sent: "Bekliyor", partial: "Kısmi ödendi", paid: "Tahsil edildi", overdue: "Gecikti", cancelled: "İptal" },
  purchase: { draft: "Taslak", sent: "Ödenecek", partial: "Kısmi ödendi", paid: "Ödendi", overdue: "Gecikti", cancelled: "İptal" },
  quote: { draft: "Taslak", sent: "Yanıt bekliyor", accepted: "Kabul edildi", rejected: "Reddedildi", expired: "Süresi doldu" },
};
const NEW_LABEL = { sale: "Yeni fatura", purchase: "Alış faturası", quote: "Yeni teklif" };
const VAT = [0, 1, 10, 20];
const WITHHOLDING = [2, 3, 4, 5, 7, 9, 10];
const blankLine = () => ({ description: "", qty: "1", unit: "adet", unit_price: "", discount_rate: "", vat_rate: 20 });
const num = (v) => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : 0; };

const toForm = (inv, kind, settings, party) => {
  const days = settings?.invoice?.due_days ?? 14;
  if (!inv) return { kind, party: party || "", number: "", issue_date: today(), due_date: addDays(today(), days), lines: [blankLine()], prices_include_vat: false, discount_type: "rate", discount_value: "", withholding_tenths: 0, stopaj_rate: "", category: "", note: "", project_id: "" };
  return { ...inv, due_date: inv.due_date || "", category: inv.category || "", note: inv.note || "", project_id: inv.project_id || "", discount_value: inv.discount_value ? amountText(inv.discount_value) : "", stopaj_rate: inv.stopaj_rate ? amountText(inv.stopaj_rate) : "", lines: inv.lines.map((l) => ({ ...l, qty: amountText(l.qty), unit_price: amountText(l.unit_price), discount_rate: l.discount_rate ? amountText(l.discount_rate) : "" })) };
};
const toBody = (f) => ({
  kind: f.kind, party: f.party, number: f.number || undefined, issue_date: f.issue_date, due_date: f.due_date || null, prices_include_vat: f.prices_include_vat, discount_type: f.discount_type,
  discount_value: f.discount_type === "amount" ? readAmount(f.discount_value) || 0 : num(f.discount_value), withholding_tenths: Number(f.withholding_tenths) || 0, stopaj_rate: num(f.stopaj_rate), category: f.category || null, note: f.note || null, project_id: f.project_id ? Number(f.project_id) : null,
  lines: f.lines.filter((l) => l.description.trim() || l.unit_price !== "").map((l) => ({ description: l.description, qty: num(l.qty), unit: l.unit, unit_price: readAmount(l.unit_price) || 0, discount_rate: num(l.discount_rate), vat_rate: Number(l.vat_rate) })),
});

const Totals = ({ t, form }) => (
  <dl className="ac-totals">
    <div><dt>{form.prices_include_vat ? "Ara toplam (KDV dahil)" : "Ara toplam"}</dt><dd>{money(t.subtotal)}</dd></div>
    {t.discount_total > 0 && <div><dt>İskonto</dt><dd>−{money(t.discount_total)}</dd></div>}
    {(t.discount_total > 0 || form.prices_include_vat) && <div><dt>KDV matrahı</dt><dd>{money(t.net_total)}</dd></div>}
    {t.vat_groups.filter((g) => g.vat).map((g) => <div key={g.rate}><dt>KDV %{g.rate}</dt><dd>{money(g.vat)}</dd></div>)}
    {t.withholding_total > 0 && <div><dt>KDV tevkifatı ({form.withholding_tenths}/10)</dt><dd>−{money(t.withholding_total)}</dd></div>}
    {t.stopaj_total > 0 && <div><dt>Stopaj</dt><dd>−{money(t.stopaj_total)}</dd></div>}
    <div className="is-total"><dt>{form.kind === "quote" ? "Toplam" : form.kind === "sale" ? "Tahsil edilecek" : "Ödenecek"}</dt><dd>{money(t.total)}</dd></div>
  </dl>
);

const Editor = ({ invoice, kind, party, settings, onBack, onSaved }) => {
  const [form, setForm] = useState(() => toForm(invoice, kind, settings, party));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [more, setMore] = useState(Boolean(invoice && (invoice.discount_value || invoice.withholding_tenths || invoice.stopaj_rate || invoice.prices_include_vat || invoice.project_id)));
  const parties = usePartyNames();
  const projects = useBook(more ? "/projects" : "");
  const ask = useAsk();
  const first = useRef(JSON.stringify(form)).current;
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }));
  const line = (i, k) => (e) => setForm((f) => ({ ...f, lines: f.lines.map((l, n) => (n === i ? { ...l, [k]: e.target.value } : l)) }));
  const body = toBody(form);
  const totals = computeInvoice(body);
  const badPrice = form.lines.some((l) => Number.isNaN(readAmount(l.unit_price)));
  const ready = form.party.trim() && body.lines.length && body.lines.every((l) => l.description.trim() && l.qty > 0) && !badPrice && (form.kind !== "purchase" || form.number.trim());
  const sent = invoice?.status === "sent";
  const save = async (status) => {
    if (!ready || busy) return;
    setBusy(true);
    const r = invoice?.id ? await books.patch(`/invoices/${invoice.id}`, body) : await books.post("/invoices", { ...body, status });
    let res = r;
    if (r.ok && invoice?.id && status === "sent" && !sent) res = await books.post(`/invoices/${invoice.id}/status`, { status });
    setBusy(false);
    if (res.ok) onSaved(res.data.item, sent ? "Belge güncellendi." : status === "sent" ? (form.kind === "quote" ? "Teklif hazır." : "Fatura kaydedildi.") : "Taslak kaydedildi.");
    else setError(res.error);
  };
  const back = async () => { if (JSON.stringify(form) === first || await ask({ title: "Değişiklikler kaydedilmedi", message: "Çıkarsanız yazdıklarınız kaybolur.", confirm: "Kaydetmeden çık", danger: true })) onBack(); };
  const quote = form.kind === "quote";

  return (
    <Detail title={invoice?.id ? `${docTitle(form)} ${invoice.number}` : NEW_LABEL[form.kind]} onBack={back} actions={<>
      {!sent && <Btn disabled={busy || !ready} onClick={() => save("draft")}>Taslak kaydet</Btn>}
      <Btn kind="primary" icon="check" disabled={busy || !ready} onClick={() => save("sent")}>{busy ? "Kaydediliyor…" : sent ? "Kaydet" : quote ? "Teklifi hazırla" : form.kind === "sale" ? "Faturayı kes" : "Faturayı kaydet"}</Btn>
    </>}>
      <ErrorBox error={error} />
      <div className="ac-card">
        <div className="ac-form ac-form--4">
          <PartyInput label={form.kind === "purchase" ? "Tedarikçi" : "Müşteri"} value={form.party} onChange={set("party")} parties={parties} wide autoFocus={!form.party} />
          <Field label={form.kind === "purchase" ? "Fatura no" : "Numara"}><input className={inputClass} value={form.number} onChange={set("number")} maxLength={40} placeholder={form.kind === "purchase" ? "Tedarikçinin numarası" : "Otomatik"} /></Field>
          <Field label="Tarih"><input type="date" className={inputClass} value={form.issue_date} onChange={set("issue_date")} /></Field>
          <Field label={quote ? "Geçerlilik" : "Vade"}><input type="date" className={inputClass} value={form.due_date} onChange={set("due_date")} /></Field>
          <Field label="Kategori"><input className={inputClass} value={form.category} onChange={set("category")} maxLength={60} placeholder="Ör. Sponsorluk" /></Field>
        </div>
      </div>
      <div className="ac-card">
        <div className="ac-lines" role="table" aria-label="Satırlar">
          <div className="ac-lines__head" role="row"><span>Açıklama</span><span>Miktar</span><span>Birim</span><span>Birim fiyat</span>{more && <span>İsk. %</span>}<span>KDV</span><span className="n">Tutar</span><span /></div>
          {form.lines.map((l, i) => (
            <div key={i} className={cx("ac-lines__row", more && "has-discount")} role="row">
              <input className={cx(inputClass, "is-desc")} aria-label={`${i + 1}. satır açıklaması`} value={l.description} onChange={line(i, "description")} placeholder="Ürün ya da hizmet" maxLength={300} />
              <input className={inputClass} aria-label="Miktar" inputMode="decimal" value={l.qty} onChange={line(i, "qty")} />
              <input className={inputClass} aria-label="Birim" value={l.unit} onChange={line(i, "unit")} maxLength={20} />
              <MoneyInput aria-label="Birim fiyat" value={l.unit_price} onChange={line(i, "unit_price")} onKeyDown={(e) => { if (e.key === "Enter" && i === form.lines.length - 1) { e.preventDefault(); setForm((f) => ({ ...f, lines: [...f.lines, { ...blankLine(), vat_rate: l.vat_rate, unit: l.unit }] })); } }} />
              {more && <input className={inputClass} aria-label="Satır iskontosu (yüzde)" inputMode="decimal" value={l.discount_rate} onChange={line(i, "discount_rate")} placeholder="0" />}
              <select className={inputClass} aria-label="KDV oranı" value={l.vat_rate} onChange={line(i, "vat_rate")}>{[...new Set([...VAT, Number(l.vat_rate)])].map((r) => <option key={r} value={r}>%{r}</option>)}</select>
              <b className="n">{money(computeInvoice({ lines: [toBody({ ...form, lines: [{ ...l, description: l.description || "-" }] }).lines[0]], prices_include_vat: form.prices_include_vat }).lines[0].amount)}</b>
              <button type="button" className="ac-x" aria-label={`${i + 1}. satırı sil`} disabled={form.lines.length === 1} onClick={() => setForm((f) => ({ ...f, lines: f.lines.filter((_, n) => n !== i) }))}><Icon name="x" /></button>
            </div>
          ))}
        </div>
        <div className="ac-row ac-row--between ac-row--top">
          <div className="ac-row"><Btn small icon="plus" onClick={() => setForm((f) => ({ ...f, lines: [...f.lines, { ...blankLine(), vat_rate: f.lines[f.lines.length - 1]?.vat_rate ?? 20 }] }))}>Satır ekle</Btn>{!more && <Btn small icon="settings" onClick={() => setMore(true)}>İskonto, tevkifat, stopaj</Btn>}</div>
          <Totals t={totals} form={form} />
        </div>
        {more && (
          <div className="ac-form ac-form--4 ac-sep">
            <Field label="Genel iskonto"><span className="ac-join">{form.discount_type === "amount" ? <MoneyInput value={form.discount_value} onChange={set("discount_value")} /> : <input className={inputClass} inputMode="decimal" value={form.discount_value} onChange={set("discount_value")} placeholder="0" />}<select className={inputClass} aria-label="İskonto türü" value={form.discount_type} onChange={set("discount_type")}><option value="rate">%</option><option value="amount">₺</option></select></span></Field>
            {!quote && <Field label="KDV tevkifatı"><select className={inputClass} value={form.withholding_tenths} onChange={set("withholding_tenths")}><option value={0}>Yok</option>{WITHHOLDING.map((w) => <option key={w} value={w}>{w}/10</option>)}</select></Field>}
            {!quote && <Field label="Stopaj (%)"><input className={inputClass} inputMode="decimal" value={form.stopaj_rate} onChange={set("stopaj_rate")} placeholder="0" /></Field>}
            <Field label="Birim fiyatlar"><select className={inputClass} value={form.prices_include_vat ? "1" : "0"} onChange={(e) => set("prices_include_vat")(e.target.value === "1")}><option value="0">KDV hariç</option><option value="1">KDV dahil</option></select></Field>
            <Field label="Proje"><select className={inputClass} value={form.project_id} onChange={set("project_id")}><option value="">Yok</option>{(projects.data?.items || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          </div>
        )}
      </div>
      <div className="ac-card"><Field label="Belgede görünecek not"><textarea className={inputClass} rows={2} value={form.note} onChange={set("note")} placeholder="İsteğe bağlı" /></Field></div>
    </Detail>
  );
};

const View = ({ id, accounts, onBack, onEdit, onOpen, onChanged, go }) => {
  const res = useBook(`/invoices/${id}`);
  const settings = useBook("/settings");
  const parties = useBook("/parties");
  const notify = useNotify();
  const ask = useAsk();
  const [dialog, setDialog] = useState(null);
  const inv = res.data?.item;
  const quote = inv?.kind === "quote";
  const party = (parties.data?.items || []).find((p) => lower(p.name) === lower(inv?.party)) || {};
  const html = () => invoiceHtml(inv, { company: inv.kind === "purchase" ? {} : settings.data?.company, party, footer: settings.data?.invoice?.footer });
  const done = (message) => { setDialog(null); if (message) notify(message); res.reload(); onChanged(); };
  const act = async (promise, message) => { const r = await promise; if (r.ok) done(message); else notify(r.error?.message, "error"); return r; };
  const status = (next, message) => act(books.post(`/invoices/${id}/status`, { status: next }), message);
  const cancel = async () => { if (await ask({ title: "Fatura iptal edilsin mi?", message: `${inv.number} iptal edilir, bekleyen ${inv.kind === "sale" ? "alacak" : "borç"} silinir.`, confirm: "İptal et", danger: true })) status("cancelled", "Fatura iptal edildi."); };
  const remove = async () => { if (!(await ask({ title: "Belge silinsin mi?", message: `${inv.number} kalıcı olarak silinir.`, confirm: "Sil", danger: true }))) return; const r = await books.del(`/invoices/${id}`); if (r.ok) { notify("Belge silindi."); onChanged(); onBack(); } else notify(r.error?.message, "error"); };
  const convert = async () => { const r = await books.post(`/invoices/${id}/convert`, { due_days: settings.data?.invoice?.due_days ?? 14 }); if (r.ok) { notify(`${r.data.item.number} taslağı hazır.`); onChanged(); onOpen(r.data.item.id); } else notify(r.error?.message, "error"); };
  const pending = inv?.entries.filter((e) => e.status !== "paid") || [];
  const paid = inv?.entries.filter((e) => e.status === "paid") || [];
  const active = inv?.status === "sent" && !quote;
  const primary = !inv ? null
    : inv.status === "draft" ? <Btn kind="primary" icon="check" onClick={() => status("sent", quote ? "Teklif hazır." : "Fatura kesildi.")}>{quote ? "Teklifi hazırla" : inv.kind === "sale" ? "Faturayı kes" : "Onayla"}</Btn>
      : quote ? (inv.converted_id ? <Btn icon="invoice" onClick={() => onOpen(inv.converted_id)}>Faturayı aç</Btn> : inv.status !== "rejected" && <Btn kind="primary" icon="invoice" onClick={convert}>Faturaya çevir</Btn>)
        : inv.remaining > 0 && active ? <Btn kind="primary" icon={inv.kind === "sale" ? "in" : "out"} onClick={() => setDialog({ pay: { kind: "invoice", id: inv.id, type: inv.kind === "sale" ? "income" : "expense", amount: inv.remaining, title: `${inv.number} · ${inv.party}` } })}>{inv.kind === "sale" ? "Tahsilat gir" : "Ödeme gir"}</Btn> : null;

  return (
    <Detail title={inv ? `${docTitle(inv)} ${inv.number}` : "Belge"} subtitle={inv?.party} onBack={onBack} actions={inv && <>
      {primary}
      <Menu items={[
        inv.status !== "cancelled" && { label: "Düzenle", icon: "edit", onSelect: () => onEdit(inv) },
        pdfDoc && { label: "PDF kaydet", icon: "quote", onSelect: () => pdfDoc(html(), `${docTitle(inv)} ${inv.number}`) },
        { label: pdfDoc ? "Yazdır" : "Yazdır / PDF", icon: "print", onSelect: () => printDoc(html(), inv.number) },
        { label: "Kopyasını oluştur", icon: "copy", onSelect: () => onEdit({ ...inv, id: undefined, number: "", status: "draft", issue_date: today(), due_date: addDays(today(), settings.data?.invoice?.due_days ?? 14) }) },
        active && pending.length === 1 && !pending[0].installment_group && { label: "Taksitlere böl", icon: "split", onSelect: () => setDialog({ split: { ...pending[0], description: `${inv.number} · ${inv.party}` } }) },
        quote && inv.status === "sent" && { label: "Kabul edildi", icon: "check", onSelect: () => status("accepted", "Teklif kabul edildi.") },
        quote && inv.status === "sent" && { label: "Reddedildi", icon: "x", onSelect: () => status("rejected", "Teklif reddedildi.") },
        { label: "Cariyi aç", icon: "party", onSelect: () => go("cariler", { party: inv.party }) },
        active && !paid.length && { label: "Taslağa geri al", icon: "undo", onSelect: () => status("draft", "Belge taslağa alındı.") },
        active && !paid.length && { label: "İptal et", icon: "x", danger: true, onSelect: cancel },
        (quote || !active) && { label: "Sil", icon: "trash", danger: true, onSelect: remove },
      ]} />
    </>}>
      <Load res={res}>{({ item }) => (
        <>
          <div className="ac-card ac-doc">
            <div className="ac-doc__meta">
              <Chip state={item.state}>{STATE_LABEL[item.kind][item.state]}</Chip>
              <span><small>Tarih</small>{shortDate(item.issue_date)}</span>
              {item.due_date && <span><small>{quote ? "Geçerlilik" : "Vade"}</small><span className={item.overdue ? "is-bad" : ""}>{shortDate(item.due_date)}{item.overdue && ` · ${item.overdue_days} gün geçti`}</span></span>}
              {item.category && <span><small>Kategori</small>{item.category}</span>}
            </div>
            {active && <div className="ac-progress" role="img" aria-label={`${money(item.paid)} ödendi, ${money(item.remaining)} kaldı`}><span style={{ width: `${Math.min(100, (item.paid / item.total) * 100)}%` }} /></div>}
            {active && <div className="ac-row ac-row--between"><span className="ac-hint">{item.kind === "sale" ? "Tahsil edilen" : "Ödenen"} <b>{money(item.paid)}</b></span><span className="ac-hint">Kalan <b>{money(item.remaining)}</b></span></div>}
            <div className="ac-table"><table>
              <thead><tr><th>Açıklama</th><th className="n">Miktar</th><th className="n">Birim fiyat</th><th className="n">KDV</th><th className="n">Tutar</th></tr></thead>
              <tbody>{item.lines.map((l, i) => <tr key={i}><td>{l.description}{l.discount_rate ? <small>%{l.discount_rate} iskonto</small> : null}</td><td className="n">{amountText(l.qty)} {l.unit}</td><td className="n">{money(l.unit_price)}</td><td className="n">%{l.vat_rate}</td><td className="n">{money(l.amount)}</td></tr>)}</tbody>
            </table></div>
            <Totals t={item} form={item} />
            {item.note && <p className="ac-note">{item.note}</p>}
          </div>
          {item.entries.length > 0 && (
            <section className="ac-card"><header className="ac-card__head"><h3>Ödemeler</h3></header>
              <ul className="ac-list">{[...paid, ...pending].map((e) => (
                <li key={e.id} className="ac-item">
                  <span className={cx("ac-dir", e.status === "paid" && "is-in")}><Icon name={e.status === "paid" ? "check" : "clock"} /></span>
                  <span className="ac-item__main"><strong>{e.status === "paid" ? shortDate(e.entry_date) : `Vade ${shortDate(e.due_date)}`}{e.installment_count ? ` · ${e.installment_no}. taksit` : ""}</strong><small>{e.status === "paid" ? [methodLabel(e.method), accounts.find((a) => a.id === e.account_id)?.name].filter(Boolean).join(" · ") : "Bekliyor"}</small></span>
                  <b>{money(e.amount)}</b>
                  {e.status === "paid"
                    ? <Menu items={[{ label: "Makbuz yazdır", icon: "print", onSelect: () => printDoc(receiptHtml({ ...e, party: item.party, description: `${item.number} no'lu fatura` }, { company: settings.data?.company }), "Makbuz") }, { label: "Ödemeyi geri al", icon: "undo", danger: true, onSelect: () => act(books.post(`/entries/${e.id}/undo`), "Ödeme geri alındı.") }]} />
                    : <Btn small onClick={() => setDialog({ pay: { ...e, kind: "entry", title: item.number, party: item.party } })}>{item.kind === "sale" ? "Tahsil et" : "Öde"}</Btn>}
                </li>
              ))}</ul>
            </section>
          )}
          <section className="ac-card"><header className="ac-card__head"><h3>Belgeler</h3></header><Files target={{ invoice_id: item.id }} /></section>
          {!quote && <p className="ac-hint ac-center">Bu kayıt resmî e-Fatura / e-Arşiv yerine geçmez.</p>}
        </>
      )}</Load>
      {dialog?.pay && <PayDialog target={dialog.pay} accounts={accounts} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.split && <InstallmentDialog entry={dialog.split} onClose={() => setDialog(null)} onDone={done} />}
    </Detail>
  );
};

const FILTERS = { sale: [["all", "Tümü"], ["open", "Açık"], ["overdue", "Geciken"], ["paid", "Tahsil edilen"], ["draft", "Taslak"]], purchase: [["all", "Tümü"], ["open", "Açık"], ["overdue", "Geciken"], ["paid", "Ödenen"], ["draft", "Taslak"]], quote: [["all", "Tümü"], ["sent", "Bekleyen"], ["accepted", "Kabul edilen"], ["draft", "Taslak"]] };
const passes = (x, f) => f === "all" || x.state === f || (f === "open" && ["sent", "partial", "overdue"].includes(x.state));

export default function Invoices({ accounts = [], arg, argSeq, go, onChanged }) {
  const res = useBook("/invoices");
  const settings = useBook("/settings");
  const notify = useNotify();
  const [kind, setKind] = useState("sale");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(null);
  const [edit, setEdit] = useState(null);
  const [setup, setSetup] = useState(false);
  useEffect(() => {
    if (arg === "new") setEdit({ kind: "sale" });
    else if (arg?.new) setEdit({ kind: arg.new, party: arg.party });
    else if (arg) { setEdit(null); setOpen(Number(arg)); }
  }, [arg, argSeq]);
  const all = useMemo(() => res.data?.items || [], [res.data]);
  const mine = all.filter((x) => x.kind === kind);
  const shown = mine.filter((x) => passes(x, filter) && (!query || lower(`${x.number} ${x.party} ${x.category || ""}`).includes(lower(query.trim()))));
  const changed = () => { res.reload(); onChanged?.(); };
  const rows = () => [{ title: "Belgeler", columns: [{ label: "No" }, { label: "Tarih" }, { label: "Cari", width: 220 }, { label: "Vade" }, { label: "Durum" }, { label: "Matrah", money: true }, { label: "KDV", money: true }, { label: "Tevkifat", money: true }, { label: "Toplam", money: true }, { label: "Kalan", money: true }], rows: shown.map((x) => [x.number, trDate(x.issue_date), x.party, trDate(x.due_date), STATE_LABEL[x.kind][x.state], x.net_total, x.vat_total, x.withholding_total, x.total, x.remaining]) }];
  useSection({ primary: edit || open ? null : { label: NEW_LABEL[kind], onClick: () => setEdit({ kind }) }, menu: [
    ...(edit || open ? [] : ["sale", "purchase", "quote"].filter((k) => k !== kind).map((k) => ({ label: NEW_LABEL[k], icon: k === "quote" ? "quote" : "invoice", onSelect: () => { setKind(k); setEdit({ kind: k }); } }))),
    { label: "Belge ayarları", icon: "settings", onSelect: () => setSetup(true) },
    { label: "Listeyi Excel'e aktar", icon: "excel", disabled: !shown.length, onSelect: () => exportSections("xlsx", "Belgeler", rows()) },
  ] });
  const totals = res.data?.totals;

  let body;
  if (edit) {
    body = settings.data || settings.error
      ? <Editor key={edit.id || "new"} invoice={edit.lines ? edit : null} kind={edit.kind} party={edit.party} settings={settings.data} onBack={() => setEdit(null)} onSaved={(item, message) => { setEdit(null); setKind(item.kind); setOpen(item.id); notify(message); changed(); }} />
      : <Loading />;
  } else if (open) body = <View key={open} id={open} accounts={accounts} go={go} onBack={() => setOpen(null)} onEdit={setEdit} onOpen={setOpen} onChanged={changed} />;
  else {
    body = (
      <Load res={res}>{() => (
        <>
          <div className="ac-stats ac-stats--3">
            <Stat icon="in" label="Tahsil edilecek" value={totals.receivable} hint={totals.overdue ? <span className="is-bad">{money(totals.overdue)} gecikti</span> : ""} onClick={() => { setKind("sale"); setFilter("open"); }} />
            <Stat icon="out" label="Ödenecek" value={totals.payable} onClick={() => { setKind("purchase"); setFilter("open"); }} />
            <Stat icon="quote" label="Yanıt bekleyen teklif" value={totals.open_quotes} onClick={() => { setKind("quote"); setFilter("sent"); }} />
          </div>
          <div className="ac-bar"><Segment label="Belge türü" value={kind} onChange={(k) => { setKind(k); setFilter("all"); }} options={[["sale", "Satış"], ["purchase", "Alış"], ["quote", "Teklif"]]} />
            <select className={cx(inputClass, "ac-auto")} aria-label="Durum" value={filter} onChange={(e) => setFilter(e.target.value)}>{FILTERS[kind].map(([k, l]) => <option key={k} value={k}>{l} ({mine.filter((x) => passes(x, k)).length})</option>)}</select>
            <Search value={query} onChange={setQuery} placeholder="Numara, cari" /></div>
          {shown.length ? (
            <ul className="ac-list ac-card ac-card--flush">{shown.map((x) => (
              <li key={x.id}><button type="button" className="ac-item ac-item--link" onClick={() => setOpen(x.id)}>
                <span className="ac-item__main"><strong>{x.party}</strong><small>{x.number} · {shortDate(x.issue_date)}{x.next_due ? ` · vade ${shortDate(x.next_due)}` : ""}</small></span>
                <Chip state={x.state}>{STATE_LABEL[x.kind][x.state]}</Chip>
                <span className="ac-item__amount"><b>{money(x.total)}</b>{x.paid > 0 && x.remaining > 0 && <small>kalan {money(x.remaining)}</small>}</span>
                <Icon name="next" />
              </button></li>
            ))}</ul>
          ) : <div className="ac-card"><Empty icon={kind === "quote" ? "quote" : "invoice"} title={mine.length ? "Uyan belge yok" : kind === "quote" ? "Henüz teklif yok" : "Henüz fatura yok"} text={mine.length ? "Aramayı ya da durumu değiştirin." : kind === "sale" ? "Kestiğiniz faturanın tahsilatını buradan izlersiniz." : kind === "purchase" ? "Gelen faturaları girin; vadesi Özet'te görünür." : "Kabul edilen teklif tek dokunuşla faturaya çevrilir."} action={!mine.length && <Btn kind="primary" icon="plus" onClick={() => setEdit({ kind })}>{NEW_LABEL[kind]}</Btn>} /></div>}
        </>
      )}</Load>
    );
  }
  return <div className="ac">{body}{setup && <SettingsDialog onClose={() => setSetup(false)} onSaved={settings.reload} />}</div>;
}
