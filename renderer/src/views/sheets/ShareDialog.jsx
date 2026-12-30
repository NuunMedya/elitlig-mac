// Tablolar: paylaşım penceresi (yalnız dosya sahibi).
import React, { useEffect, useState } from "react";
import { Field, Icon, Modal, useResult } from "../../components/ui";
import { get, put } from "../../api";

export default function ShareDialog({ sheetId, initialShares: shares = [], onClose, onSaved }) {
  const result = useResult();
  const [list, setList] = useState(shares.map((s) => ({ user_id: s.user_id, role: s.role, name: s.name, city: s.city })));
  const [q, setQ] = useState("");
  const [candidates, setCandidates] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => get("/api/tools/sheets/share-candidates", { q: q || undefined }).then((res) => res.ok && setCandidates(res.data?.items || [])), 250);
    return () => clearTimeout(t);
  }, [q]);
  const save = async () => {
    setBusy(true);
    const res = await put(`/api/tools/sheets/${sheetId}/shares`, { shares: list.map(({ user_id, role }) => ({ user_id, role })) });
    setBusy(false);
    if (result(res, "Paylaşım güncellendi; kişilere Yapılacaklar kartı gönderildi.")) onSaved(res.data?.item?.shares || res.data?.shares || list);
  };
  return (
    <Modal title="Tabloyu paylaş" onClose={onClose} width={520} footer={<>
      <button type="button" className="btn" onClick={onClose}>Vazgeç</button>
      <button type="button" className="btn btn--primary" disabled={busy} onClick={save}>Kaydet</button>
    </>}>
      <p className="muted small">Yalnız yönetim paneli kullanıcılarıyla paylaşılabilir. Düzenleyiciler aynı anda çalışabilir; değişiklikler birleştirilir.</p>
      <ul className="share-list">
        {list.map((s) => (
          <li key={s.user_id}>
            <span className="avatar">{(s.name || "?")[0]}</span>
            <span><strong>{s.name}</strong><small className="muted">{s.city}</small></span>
            <select className="select-sm" value={s.role} onChange={(e) => setList(list.map((x) => (x.user_id === s.user_id ? { ...x, role: e.target.value } : x)))}><option value="viewer">Görüntüleyebilir</option><option value="editor">Düzenleyebilir</option></select>
            <button type="button" className="icon-btn" onClick={() => setList(list.filter((x) => x.user_id !== s.user_id))} aria-label="Kaldır"><Icon name="x" /></button>
          </li>
        ))}
        {!list.length && <li className="muted">Henüz kimseyle paylaşılmadı.</li>}
      </ul>
      <Field label="Kişi ekle"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ad ya da kullanıcı adı" /></Field>
      <div className="pick-list">
        {candidates.filter((c) => !list.some((s) => s.user_id === c.id)).slice(0, 8).map((c) => (
          <button key={c.id} type="button" onClick={() => setList([...list, { user_id: c.id, role: "viewer", name: c.name, city: c.city }])}>{c.name}<small>{c.city}</small></button>
        ))}
      </div>
    </Modal>
  );
}
