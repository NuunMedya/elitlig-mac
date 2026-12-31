// Konuşma metinleri: açılış, ihtiyaç soruları, teklif, itiraz cevapları, kapanış
// ve WhatsApp mesajları. Site ve masaüstünde aynıdır.
import React, { useEffect, useRef, useState } from "react";
import { Icon, cls, useAsk } from "../calldesk/kit";
import { TEXT_FIELDS, fillSales } from "./salesUtils";
import { Failed, Loading, useLoad, useSales } from "./shared";

const SAMPLE = { person: { name: "Yıldızlar FK", contact_name: "Ali Kaya" } };
export default function Playbook() {
  const { call, meta, notice } = useSales();
  const ask = useAsk();
  const saved = useLoad("/playbook");
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const area = useRef(null);
  useEffect(() => { if (saved.data) setForm((old) => old || { ...saved.data, needs: saved.data.needs.join("\n") }); }, [saved.data]);
  if (saved.error && !saved.data) return <Failed text={saved.error} onRetry={saved.reload} />;
  if (!form) return <Loading />;
  const canWrite = Boolean(meta.can?.manage);
  const dirty = JSON.stringify({ ...form, needs: form.needs.split("\n").map((line) => line.trim()).filter(Boolean) }) !== JSON.stringify(saved.data);
  const put = async (body, text) => { setBusy(true); setError(""); try { const data = await call("put", "/playbook", { body }); saved.set(data); setForm({ ...data, needs: data.needs.join("\n") }); notice(text); } catch (failure) { setError(failure.message); } finally { setBusy(false); } };
  const reset = async () => { if (await ask({ title: "Hazır metinlere dönülsün mü?", message: "Yazdığınız konuşma metinleri silinir.", confirmLabel: "Hazır metinlere dön", danger: true })) put({ reset: true }, "Hazır metinler geri geldi."); };
  const text = (key, label, rows = 3) => <label className="cd-field"><span>{label}</span><textarea rows={rows} maxLength={2000} disabled={!canWrite} value={form[key]} onFocus={(event) => { area.current = event.target; }} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>;
  const list = (key, first, second, label, add) => (
    <section className="cd-box"><h3>{label}</h3><ul className="sd-textlist">{form[key].map((item, index) => { const change = (values) => setForm({ ...form, [key]: form[key].map((row, at) => (at === index ? { ...row, ...values } : row)) }); return (
      <li key={item.key || index}><div className="cd-row"><input className={`${cls.input} cd-grow`} maxLength={60} disabled={!canWrite} aria-label={`${label} başlığı`} value={item[first]} onChange={(event) => change({ [first]: event.target.value })} />{canWrite ? <button type="button" className={cls.icon} aria-label={`${item[first] || "Satırı"} sil`} onClick={() => setForm({ ...form, [key]: form[key].filter((row, at) => at !== index) })}><Icon name="trash" /></button> : null}</div>
        <textarea rows={3} maxLength={2000} disabled={!canWrite} aria-label={`${item[first]} metni`} value={item[second]} onFocus={(event) => { area.current = event.target; }} onChange={(event) => change({ [second]: event.target.value })} /></li>
    ); })}</ul>{canWrite ? <button type="button" className="cd-link" onClick={() => setForm({ ...form, [key]: [...form[key], { key: `yeni-${Date.now()}`, [first]: "", [second]: "" }] })}><Icon name="plus" /> {add}</button> : null}</section>
  );
  // Yer tutucu imlecin olduğu yere yazılır.
  const insert = (token) => { const field = area.current; if (!field) return; const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set; const at = field.selectionStart ?? field.value.length; setter.call(field, field.value.slice(0, at) + token + field.value.slice(field.selectionEnd ?? at)); field.dispatchEvent(new Event("input", { bubbles: true })); field.focus(); field.setSelectionRange(at + token.length, at + token.length); };
  return (
    <div className="cd-stack">
      <div className="cd-toolbar">
        {canWrite ? <div className="cd-chips" role="group" aria-label="Metne ekle"><small>Metne ekle:</small>{TEXT_FIELDS.map(([token, label]) => <button key={token} type="button" className="cd-chip" onMouseDown={(event) => event.preventDefault()} onClick={() => insert(token)}>{label}</button>)}</div> : null}
        <span className="cd-grow" />
        {canWrite && !saved.data.is_default ? <button type="button" className={cls.btn} disabled={busy} onClick={reset}>Hazır metinlere dön</button> : null}
        {canWrite ? <button type="button" className={cls.primary} disabled={busy || !dirty} onClick={() => put({ ...form, needs: form.needs.split("\n").map((line) => line.trim()).filter(Boolean) }, "Konuşma metinleri kaydedildi.")}>Kaydet</button> : null}
      </div>
      {error ? <p className="cd-error" role="alert">{error}</p> : null}
      <div className="sd-playbook">
        <section className="cd-box"><h3>Konuşma</h3><div className="cd-stack">{text("opening", "Açılış")}{text("needs", "İhtiyaç soruları (her satır bir soru)", 5)}{text("pitch", "Teklif")}{text("closing", "Kapanış")}
          <div className="cd-field"><span>Görevli böyle okur</span><p className="sd-say">{fillSales(form.opening, { ...SAMPLE, me: meta.me_name })}</p></div></div></section>
        {list("objections", "label", "answer", "İtirazlar", "İtiraz ekle")}
        {list("whatsapp_templates", "title", "text", "WhatsApp mesajları", "Mesaj ekle")}
      </div>
    </div>
  );
}
