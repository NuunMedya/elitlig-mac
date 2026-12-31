// Sayfa yorumları: konuşma, yanıt, çözüldü. Yalnız sayfaya erişenler görür.
import React, { useCallback, useEffect, useState } from "react";
import { Btn, Ic, Menu, api, useAsk } from "./kit";
import { setPageInfo, usePages } from "./store";

const when = (at) => new Date(at).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const initials = (name) => String(name || "?").split(/\s+/).slice(0, 2).map((w) => w[0]).join("");

function Box({ placeholder, initial = "", onSend, onCancel, autoFocus }) {
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const send = async () => { if (!text.trim() || busy) return; setBusy(true); if (await onSend(text.trim())) setText(""); setBusy(false); };
  return (
    <div className="np-cbox">
      <textarea className="np-input" rows={text.includes("\n") || text.length > 80 ? 3 : 1} value={text} autoFocus={autoFocus} maxLength={4000} placeholder={placeholder} aria-label={placeholder} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } if (e.key === "Escape" && onCancel) { e.stopPropagation(); onCancel(); } }} />
      {(text.trim() || onCancel) && <div className="np-cbox__acts">{onCancel && <Btn small onClick={onCancel}>Vazgeç</Btn>}<Btn small primary disabled={!text.trim() || busy} onClick={send}>Gönder</Btn></div>}
    </div>
  );
}

export default function Comments({ note, count = 0 }) {
  const pages = usePages();
  const ask = useAsk();
  const [items, setItems] = useState(null);
  const [showResolved, setShowResolved] = useState(false);
  const [mode, setMode] = useState(null); // { reply | edit: id }
  const load = useCallback(async () => { try { const d = await api.comments(note.id); setItems(d.items || []); } catch { setItems((x) => x || []); } }, [note.id]);
  useEffect(() => { if (count > 0) load(); else setItems((x) => x || []); }, [note.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const sync = (list) => { setItems(list); setPageInfo(note.id, (d) => ({ ...d, comment_count: list.filter((c) => c.parent_id == null && !c.resolved_at).length })); };
  const list = items || [];
  const run = async (fn) => { try { await fn(); return true; } catch (e) { pages.fail(e); return false; } };
  const add = (body, parentId) => run(async () => { const d = await api.addComment(note.id, { body, parent_id: parentId || undefined }); sync([...list.map((c) => (c.id === parentId ? { ...c, resolved_at: null } : c)), d.item]); setMode(null); });
  const edit = (c, values) => run(async () => { const d = await api.updateComment(note.id, c.id, values); sync(list.map((x) => (x.id === c.id ? { ...x, ...d.item } : x))); setMode(null); });
  const remove = async (c) => { if (await ask(c.parent_id == null && list.some((x) => x.parent_id === c.id) ? "Yorum ve yanıtları silinsin mi?" : "Yorum silinsin mi?")) run(async () => { await api.removeComment(note.id, c.id); sync(list.filter((x) => x.id !== c.id && x.parent_id !== c.id)); }); };
  const threads = list.filter((c) => c.parent_id == null);
  const resolved = threads.filter((c) => c.resolved_at);
  const one = (c) => (
    <div key={c.id} className="np-comment">
      <span className="np-ava" aria-hidden="true">{initials(c.user_name)}</span>
      <div>
        <header><strong>{c.user_name}</strong><small>{when(c.createdAt)}{c.edited ? " · düzenlendi" : ""}</small>
          {c.can_resolve && <button type="button" className="np-ib" onClick={() => edit(c, { resolved: !c.resolved_at })} aria-label={c.resolved_at ? "Yeniden aç" : "Çözüldü olarak işaretle"} title={c.resolved_at ? "Yeniden aç" : "Çözüldü"}><Ic n={c.resolved_at ? "undo" : "check"} /></button>}
          {(c.can_edit || c.can_delete) && <Menu label="Yorum işlemleri" items={[c.can_edit && { label: "Düzenle", icon: "pencil", onSelect: () => setMode({ edit: c.id }) }, c.can_delete && { label: "Sil", icon: "trash", danger: true, onSelect: () => remove(c) }]} />}
        </header>
        {mode?.edit === c.id ? <Box initial={c.body} placeholder="Yorumu düzenle" autoFocus onSend={(body) => edit(c, { body })} onCancel={() => setMode(null)} /> : <p>{c.body}</p>}
      </div>
    </div>
  );
  if (note.deleted_at) return null;
  return (
    <section id={`np-comments-${note.id}`} className="np-comments" aria-label="Yorumlar">
      <h3>Yorumlar {threads.length - resolved.length > 0 && <small>{threads.length - resolved.length}</small>}{resolved.length > 0 && <button type="button" className="np-textbtn" onClick={() => setShowResolved(!showResolved)}>{showResolved ? "Çözülenleri gizle" : `${resolved.length} çözülen`}</button>}</h3>
      {threads.filter((c) => showResolved || !c.resolved_at).map((c) => (
        <div key={c.id} className={`np-thread${c.resolved_at ? " is-resolved" : ""}`}>
          {one(c)}
          <div className="np-replies">{list.filter((x) => x.parent_id === c.id).map(one)}{mode?.reply === c.id ? <Box placeholder="Yanıt yazın" autoFocus onSend={(body) => add(body, c.id)} onCancel={() => setMode(null)} /> : <button type="button" className="np-textbtn" onClick={() => setMode({ reply: c.id })}>Yanıtla</button>}</div>
        </div>
      ))}
      <Box placeholder="Yorum yazın…" onSend={(body) => add(body)} />
    </section>
  );
}
