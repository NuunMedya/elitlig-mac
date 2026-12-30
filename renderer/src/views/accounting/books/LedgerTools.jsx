// Muhasebe → Gelir ve gider listesine eklenen araçlar: hızlı giriş satırı,
// ayrıntılı süzgeç ve kayıtlı süzgeçler, toplu işlem çubuğu, yinelenen kayıt uyarısı,
// düzenleme penceresindeki etiket / proje / belge alanları.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Btn, Field, Icon, Menu, Modal, MoneyInput, books, inputClass, money, send, useAsk, useBook, useNotify } from "./kit";
import { AccountSelect, Files, shortDate } from "./parts";
import { EMPTY_FILTER, METHODS, activeFilterCount, methodLabel, newKey, parseQuick, today } from "./booksUtils";

const SIMILAR_WAIT = 2000;

/**
 * Aynı tür ve tutarda, 3 gün içinde bir kayıt varsa sorar. true: kaydedilebilir.
 * Yalnız bir uyarıdır: yanıt gecikirse kaydı bekletmez.
 */
export async function confirmDuplicate(ask, { type, amount, entry_date }) {
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(() => resolve({ ok: false }), SIMILAR_WAIT); });
  const r = await Promise.race([books.get("/entries/similar", { type, amount, date: entry_date }), late]);
  clearTimeout(timer);
  const hit = r.ok && r.data.items[0];
  if (!hit) return true;
  return ask({ title: "Benzer bir kayıt var", message: `${shortDate(hit.entry_date)} · ${[hit.description, hit.party].filter(Boolean).join(" · ") || (type === "income" ? "Gelir" : "Gider")} · ${money(hit.amount)}. Yine de kaydedilsin mi?`, confirm: "Yine de kaydet" });
}

/** "2500 saha kirası dün" → kayıt. "/" tuşu satıra odaklanır. */
export const QuickEntry = ({ categories, parties, onSaved }) => {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const key = useRef(newKey());
  const ask = useAsk();
  const notify = useNotify();
  const q = useMemo(() => (text.trim() ? parseQuick(text, { categories, parties }) : null), [text, categories, parties]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("[aria-modal=true]") || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable || !input.current?.offsetParent) return;
      e.preventDefault();
      input.current.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const save = async () => {
    if (!q || busy) return;
    setBusy(true);
    try {
      if (!(await confirmDuplicate(ask, q))) return;
      const r = await send("post", "/api/tools/ledger", { ...q, client_key: key.current });
      if (!r.ok) { notify(r.error?.message, "error"); return; }
      key.current = newKey();
      setText("");
      notify(`${q.type === "income" ? "Gelir" : "Gider"} eklendi: ${money(q.amount)}`);
      onSaved(r.data?.item);
    } finally { setBusy(false); input.current?.focus(); }
  };
  return (
    <form className="ac ac-quick" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <Icon name="bolt" />
      <input ref={input} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { setText(""); e.currentTarget.blur(); } }} placeholder="Hızlı giriş: 2500 saha kirası dün" aria-label="Hızlı giriş" maxLength={300} enterKeyHint="done" />
      {!text && <kbd title="Odaklan">/</kbd>}
      {text.trim() && (q ? (
        <span className="ac-quick__parse" aria-live="polite">
          <b className={q.type === "income" ? "ac-in" : "ac-out"}>{q.type === "income" ? "+" : "−"}{money(q.amount)}</b>
          <span>{[q.category, q.party && `@${q.party}`, q.status === "pending" ? `vade ${shortDate(q.due_date)}` : q.entry_date === today() ? "bugün" : shortDate(q.entry_date), q.method !== "cash" && methodLabel(q.method), q.vat_rate ? `KDV %${q.vat_rate}` : "", ...q.tags.map((t) => `#${t}`)].filter(Boolean).join(" · ")}</span>
        </span>
      ) : <span className="ac-quick__parse">Tutar yazın</span>)}
      {q && <Btn small kind="primary" type="submit" disabled={busy}>Ekle</Btn>}
    </form>
  );
};

