// Muhasebe defterlerinin ortak parçaları: özet kutusu, sekme, çubuk listesi,
// hesap / cari seçimi, ödeme ve taksit pencereleri, belge ekleri.
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Btn, Field, Icon, Loading, Menu, Modal, MoneyInput, books, inputClass, money, saveBytes, send, useAsk, useBook, useNotify } from "./kit";
import { METHODS, addDays, addMonths, amountText, dueLabel, newKey, readAmount, today } from "./booksUtils";
import { trDate } from "./docs";
import { allocate, kurus } from "./invoiceMath";

export const cx = (...parts) => parts.filter(Boolean).join(" ");
export const shortDate = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short", ...(d.slice(0, 4) === today().slice(0, 4) ? {} : { year: "numeric" }) }) : "—");
export const monthName = (m, long = false) => new Date(`${m}-15T12:00:00`).toLocaleDateString("tr-TR", { month: long ? "long" : "short", ...(long ? { year: "numeric" } : {}) });

export const Stat = ({ label, value, hint, tone = "", icon, onClick }) => {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag type={onClick ? "button" : undefined} className={cx("ac-stat", tone && `ac-stat--${tone}`)} onClick={onClick}>
      <span className="ac-stat__label">{icon && <Icon name={icon} />}{label}</span>
      <strong>{typeof value === "number" ? money(value) : value}</strong>
      {hint && <small>{hint}</small>}
    </Tag>
  );
};

/** options: [[değer, ad, sayı?]] */
export const Segment = ({ value, onChange, options, label }) => (
  <div className="ac-seg" role="tablist" aria-label={label}>
    {options.map(([key, text, count]) => (
      <button key={key} type="button" role="tab" aria-selected={value === key} className={value === key ? "is-active" : ""} onClick={() => onChange(key)}>{text}{count ? <em>{count}</em> : null}</button>
    ))}
  </div>
);

export const Search = ({ value, onChange, placeholder = "Ara" }) => (
  <label className="ac-search"><Icon name="search" /><input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} /></label>
);

export const ErrorBox = ({ error, onRetry }) => (error ? (
  <div className="ac-error" role="alert"><Icon name="alert" /><span>{typeof error === "string" ? error : error.message || "Veri alınamadı."}</span>{onRetry && <Btn small onClick={() => onRetry()}>Yeniden dene</Btn>}</div>
) : null);

/** Veri kutusu: yükleniyor / hata / içerik. */
export const Load = ({ res, children }) => (res.data ? children(res.data) : res.error ? <ErrorBox error={res.error} onRetry={res.reload} /> : <Loading />);

export const Bars = ({ rows, tone = "" }) => {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="ac-bars">
      {rows.map((r) => (
        <li key={r.label}>
          <span className="ac-bars__label">{r.label}</span><b>{money(r.value)}</b>
          <span className="ac-bars__track"><span className={tone && `is-${tone}`} style={{ width: `${Math.max(1.5, (r.value / max) * 100)}%` }} /></span>
          {r.hint && <small>{r.hint}</small>}
        </li>
      ))}
    </ul>
  );
};

const STATE = { paid: "ok", accepted: "ok", settled: "ok", partial: "warn", pending: "warn", sent: "info", deposited: "info", portfolio: "info", endorsed: "ok", overdue: "bad", bounced: "bad", rejected: "bad", expired: "muted", draft: "muted", cancelled: "muted", returned: "muted" };
export const Chip = ({ state, children }) => <span className={`ac-chip ac-chip--${STATE[state] || "muted"}`}>{children}</span>;

