// Aranmasın listesi: buradaki numara sıraya, listelere, önerilere ve
// kampanyalara girmez. Site ve masaüstünde aynıdır.
import React, { useState } from "react";
import { Icon, cls, useAsk } from "../calldesk/kit";
import { ago } from "../calldesk/callDeskUtils";
import { Failed, Loading, useLoad, useSales } from "./shared";

export default function DncList() {
  const { call, meta, notice } = useSales();
  const ask = useAsk();
  const list = useLoad("/dnc");
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const canWrite = Boolean(meta.can?.manage);
  const add = async (event) => { event.preventDefault(); if (busy || !phone.trim()) return; setBusy(true); try { const data = await call("put", "/dnc", { body: { phone, reason } }); notice(data.message); setPhone(""); setReason(""); list.reload(); } catch (failure) { notice(failure.message, "error"); } finally { setBusy(false); } };
  const remove = async (item) => { if (!(await ask({ title: "Numara yeniden aransın mı?", message: `${item.name || item.phone} sıraya ve kampanyalara yeniden girebilir.`, confirmLabel: "Listeden çıkar" }))) return; try { const data = await call("delete", `/dnc/${item.id}`); notice(data.message); } catch (failure) { notice(failure.message, "error"); } list.reload(); };
  if (list.error && !list.data) return <Failed text={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loading />;
  const text = q.trim().toLocaleLowerCase("tr-TR");
  const items = list.data.items.filter((item) => !text || `${item.name} ${item.phone} ${item.phone.replace(/\s/g, "")} ${item.reason}`.toLocaleLowerCase("tr-TR").includes(text));
  return (
    <div className="cd-stack sd-dnc">
      <p className="cd-muted">Buradaki numaralar arama sırasına, listelere, saat önerilerine ve kampanyalara girmez.</p>
      {canWrite ? <form className="cd-row" onSubmit={add}><input className={cls.input} type="tel" inputMode="tel" aria-label="Telefon" placeholder="Telefon" value={phone} onChange={(event) => setPhone(event.target.value)} /><input className={`${cls.input} cd-grow`} aria-label="Neden" maxLength={200} placeholder="Neden (isteğe bağlı)" value={reason} onChange={(event) => setReason(event.target.value)} /><button type="submit" className={cls.primary} disabled={busy || !phone.trim()}>Ekle</button></form> : null}
      {list.data.items.length > 8 ? <label className="cd-search"><Icon name="search" /><input value={q} placeholder="Ad ya da telefon" aria-label="Listede ara" onChange={(event) => setQ(event.target.value)} /></label> : null}
      {items.length ? <div className="sd-pane cd-tablewrap"><table className="cd-table"><tbody>{items.map((item) => <tr key={item.key || item.id}><td><b>{item.name || item.phone}</b>{item.name ? <small>{item.phone}</small> : null}</td><td>{item.reason}{item.elsewhere && !item.id ? <small> Kaldırmayı ülke geneli yetkili yapabilir.</small> : null}</td><td><small>{[item.by, ago(item.created_at)].filter(Boolean).join(" · ")}</small></td><td className="is-num">{canWrite && item.id ? <button type="button" className={cls.btn} onClick={() => remove(item)}>Çıkar</button> : null}</td></tr>)}</tbody></table></div> : <div className="sd-pane cd-empty"><b>{text ? "Eşleşen numara yok" : "Liste boş"}</b>{text ? null : <p>Görüşmede "Aranmasın" derseniz numara buraya düşer.</p>}</div>}
    </div>
  );
}