/** Ayrıntılı süzgeç düğmesi, penceresi ve kayıtlı süzgeçler. value: süzgeç nesnesi (basit + ayrıntılı). */
export const FilterButton = ({ value, onChange, parties = [], tags = [], projects = [] }) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY_FILTER);
  const [name, setName] = useState("");
  const settings = useBook("/settings");
  const notify = useNotify();
  const saved = settings.data?.filters || [];
  const count = activeFilterCount(value);
  const set = (k) => (e) => setDraft((d) => ({ ...d, [k]: e.target.value }));
  const store = async (filters, message) => { const r = await books.put("/settings", { filters }); if (r.ok) { settings.reload(); notify(message); } else notify(r.error?.message, "error"); };
  const apply = () => { onChange({ ...value, ...draft }); setOpen(false); };
  const start = () => { setDraft({ ...EMPTY_FILTER, ...Object.fromEntries(Object.keys(EMPTY_FILTER).map((k) => [k, value[k] || ""])) }); setName(""); setOpen(true); };
  return (
    <>
      <Btn small icon="filter" onClick={start} aria-label="Ayrıntılı süzgeç">Süzgeç{count ? ` (${count})` : ""}</Btn>
      {saved.length > 0 && <Menu label="Kayıtlı süzgeçler" items={[...saved.map((f) => ({ label: f.name, icon: "save", onSelect: () => onChange({ type: "", status: "", category: "", query: "", account: "", ...EMPTY_FILTER, ...f.value }) }))]} />}
      {open && (
        <Modal title="Süzgeç" onClose={() => setOpen(false)} footer={<><Btn onClick={() => setDraft(EMPTY_FILTER)}>Temizle</Btn><span className="ac-grow" /><Btn kind="primary" onClick={apply}>Uygula</Btn></>}>
          <form onSubmit={(e) => { e.preventDefault(); apply(); }}>
            <div className="ac-form">
              <Field label="En az"><MoneyInput value={draft.min} onChange={set("min")} /></Field>
              <Field label="En çok"><MoneyInput value={draft.max} onChange={set("max")} /></Field>
              <Field label="Cari"><input className={inputClass} list="ac-filter-parties" value={draft.party} onChange={set("party")} placeholder="Tümü" /><datalist id="ac-filter-parties">{parties.map((p) => <option key={p} value={p} />)}</datalist></Field>
              <Field label="Ödeme yöntemi"><select className={inputClass} value={draft.method} onChange={set("method")}><option value="">Tümü</option>{METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
              <Field label="Etiket"><select className={inputClass} value={draft.tag} onChange={set("tag")}><option value="">Tümü</option>{tags.map((t) => <option key={t} value={t}>{t}</option>)}</select></Field>
              <Field label="Proje"><select className={inputClass} value={draft.project} onChange={set("project")}><option value="">Tümü</option><option value="none">Projesiz</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
              <Field label="Kaynak" wide><select className={inputClass} value={draft.source} onChange={set("source")}><option value="">Tümü</option><option value="invoice">Faturadan gelen</option><option value="recurring">Düzenli ödeme</option><option value="installment">Taksit</option><option value="files">Belgesi olan</option></select></Field>
            </div>
            <button type="submit" hidden />
          </form>
          <h4>Kayıtlı süzgeçler</h4>
          {saved.map((f, i) => <div key={f.name + i} className="ac-item"><button type="button" className="ac-item__main" onClick={() => { onChange({ type: "", status: "", category: "", query: "", account: "", ...EMPTY_FILTER, ...f.value }); setOpen(false); }}><strong>{f.name}</strong></button><button type="button" className="ac-x" aria-label={`${f.name} süzgecini sil`} onClick={() => store(saved.filter((_, n) => n !== i), "Süzgeç silindi.")}><Icon name="trash" /></button></div>)}
          <form className="ac-join" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; store([...saved.filter((f) => f.name !== name.trim()), { name: name.trim(), value: Object.fromEntries(Object.entries({ ...value, ...draft }).filter(([, v]) => v)) }], "Süzgeç kaydedildi."); setName(""); }}>
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Bu süzgece ad verin" aria-label="Süzgeç adı" maxLength={40} /><Btn type="submit" disabled={!name.trim()}>Kaydet</Btn>
          </form>
        </Modal>
      )}
    </>
  );
};

