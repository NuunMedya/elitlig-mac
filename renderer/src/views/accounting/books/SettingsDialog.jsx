// Muhasebe → Belge ayarları: firma bilgisi, numara önekleri, vade, belge altı notu.
import React, { useEffect, useState } from "react";
import { Btn, Field, Loading, Modal, books, inputClass, useBook, useNotify } from "./kit";
import { ErrorBox } from "./parts";
import { formatIban } from "./booksUtils";

export default function SettingsDialog({ onClose, onSaved }) {
  const res = useBook("/settings");
  const notify = useNotify();
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { if (res.data && !form) setForm({ company: res.data.company, invoice: res.data.invoice }); }, [res.data, form]);
  const field = (group, key, label, extra = {}) => (
    <Field label={label} wide={extra.wide}><input className={inputClass} value={key === "iban" ? formatIban(form[group][key]) : form[group][key] ?? ""} onChange={(e) => setForm({ ...form, [group]: { ...form[group], [key]: e.target.value } })} type={extra.type || "text"} placeholder={extra.placeholder} /></Field>
  );
  const save = async () => {
    setBusy(true);
    const r = await books.put("/settings", { company: form.company, invoice: { ...form.invoice, due_days: Number(form.invoice.due_days) } });
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    notify("Ayarlar kaydedildi.");
    onSaved?.();
    onClose();
  };
  return (
    <Modal title="Belge ayarları" size="lg" onClose={onClose} footer={<><span className="ac-grow" /><Btn onClick={onClose}>Vazgeç</Btn><Btn kind="primary" disabled={busy || !form} onClick={save}>{busy ? "Kaydediliyor…" : "Kaydet"}</Btn></>}>
      <ErrorBox error={error || (!form && res.error)} />
      {!form ? !res.error && <Loading /> : (
        <>
          <h4>Belgelerde görünecek bilgiler</h4>
          <div className="ac-form">
            {field("company", "name", "Ad / unvan", { wide: true })}
            {field("company", "tax_office", "Vergi dairesi")}{field("company", "tax_no", "Vergi / T.C. no")}
            {field("company", "phone", "Telefon")}{field("company", "email", "E-posta")}
            {field("company", "iban", "IBAN", { wide: true, placeholder: "TR…" })}{field("company", "address", "Adres", { wide: true })}
          </div>
          <h4>Numara ve vade</h4>
          <div className="ac-form">
            {field("invoice", "sale_prefix", "Fatura numarası öneki")}{field("invoice", "quote_prefix", "Teklif numarası öneki")}
            {field("invoice", "due_days", "Varsayılan vade (gün)", { type: "number" })}
            <Field label="Belge altı notu" wide><textarea className={inputClass} rows={2} value={form.invoice.footer} onChange={(e) => setForm({ ...form, invoice: { ...form.invoice, footer: e.target.value } })} /></Field>
          </div>
        </>
      )}
    </Modal>
  );
}
