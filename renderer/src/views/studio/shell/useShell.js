// Yeni düzenin durumu: kayıt (studio.shell.v1), düzenleme kipi, geri al, geçici açılan panel.
import { useCallback, useEffect, useRef, useState } from "react";
import { applyPreset, loadShell, normalizeShell, saveShell, sideOf } from "./shellModel";

const store = () => { try { return window.localStorage; } catch { return null; } };

export function useShell(kind = null) {
  const [shell, setRaw] = useState(() => loadShell(store(), kind));
  const [editing, setEditing] = useState(false);
  const [peek, setPeek] = useState(null); // sağda geçici açılan panel
  const [undoCount, setUndoCount] = useState(0);
  const undoRef = useRef([]);
  const cur = useRef(shell);
  const colsHidden = useRef(false); // Shell yazar: Hazırlık ekranında yan sütunlar çizilmez
  cur.current = shell;
  // Uygulama kapanırken kayıp olmasın: her değişiklik hemen yazılır (küçük kayıt).
  const commit = useCallback((next) => { cur.current = next; setRaw(next); saveShell(store(), next); }, []);
  const update = useCallback((fn) => {
    const next = normalizeShell(fn(cur.current));
    if (JSON.stringify(next) === JSON.stringify(cur.current)) return;
    undoRef.current = [...undoRef.current.slice(-29), cur.current];
    setUndoCount(undoRef.current.length);
    commit(next);
  }, [commit]);
  const undo = useCallback(() => {
    const prev = undoRef.current.pop();
    setUndoCount(undoRef.current.length);
    if (prev) commit(prev);
  }, [commit]);
  /** Panel düğmesi: sabitse dokunma (zaten ekranda), değilse sağda geçici aç / kapat. */
  const openPanel = useCallback((key, { toggle = false } = {}) => {
    // Sabit: üstündeki geçici panel kapanır, kendisi görünür. Hazırlıkta yanlar gizlidir: sağda geçici açılır.
    if (sideOf(cur.current, key) && !colsHidden.current) { setPeek(null); return; }
    setPeek((p) => (toggle && p === key ? null : key));
  }, []);
  const reload = useCallback(() => { undoRef.current = []; setUndoCount(0); setRaw(loadShell(store(), kind)); }, [kind]);
  useEffect(() => { if (editing) setPeek(null); else { undoRef.current = []; setUndoCount(0); } }, [editing]);
  return { shell, update, undo, canUndo: undoCount > 0, editing, setEditing, peek, setPeek, openPanel, colsHidden, reload, choose: (k) => update((s) => applyPreset(s, k)) };
}