const FIELDS = { category: "Kategori", account_id: "Hesap", method: "Ödeme yöntemi", project_id: "Proje", add_tags: "Etiket ekle" };
const BulkEdit = ({ ids, field, categories, accounts, projects, onClose, onDone }) => {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const notify = useNotify();
  const save = async () => {
    setBusy(true);
    const r = await books.post("/entries/bulk", { ids, action: "update", values: { [field]: field === "add_tags" ? value.split(",") : value || null } });
    setBusy(false);
    if (r.ok) onDone(`${r.data.changed} kayıt güncellendi.`); else notify(r.error?.message, "error");
  };
  return (
    <Modal title={`${ids.length} kayıt: ${FIELDS[field].toLocaleLowerCase("tr-TR")}`} size="sm" onClose={onClose} footer={<><span className="ac-grow" /><Btn onClick={onClose}>Vazgeç</Btn><Btn kind="primary" disabled={busy || (["method", "add_tags"].includes(field) && !value.trim())} onClick={save}>Uygula</Btn></>}>
      <form className="ac-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        {field === "category" && <Field label="Yeni kategori" wide><input className={inputClass} list="ac-bulk-cats" value={value} onChange={(e) => setValue(e.target.value)} autoFocus maxLength={60} /><datalist id="ac-bulk-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist></Field>}
        {field === "account_id" && <AccountSelect accounts={accounts} value={value} onChange={setValue} empty="Hesapsız" wide />}
        {field === "method" && <Field label="Ödeme yöntemi" wide><select className={inputClass} value={value} onChange={(e) => setValue(e.target.value)}><option value="">Seçin</option>{METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>}
        {field === "project_id" && <Field label="Proje" wide><select className={inputClass} value={value} onChange={(e) => setValue(e.target.value)}><option value="">Projesiz</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
        {field === "add_tags" && <Field label="Etiketler" hint="virgülle ayırın" wide><input className={inputClass} value={value} onChange={(e) => setValue(e.target.value)} autoFocus /></Field>}
      </form>
    </Modal>
  );
};

/** Seçim varken altta duran toplu işlem çubuğu. */
export const BulkBar = ({ entries, selected, onClear, onDone, categories = [], accounts = [], projects = [] }) => {
  const [field, setField] = useState("");
  const ask = useAsk();
  const notify = useNotify();
  const chosen = entries.filter((e) => selected.has(e.id));
  if (!chosen.length) return null;
  const ids = chosen.map((e) => e.id);
  const pending = chosen.filter((e) => e.status === "pending").length;
  const net = chosen.reduce((s, e) => s + (e.type === "income" ? 1 : -1) * Math.round(e.amount * 100), 0) / 100;
  const run = async (action, question) => {
    if (question && !(await ask(question))) return;
    const r = await books.post("/entries/bulk", { ids, action });
    if (r.ok) onDone(`${r.data.changed} kayıt ${action === "delete" ? "silindi" : action === "pay" ? "ödendi" : "beklemeye alındı"}.`); else notify(r.error?.message, "error");
  };
  return (
    <div className="ac ac-bulk" role="toolbar" aria-label="Toplu işlem">
      <b>{chosen.length} seçili</b><span className="ac-hint">{money(net)}</span><span className="ac-grow" />
      {pending > 0 && <Btn small icon="check" onClick={() => run("pay", { title: `${pending} kayıt ödendi sayılsın mı?`, message: "Bugünün tarihiyle, kayıtlı hesaplarına işlenir.", confirm: "Ödendi işaretle" })}>Ödendi</Btn>}
      <Btn small icon="tag" onClick={() => setField("category")}>Kategori</Btn>
      <Menu label="Diğer toplu işlemler" items={[
        ...["account_id", "method", "project_id", "add_tags"].map((f) => ({ label: FIELDS[f], icon: { account_id: "bank", method: "card", project_id: "project", add_tags: "tag" }[f], onSelect: () => setField(f) })),
        chosen.some((e) => e.status === "paid") && { label: "Beklemeye al", icon: "undo", onSelect: () => run("unpay", { title: "Seçilenler beklemeye alınsın mı?", message: "Ödemeleri geri alınır; hesap bakiyeleri güncellenir.", confirm: "Beklemeye al" }) },
        { label: "Sil", icon: "trash", danger: true, onSelect: () => run("delete", { title: `${ids.length} kayıt silinsin mi?`, message: "Bu işlem geri alınamaz.", confirm: "Sil", danger: true }) },
      ]} />
      <button type="button" className="ac-x" onClick={onClear} aria-label="Seçimi kaldır"><Icon name="x" /></button>
      {field && <BulkEdit ids={ids} field={field} categories={categories} accounts={accounts} projects={projects} onClose={() => setField("")} onDone={(m) => { setField(""); onDone(m); }} />}
    </div>
  );
};

/** Düzenleme penceresinin ek alanları: etiket, proje ve (kayıtlıysa) belgeler. */
export const EntryExtras = ({ entry, tags, project, projects = [], onTags, onProject, onFiles }) => (
  <div className="ac ac-form ac-extras">
    <Field label="Etiketler"><input className={inputClass} value={tags} onChange={(e) => onTags(e.target.value)} placeholder="virgülle ayırın" maxLength={200} /></Field>
    <Field label="Proje"><select className={inputClass} value={project || ""} onChange={(e) => onProject(e.target.value)}><option value="">Yok</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}{project && !projects.some((p) => String(p.id) === String(project)) && <option value={project}>Proje #{project}</option>}</select></Field>
    {entry?.id && <div className="ac-wide"><Files target={{ entry_id: entry.id }} onChange={onFiles} /></div>}
  </div>
);

/** Satır menüsüne eklenen işlemler. */
export const entryActions = (entry, { onPay, onSplit, onUndo }) => [
  entry.status === "pending" && { label: "Bir kısmını öde…", icon: "check", onSelect: () => onPay(entry) },
  entry.status === "pending" && !entry.installment_group && { label: "Taksitlere böl", icon: "split", onSelect: () => onSplit(entry) },
  entry.status === "paid" && { label: "Ödemeyi geri al", icon: "undo", onSelect: () => onUndo(entry) },
].filter(Boolean);

/** Açıklamanın yanındaki küçük işaretler: taksit, fatura, belge, etiket. */
export const EntryMarks = ({ entry }) => {
  const marks = [entry.installment_count && `${entry.installment_no}/${entry.installment_count} taksit`, entry.split_of && "kısmi", entry.invoice_id && "fatura"].filter(Boolean);
  if (!marks.length && !entry.file_count && !entry.tags?.length) return null;
  return <span className="ac ac-marks">{marks.map((m) => <span key={m}>{m}</span>)}{entry.file_count > 0 && <span title={`${entry.file_count} belge`}><Icon name="file" />{entry.file_count}</span>}{(entry.tags || []).map((t) => <span key={t} className="is-tag">#{t}</span>)}</span>;
};