const SCOPES = { personal: "Kişisel", city: "İl", national: "Türkiye geneli", shared: "Ortak / proje" };
export const AccountSelect = ({ accounts = [], value, onChange, empty = "Hesap seçme", label = "Hesap", hint, wide }) => {
  const list = accounts.filter((a) => a.can_post && !a.archived);
  return (
    <Field label={label} hint={hint} wide={wide}>
      <select className={inputClass} value={value || ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">{empty}</option>
        {Object.keys(SCOPES).map((scope) => {
          const items = list.filter((a) => a.scope === scope);
          return items.length ? <optgroup key={scope} label={SCOPES[scope]}>{items.map((a) => <option key={a.id} value={a.id}>{a.name}{a.city_name ? ` · ${a.city_name}` : ""}</option>)}</optgroup> : null;
        })}
        {value && !list.some((a) => String(a.id) === String(value)) && <option value={value}>Hesap #{value}</option>}
      </select>
    </Field>
  );
};

/** Yazarken kayıtlı carileri öneren kutu. */
export const PartyInput = ({ value, onChange, parties = [], label = "Cari", placeholder = "Kişi ya da firma", wide, autoFocus }) => {
  const id = useId();
  return (
    <Field label={label} wide={wide}>
      <input className={inputClass} list={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={120} autoFocus={autoFocus} />
      <datalist id={id}>{parties.map((p) => <option key={p} value={p} />)}</datalist>
    </Field>
  );
};
export const usePartyNames = () => { const res = useBook("/parties"); return useMemo(() => (res.data?.items || []).filter((p) => !p.archived).map((p) => p.name), [res.data]); };

/* ---------------------------------- ödeme ---------------------------------- */

const REMEMBER = "tools:accounting:pay";
const remembered = () => { try { return JSON.parse(localStorage.getItem(REMEMBER)) || {}; } catch { return {}; } };

/**
 * Tahsilat / ödeme penceresi. target:
 *   { kind: "entry", id } · { kind: "invoice", id } · { kind: "party", name } · { kind: "recurring", id, period } · { kind: "finance", id }
 *   ve { type, amount (kalan), title, party, account_id }
 */
export const PayDialog = ({ target, accounts, onClose, onDone }) => {
  const income = target.type === "income";
  const partial = ["entry", "invoice", "party"].includes(target.kind);
  const saved = useRef(remembered()).current;
  const [form, setForm] = useState({
    amount: amountText(target.amount), date: today(), method: target.method && target.method !== "cash" ? target.method : saved.method || target.method || "bank",
    account_id: String(target.account_id || (accounts.some((a) => String(a.id) === String(saved.account_id) && a.can_post) ? saved.account_id : "") || ""), note: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef(newKey()).current;
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }));
  const amount = readAmount(form.amount);
  const left = partial && amount > 0 ? (kurus(target.amount) - kurus(amount)) / 100 : 0;
  const invalid = !(amount > 0) || (partial && left < 0);

  const save = async () => {
    if (invalid || busy) return;
    setBusy(true);
    setError("");
    const account_id = form.account_id ? Number(form.account_id) : null;
    const body = { amount, date: form.date, account_id, method: form.method, note: form.note || undefined, client_key: key };
    let res;
    if (target.kind === "recurring") res = await send("post", `/api/tools/recurring/${target.id}/post`, { period: target.period, amount, status: "paid", entry_date: form.date, method: form.method, account_id, note: form.note || undefined });
    else if (target.kind === "finance") res = await send("patch", `/api/finance/entries/${target.id}`, { status: "paid", paid_date: form.date });
    else if (target.kind === "party") res = await books.post("/parties/pay", { ...body, name: target.name, type: target.type });
    else res = await books.post(target.kind === "invoice" ? `/invoices/${target.id}/pay` : `/entries/${target.id}/pay`, body);
    setBusy(false);
    if (!res.ok) { setError(res.error?.message || "Kaydedilemedi."); return; }
    try { localStorage.setItem(REMEMBER, JSON.stringify({ account_id: form.account_id, method: form.method })); } catch { /* yoksay */ }
    onDone(left > 0 ? `${money(amount)} ${income ? "tahsil edildi" : "ödendi"}. Kalan ${money(left)}.` : income ? "Tahsil edildi." : "Ödendi.");
  };

  return (
    <Modal title={income ? "Tahsilat" : "Ödeme"} size="sm" onClose={onClose} footer={<><span className="ac-grow" /><Btn onClick={onClose}>Vazgeç</Btn><Btn kind="primary" icon="check" disabled={busy || invalid} onClick={save}>{busy ? "Kaydediliyor…" : income ? "Tahsil et" : "Öde"}</Btn></>}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <p className="ac-lead"><strong>{target.title}</strong>{target.party && target.party !== target.title ? <span>{target.party}</span> : null}</p>
        <ErrorBox error={error} />
        <div className="ac-form">
          {target.kind !== "finance" && <Field label="Tutar" wide><MoneyInput value={form.amount} onChange={set("amount")} autoFocus /></Field>}
          {partial && (left > 0 || left < 0) && <p className={cx("ac-hint ac-wide", left < 0 && "is-bad")}>{left < 0 ? `En fazla ${money(target.amount)} girilebilir.` : `${money(left)} ${income ? "tahsil edilmek" : "ödenmek"} üzere bekleyecek.`}</p>}
          <Field label={income ? "Tahsil tarihi" : "Ödeme tarihi"}><input type="date" className={inputClass} value={form.date} onChange={set("date")} /></Field>
          {target.kind !== "finance" && <Field label="Yöntem"><select className={inputClass} value={form.method} onChange={set("method")}>{METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>}
          {target.kind !== "finance" && <AccountSelect accounts={accounts} value={form.account_id} onChange={set("account_id")} label={income ? "Paranın girdiği hesap" : "Paranın çıktığı hesap"} wide />}
          {partial && <Field label="Not" wide><input className={inputClass} value={form.note} onChange={set("note")} maxLength={300} placeholder="İsteğe bağlı" /></Field>}
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
};

/** Bekleyen kaydı (ya da yeni bir tutarı) taksitlere böler. */
export const InstallmentDialog = ({ entry, onClose, onDone }) => {
  const [count, setCount] = useState("3");
  const [first, setFirst] = useState(entry.due_date && entry.due_date > today() ? entry.due_date : addMonths(today(), 1));
  const [step, setStep] = useState("monthly");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef(newKey()).current;
  const n = Math.min(60, Math.max(0, Math.floor(Number(count)) || 0));
  const plan = n >= 2 && first ? allocate(kurus(entry.amount), Array(n).fill(1)).map((k, i) => [step === "monthly" ? addMonths(first, i) : addDays(first, i * (step === "weekly" ? 7 : 14)), k / 100]) : [];
  const save = async () => {
    setBusy(true);
    const res = await books.post("/installments", { entry_id: entry.id, count: n, first_due: first, step, client_key: key });
    setBusy(false);
    if (!res.ok) setError(res.error?.message); else onDone(`${n} taksite bölündü.`);
  };
  return (
    <Modal title="Taksitlere böl" size="sm" onClose={onClose} footer={<><span className="ac-grow" /><Btn onClick={onClose}>Vazgeç</Btn><Btn kind="primary" disabled={busy || plan.length < 2} onClick={save}>{busy ? "Bölünüyor…" : "Taksitlere böl"}</Btn></>}>
      <p className="ac-lead"><strong>{entry.description || entry.party || entry.category || "Kayıt"}</strong><span>{money(entry.amount)}</span></p>
      <ErrorBox error={error} />
      <div className="ac-form">
        <Field label="Taksit sayısı"><input className={inputClass} type="number" min="2" max="60" value={count} onChange={(e) => setCount(e.target.value)} autoFocus /></Field>
        <Field label="Aralık"><select className={inputClass} value={step} onChange={(e) => setStep(e.target.value)}><option value="monthly">Her ay</option><option value="biweekly">İki haftada bir</option><option value="weekly">Her hafta</option></select></Field>
        <Field label="İlk taksit" wide><input type="date" className={inputClass} value={first} onChange={(e) => setFirst(e.target.value)} /></Field>
      </div>
      <ol className="ac-plan">{plan.slice(0, 12).map(([d, v], i) => <li key={d + i}><span>{i + 1}. taksit</span><span>{trDate(d)}</span><b>{money(v)}</b></li>)}{plan.length > 12 && <li><span>… ve {plan.length - 12} taksit daha</span></li>}</ol>
    </Modal>
  );
};

/* ---------------------------------- belgeler ---------------------------------- */

/** Fotoğrafı en çok 1800 piksele ve 1,4 MB altına küçültür; PDF olduğu gibi kalır. */
async function prepareFile(file) {
  const asData = (blob) => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(",")[1]); r.onerror = reject; r.readAsDataURL(blob); });
  if (!file.type.startsWith("image/")) return { mime: file.type, data: await asData(file), size: file.size };
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error("Fotoğraf açılamadı.")); i.src = url; });
    const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const g = canvas.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of [0.85, 0.7, 0.5]) {
      const blob = await new Promise((resolve) => { canvas.toBlob(resolve, "image/jpeg", q); }); // eslint-disable-line no-await-in-loop, no-loop-func
      if (blob && (blob.size < 1400000 || q === 0.5)) return { mime: "image/jpeg", data: await asData(blob), size: blob.size }; // eslint-disable-line no-await-in-loop
    }
    throw new Error("Fotoğraf küçültülemedi.");
  } finally { URL.revokeObjectURL(url); }
}

