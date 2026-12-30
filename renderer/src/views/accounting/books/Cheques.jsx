// Muhasebe → Çek ve senet: alınan / verilen, vade, tahsil, ciro, karşılıksız.
import React, { useState } from "react";
import { Btn, Empty, Field, Icon, Menu, Modal, MoneyInput, books, exportSections, inputClass, money, useAsk, useBook, useNotify, useSection } from "./kit";
import { AccountSelect, Chip, DueText, ErrorBox, Load, PartyInput, Segment, Stat, cx, shortDate, usePartyNames } from "./parts";
import { addDays, partyKey, readAmount, today } from "./booksUtils";
import { trDate } from "./docs";

const KIND = { cek: "Çek", senet: "Senet" };
const STATUS = { portfolio: ["Elde", "Bekliyor"], deposited: ["Bankada", "Bankada"], settled: ["Tahsil edildi", "Ödendi"], endorsed: ["Ciro edildi", "Ciro edildi"], bounced: ["Karşılıksız", "Ödenmedi"], returned: ["İade edildi", "İade alındı"] };
const statusOf = (c) => STATUS[c.status][c.direction === "received" ? 0 : 1];

const ChequeForm = ({ direction: initial, onClose, onSaved }) => {
  const [form, setForm] = useState({ direction: initial, kind: "cek", party: "", amount: "", number: "", bank: "", issue_date: today(), due_date: addDays(today(), 30), note: "", entry_id: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const parties = usePartyNames();
  const known = parties.some((p) => partyKey(p) === partyKey(form.party));
  const open = useBook(known ? "/parties/statement" : "", { name: form.party.trim() });
  const type = form.direction === "received" ? "income" : "expense";
  const linkable = known ? (open.data?.open || []).filter((x) => x.source === "ledger" && x.type === type) : [];
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }));
  const amount = readAmount(form.amount);
  const save = async () => {
    setBusy(true);
    const r = await books.post("/cheques", { ...form, amount, entry_id: form.entry_id || null });
    setBusy(false);
    if (r.ok) onSaved(`${KIND[form.kind]} eklendi.`); else setError(r.error);
  };
  return (
    <Modal title="Yeni çek / senet" onClose={onClose} footer={<><span className="ac-grow" /><Btn onClick={onClose}>Vazgeç</Btn><Btn kind="primary" disabled={busy || !(amount > 0) || !form.party.trim() || !form.due_date} onClick={save}>{busy ? "Kaydediliyor…" : "Kaydet"}</Btn></>}>
      <ErrorBox error={error} />
      <div className="ac-row"><Segment label="Yön" value={form.direction} onChange={(v) => setForm((f) => ({ ...f, direction: v, entry_id: "" }))} options={[["received", "Aldığım"], ["issued", "Verdiğim"]]} /><Segment label="Tür" value={form.kind} onChange={set("kind")} options={Object.entries(KIND)} /></div>
      <div className="ac-form">
        <PartyInput label={form.direction === "received" ? "Kimden" : "Kime"} value={form.party} onChange={(v) => setForm((f) => ({ ...f, party: v, entry_id: "" }))} parties={parties} wide autoFocus />
        <Field label="Tutar"><MoneyInput value={form.amount} onChange={set("amount")} /></Field>
        <Field label="Vade"><input type="date" className={inputClass} value={form.due_date} onChange={set("due_date")} /></Field>
        <Field label={form.kind === "cek" ? "Çek no" : "Senet no"}><input className={inputClass} value={form.number} onChange={set("number")} maxLength={40} /></Field>
        {form.kind === "cek" ? <Field label="Banka"><input className={inputClass} value={form.bank} onChange={set("bank")} maxLength={80} /></Field> : <Field label="Düzenleme tarihi"><input type="date" className={inputClass} value={form.issue_date} onChange={set("issue_date")} /></Field>}
        {linkable.length > 0 && <Field label="Neye karşılık" hint="aynı para iki kez sayılmasın" wide><select className={inputClass} value={form.entry_id} onChange={set("entry_id")}><option value="">Yeni {type === "income" ? "alacak" : "borç"}</option>{linkable.map((x) => <option key={x.id} value={x.id}>{x.title} — {money(x.amount)}</option>)}</select></Field>}
        <Field label="Not" wide><input className={inputClass} value={form.note} onChange={set("note")} maxLength={300} /></Field>
      </div>
    </Modal>
  );
};

