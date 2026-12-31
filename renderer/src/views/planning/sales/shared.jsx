// Satış masası ekranlarının ortak parçaları. Site ve masaüstünde aynıdır.
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { cls } from "../calldesk/kit";

export const SalesContext = createContext(null);
export const useSales = () => useContext(SalesContext);

/** GET kancası: { data, error, reload }. Eski yanıt yenisinin üstüne yazmaz; every: saniye (sekme gizliyken durur). */
export function useLoad(path, query = {}, { every = 0 } = {}) {
  const { call } = useSales();
  const [state, setState] = useState({ data: null, error: "" });
  const token = useRef(0);
  const text = JSON.stringify(query);
  const reload = useCallback(async () => {
    token.current += 1;
    const mine = token.current;
    try { const data = await call("get", path, { query: JSON.parse(text) }); if (mine === token.current) setState({ data, error: "" }); return data; } catch (failure) { if (mine === token.current) setState((old) => ({ data: old.data, error: failure.message })); return null; }
  }, [call, path, text]);
  useEffect(() => { reload(); return () => { token.current += 1; }; }, [reload]);
  useEffect(() => {
    if (!every) return undefined;
    const timer = window.setInterval(() => { if (!document.hidden) reload(); }, every * 1000);
    return () => window.clearInterval(timer);
  }, [every, reload]);
  const set = useCallback((data) => { token.current += 1; setState({ data, error: "" }); }, []);
  return { ...state, reload, set };
}

export const Failed = ({ text, onRetry }) => <div className="cd-empty" role="alert"><b>Yüklenemedi</b><p>{text}</p><button type="button" className={cls.btn} onClick={onRetry}>Yeniden dene</button></div>;
export const Loading = ({ children = "Yükleniyor…" }) => <p className="cd-muted cd-pad">{children}</p>;
export const Field = ({ label, hint, children, wide = false }) => <label className={wide ? "is-wide" : undefined}><span>{label}</span>{children}{hint ? <small>{hint}</small> : null}</label>;
export const Chips = ({ items, value, onChange, label, multi = false }) => (
  <div className="cd-chips" role="group" aria-label={label}>
    {items.map(([key, text, count]) => { const on = multi ? value.includes(key) : value === key; return <button key={String(key)} type="button" className={`cd-chip${on ? " is-on" : ""}`} aria-pressed={on} onClick={() => onChange(multi ? (on ? value.filter((item) => item !== key) : [...value, key]) : key)}>{text}{count !== undefined ? <b>{count}</b> : null}</button>; })}
  </div>
);