/** Kayda ya da faturaya eklenen fiş / belge listesi. target: { entry_id } | { invoice_id } */
export const Files = ({ target, onChange }) => {
  const res = useBook("/files", target);
  const notify = useNotify();
  const ask = useAsk();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState(null);
  const add = async (list) => {
    setBusy(true);
    for (const file of [...list]) {
      try {
        const ready = await prepareFile(file); // eslint-disable-line no-await-in-loop
        const r = await books.post("/files", { ...target, name: file.name, mime: ready.mime, data: ready.data }); // eslint-disable-line no-await-in-loop
        if (!r.ok) notify(r.error?.message, "error");
      } catch (err) { notify(err.message || "Dosya eklenemedi.", "error"); }
    }
    setBusy(false);
    res.reload();
    onChange?.();
  };
  const open = async (f) => {
    const r = await books.get(`/files/${f.id}`);
    if (!r.ok) { notify(r.error?.message, "error"); return; }
    if (f.mime.startsWith("image/")) setView(r.data.item);
    else saveBytes(f.name.endsWith(".pdf") ? f.name : `${f.name}.pdf`, Uint8Array.from(atob(r.data.item.data), (c) => c.charCodeAt(0)), f.mime);
  };
  const remove = async (f) => {
    if (!(await ask({ title: "Belge silinsin mi?", message: f.name, confirm: "Sil", danger: true }))) return;
    const r = await books.del(`/files/${f.id}`);
    if (!r.ok) notify(r.error?.message, "error");
    res.reload();
    onChange?.();
  };
  const items = res.data?.items || [];
  return (
    <div className="ac-files" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files.length) add(e.dataTransfer.files); }}>
      {items.map((f) => (
        <span key={f.id} className="ac-file"><button type="button" onClick={() => open(f)}><Icon name={f.mime.startsWith("image/") ? "file" : "quote"} /> {f.name}</button><button type="button" aria-label={`${f.name} belgesini sil`} onClick={() => remove(f)}><Icon name="x" /></button></span>
      ))}
      <Btn small icon="file" disabled={busy || items.length >= 6} onClick={() => input.current?.click()}>{busy ? "Ekleniyor…" : "Fiş / belge ekle"}</Btn>
      <input ref={input} type="file" hidden multiple accept="image/*,application/pdf" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      {view && <Modal title={view.name} size="lg" onClose={() => setView(null)}><img className="ac-preview" src={`data:${view.mime};base64,${view.data}`} alt={view.name} /></Modal>}
    </div>
  );
};

export const DueText = ({ due, overdue }) => <span className={cx("ac-due", overdue && "is-bad")}>{dueLabel(due)}</span>;
export { Btn, Field, Icon, Menu, Modal, MoneyInput };

/** Escape / geri düğmesiyle kapanan alt sayfa (liste → ayrıntı). */
export const Detail = ({ title, subtitle, onBack, actions, children }) => {
  const ref = useRef(null);
  useEffect(() => { ref.current?.scrollIntoView?.({ block: "nearest" }); }, []);
  return (
    <section className="ac-detail" ref={ref}>
      <header className="ac-detail__head"><button type="button" className="ac-back" onClick={onBack} aria-label="Listeye dön"><Icon name="back" /></button><div><h3>{title}</h3>{subtitle && <small>{subtitle}</small>}</div><div className="ac-detail__actions">{actions}</div></header>
      {children}
    </section>
  );
};