const StatusDialog = ({ cheque, next, accounts, onClose, onSaved }) => {
  const endorse = next === "endorsed";
  const received = cheque.direction === "received";
  const [form, setForm] = useState({ date: today(), account_id: "", endorsed_to: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const parties = usePartyNames();
  const save = async () => {
    setBusy(true);
    const r = await books.post(`/cheques/${cheque.id}/status`, { status: next, ...form, account_id: form.account_id || null });
    setBusy(false);
    if (r.ok) onSaved(endorse ? "Ciro edildi." : received ? "Tahsil edildi." : "Ödendi."); else setError(r.error);
  };
  return (
    <Modal title={endorse ? "Ciro et" : received ? "Tahsil edildi" : "Ödendi"} size="sm" onClose={onClose} footer={<><span className="ac-grow" /><Btn onClick={onClose}>Vazgeç</Btn><Btn kind="primary" disabled={busy || (endorse && !form.endorsed_to.trim())} onClick={save}>Kaydet</Btn></>}>
      <p className="ac-lead"><strong>{cheque.party}</strong><span>{KIND[cheque.kind]} {cheque.number} · {money(cheque.amount)}</span></p>
      <ErrorBox error={error} />
      <div className="ac-form">
        {endorse ? <PartyInput label="Kime" value={form.endorsed_to} onChange={(v) => setForm({ ...form, endorsed_to: v })} parties={parties} wide autoFocus /> : <AccountSelect accounts={accounts} value={form.account_id} onChange={(v) => setForm({ ...form, account_id: v })} label={received ? "Paranın girdiği hesap" : "Paranın çıktığı hesap"} wide />}
        <Field label="Tarih" wide><input type="date" className={inputClass} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
      </div>
    </Modal>
  );
};

export default function Cheques({ accounts = [], onChanged }) {
  const res = useBook("/cheques");
  const notify = useNotify();
  const ask = useAsk();
  const [dir, setDir] = useState("received");
  const [closed, setClosed] = useState(false);
  const [dialog, setDialog] = useState(null);
  const done = (message) => { setDialog(null); if (message) notify(message); res.reload(); onChanged?.(); };
  const status = async (c, next, message) => { const r = await books.post(`/cheques/${c.id}/status`, { status: next }); if (r.ok) done(message); else notify(r.error?.message, "error"); };
  const remove = async (c) => { if (!(await ask({ title: "Silinsin mi?", message: `${KIND[c.kind]} ${c.number || ""} ${money(c.amount)}${c.owns_entry ? " — bekleyen kaydı da silinir." : " — bağlı olduğu kayıt durur."}`, confirm: "Sil", danger: true }))) return; const r = await books.del(`/cheques/${c.id}`); if (r.ok) done("Silindi."); else notify(r.error?.message, "error"); };
  const items = (res.data?.items || []).filter((c) => c.direction === dir && c.open === !closed);
  const all = res.data?.items || [];
  useSection({ primary: { label: "Çek / senet ekle", onClick: () => setDialog({ add: true }) }, menu: [{ label: "Excel'e aktar", icon: "excel", disabled: !all.length, onSelect: () => exportSections("xlsx", "Çek ve senet", [{ title: "Çek ve senet", columns: [{ label: "Yön" }, { label: "Tür" }, { label: "Cari", width: 200 }, { label: "No" }, { label: "Banka" }, { label: "Vade" }, { label: "Durum" }, { label: "Tutar", money: true }], rows: all.map((c) => [c.direction === "received" ? "Alınan" : "Verilen", KIND[c.kind], c.party, c.number || "", c.bank || "", trDate(c.due_date), statusOf(c), c.amount]) }]) }] });
  return (
    <div className="ac">
      <Load res={res}>{(d) => (
        <>
          <div className="ac-stats ac-stats--3"><Stat icon="in" label="Tahsil edilecek" value={d.totals.received} /><Stat icon="out" label="Ödenecek" value={d.totals.issued} /><Stat icon="alert" tone={d.totals.overdue ? "bad" : ""} label="Vadesi geçen" value={`${d.totals.overdue} adet`} /></div>
          <div className="ac-bar"><Segment label="Yön" value={dir} onChange={setDir} options={[["received", "Aldıklarım"], ["issued", "Verdiklerim"]]} /><Segment label="Durum" value={closed ? "closed" : "open"} onChange={(v) => setClosed(v === "closed")} options={[["open", "Açık"], ["closed", "Kapanan"]]} /></div>
          {items.length ? (
            <ul className="ac-list ac-card ac-card--flush">{items.map((c) => (
              <li key={c.id} className="ac-item">
                <span className={cx("ac-dir", dir === "received" ? "is-in" : "is-out")}><Icon name="cheque" /></span>
                <span className="ac-item__main"><strong>{c.party}{c.endorsed_to && ` → ${c.endorsed_to}`}</strong><small>{[KIND[c.kind], c.number, c.bank].filter(Boolean).join(" · ")} · {shortDate(c.due_date)}{c.open && <> · <DueText due={c.due_date} overdue={c.overdue} /></>}</small></span>
                <Chip state={c.open && c.overdue && c.status !== "bounced" ? "overdue" : c.status}>{statusOf(c)}</Chip>
                <b>{money(c.amount)}</b>
                {c.open && <Btn small className="ac-hide-sm" onClick={() => setDialog({ status: c, next: "settled" })}>{dir === "received" ? "Tahsil et" : "Öde"}</Btn>}
                <Menu items={[
                  c.open && { label: dir === "received" ? "Tahsil edildi" : "Ödendi", icon: "check", onSelect: () => setDialog({ status: c, next: "settled" }) },
                  c.open && dir === "received" && { label: "Ciro et", icon: "next", onSelect: () => setDialog({ status: c, next: "endorsed" }) },
                  c.status === "portfolio" && dir === "received" && { label: "Bankaya verildi", icon: "bank", onSelect: () => status(c, "deposited", "Bankaya verildi.") },
                  c.open && c.status !== "bounced" && { label: dir === "received" ? "Karşılıksız çıktı" : "Ödenmedi", icon: "alert", onSelect: () => status(c, "bounced", "İşaretlendi. Kayıt açık kalır.") },
                  c.status !== "portfolio" && { label: "Durumu geri al", icon: "undo", onSelect: () => status(c, "portfolio", "Geri alındı.") },
                  !["settled", "endorsed"].includes(c.status) && { label: "Sil", icon: "trash", danger: true, onSelect: () => remove(c) },
                ]} />
              </li>
            ))}</ul>
          ) : <div className="ac-card"><Empty icon="cheque" title={closed ? "Kapanan çek ya da senet yok" : "Açık çek ya da senet yok"} text={closed ? "" : "Vadesi yaklaşanlar Özet'te de görünür."} action={!closed && !all.length && <Btn kind="primary" icon="plus" onClick={() => setDialog({ add: true })}>Çek / senet ekle</Btn>} /></div>}
        </>
      )}</Load>
      {dialog?.add && <ChequeForm direction={dir} onClose={() => setDialog(null)} onSaved={done} />}
      {dialog?.status && <StatusDialog cheque={dialog.status} next={dialog.next} accounts={accounts} onClose={() => setDialog(null)} onSaved={done} />}
    </div>
  );
}
