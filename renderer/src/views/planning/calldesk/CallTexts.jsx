// Konuşma metinleri ve mesaj şablonları: ekipçe ortak. Değişkenler (takım,
// yetkili, tarih, saat, saha, ben) seçili takıma ve saate göre dolar.
// Site ve masaüstünde aynıdır.
import React, { useEffect, useState } from "react";
import { Dialog, Icon, cls, copyText, load, openUrl, send } from "./kit";
import { TEXT_VARS, fillText, messageLink, missingVars } from "./callDeskUtils";

let cached = null;
/** Ortak metinler; bir kez yüklenir, kayıttan sonra bütün ekranlarda güncellenir. */
export function useTexts() {
  const [texts, setTexts] = useState(cached || { scripts: [], messages: [] });
  const reload = () => load("/call-desk/texts").then((data) => { cached = { scripts: data.scripts || [], messages: data.messages || [] }; setTexts(cached); }).catch(() => {});
  useEffect(() => { reload(); }, []);
  return { texts, setTexts: (next) => { cached = next; setTexts(next); }, reload };
}

/** Metinleri düzenleme penceresi. */
export function TextsDialog({ texts, onClose, onSaved, onNotice, initial = "scripts" }) {
  const [tab, setTab] = useState(initial);
  const [draft, setDraft] = useState(texts);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const list = draft[tab] || [];
  const update = (index, values) => setDraft({ ...draft, [tab]: list.map((item, at) => (at === index ? { ...item, ...values } : item)) });
  const save = async () => {
    const missing = ["scripts", "messages"].find((key) => draft[key].some((item) => !item.title.trim() !== !item.text.trim()));
    if (missing) { setTab(missing); setError("Başlığı ya da metni boş kalanı doldurun veya silin."); return; }
    setBusy(true);
    try { const data = await send("put", "/call-desk/texts", draft); onSaved({ scripts: data.scripts, messages: data.messages }); onNotice?.("Metinler kaydedildi."); onClose(); } catch (failure) { setError(failure.message); setBusy(false); }
  };
  return (
    <Dialog wide title="Metinler ve şablonlar" onClose={onClose} footer={<><button type="button" className={cls.btn} onClick={onClose}>Vazgeç</button><button type="button" className={cls.primary} disabled={busy} onClick={save}>Kaydet</button></>}>
      <div className={cls.seg} role="group" aria-label="Metin türü">
        <button type="button" className={cls.segBtn(tab === "scripts")} aria-pressed={tab === "scripts"} onClick={() => setTab("scripts")}>Konuşma metinleri</button>
        <button type="button" className={cls.segBtn(tab === "messages")} aria-pressed={tab === "messages"} onClick={() => setTab("messages")}>Mesaj şablonları</button>
      </div>
      <p className="cd-muted">Bütün ekip aynı metinleri görür. Kullanabileceğiniz alanlar: {TEXT_VARS.map((name) => `{${name}}`).join(" ")}</p>
      {error ? <p className="cd-error" role="alert">{error}</p> : null}
      <ul className="cd-texts">
        {list.map((item, index) => (
          <li key={item.id || index}>
            <div className="cd-row"><input className={cls.input} value={item.title} maxLength={60} placeholder="Başlık" aria-label={`${index + 1}. başlık`} onChange={(event) => update(index, { title: event.target.value })} />
              <button type="button" className={cls.icon} aria-label={`${item.title || "Metni"} sil`} onClick={() => setDraft({ ...draft, [tab]: list.filter((_, at) => at !== index) })}><Icon name="trash" /></button></div>
            <textarea className={cls.input} rows={tab === "scripts" ? 5 : 3} maxLength={2000} value={item.text} placeholder="Metin" aria-label={`${item.title || index + 1} metni`} onChange={(event) => update(index, { text: event.target.value })} />
          </li>
        ))}
      </ul>
      <button type="button" className={cls.btn} disabled={list.length >= 30} onClick={() => setDraft({ ...draft, [tab]: [...list, { id: `y${Date.now()}`, title: "", text: "" }] })}><Icon name="plus" /> {tab === "scripts" ? "Konuşma metni ekle" : "Şablon ekle"}</button>
    </Dialog>
  );
}

/** Mesaj seçimi: önizleme (elle düzenlenebilir) + WhatsApp / kopyala. */
export function MessageBox({ messages, vars, wa, onSent, onNotice, onEdit }) {
  const [id, setId] = useState(messages[0]?.id || "");
  const current = messages.find((item) => item.id === id) || messages[0];
  const filled = fillText(current?.text, vars);
  const [text, setText] = useState(filled);
  useEffect(() => { setText(filled); }, [filled]);
  const missing = missingVars(current?.text, vars);
  const copy = async () => { try { await copyText(text); onNotice?.("Mesaj kopyalandı."); } catch { onNotice?.("Kopyalanamadı. Metni seçip elle kopyalayın.", "error"); } };
  if (!current) return <p className="cd-muted">Şablon yok. <button type="button" className="cd-link" onClick={onEdit}>Şablon ekleyin</button></p>;
  return (
    <div className="cd-message">
      <div className="cd-chips" role="group" aria-label="Şablon">{messages.map((item) => <button key={item.id} type="button" className={`cd-chip${item.id === current.id ? " is-on" : ""}`} aria-pressed={item.id === current.id} onClick={() => setId(item.id)}>{item.title}</button>)}</div>
      <textarea className={cls.input} rows={4} value={text} aria-label="Gönderilecek mesaj" onChange={(event) => setText(event.target.value)} />
      <div className="cd-row cd-row--between">
        <span className="cd-muted">{missing.length ? `Boş kalan: ${missing.join(", ")}` : ""} <button type="button" className="cd-link" onClick={onEdit}>Şablonları düzenle</button></span>
        <span className="cd-row">
          <button type="button" className={cls.btn} onClick={copy}><Icon name="copy" /> Kopyala</button>
          <button type="button" className={cls.btn} disabled={!wa} title={wa ? undefined : "Bu takımın WhatsApp numarası kayıtlı değil"} onClick={() => { openUrl(messageLink(wa, text)); onSent?.(); }}><Icon name="message" /> WhatsApp'ta aç</button>
        </span>
      </div>
    </div>
  );
}
