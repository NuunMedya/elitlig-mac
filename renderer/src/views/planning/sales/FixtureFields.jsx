// Maç onayında lig + sezon. Öneri yalnız ilk açılışta doldurur; görevli bir kez
// seçince saat değişse de seçimi kendiliğinden başka lige dönmez. Site ve
// masaüstünde aynıdır.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon, cls } from "../calldesk/kit";
import { fixtureBody, leaguesOf, pickLeague, seasonsOf, slotBody, slotKeyOf, personKey } from "./salesUtils";

const EMPTY = { league_id: "", season_id: "" };

export function useFixture({ call, slot, person }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [value, setValue] = useState(EMPTY);
  const [at, setAt] = useState(0);
  const touched = useRef(false);
  const token = useRef(0);
  const who = personKey(person);
  const slotKey = slot ? slotKeyOf(slot) : "";

  useEffect(() => { touched.current = false; setValue(EMPTY); }, [who]);
  useEffect(() => {
    token.current += 1;
    const mine = token.current;
    setData(null); setError("");
    if (!slotKey || !who) return;
    call("get", "/league-options", { query: { ...slotBody(slot), kind: person.kind, id: person.id } }).then((result) => {
      if (mine !== token.current) return;
      setData(result);
      setValue((old) => {
        const open = (result.items || []).some((item) => String(item.season_id) === old.season_id);
        if (touched.current && (open || !old.season_id)) return old;
        touched.current = false;
        return result.suggested ? { league_id: String(result.suggested.league_id), season_id: String(result.suggested.season_id) } : EMPTY;
      });
    }, (failure) => { if (mine === token.current) setError(failure.message || "Ligler yüklenemedi."); });
  }, [call, slotKey, who, at]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = useCallback((next) => { touched.current = true; setValue(next); }, []);
  const reload = useCallback(() => setAt((count) => count + 1), []);
  const reason = data?.suggested && !touched.current && String(data.suggested.season_id) === value.season_id ? data.suggested.reason : "";
  return useMemo(() => ({ items: data?.items || [], needed: Boolean(data?.needed), loading: Boolean(slotKey) && !data && !error, error, value, choose, reload, reason }), [data, error, slotKey, value, choose, reload, reason]);
}

export function FixtureFields({ fixture, busy, onSave, onCancel }) {
  const { items, value, choose, loading, error, reason, reload } = fixture;
  const seasons = seasonsOf(items, value.league_id);
  const ready = Boolean(value.league_id && value.season_id);
  const none = !loading && !error && !items.length;
  return (
    <>
      <div className="sd-ask__act">
        {error || none ? null : (
          <div className="sd-fixture">
            <select className={`${cls.input} cd-select`} aria-label="Lig" value={value.league_id} disabled={busy || loading} onChange={(event) => choose(pickLeague(items, event.target.value))}><option value="">{loading ? "Ligler yükleniyor…" : "Lig seçin"}</option>{leaguesOf(items).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
            <select className={`${cls.input} cd-select`} aria-label="Sezon" value={value.season_id} disabled={busy || loading || !value.league_id} onChange={(event) => choose({ ...value, season_id: event.target.value })}><option value="">Sezon seçin</option>{seasons.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
          </div>
        )}
        <button type="button" className={cls.primary} disabled={busy || !ready} onClick={() => onSave(fixtureBody(value))}><Icon name="ball" /> Maçı ayarla</button>
        <button type="button" className={cls.btn} onClick={onCancel}>Vazgeç</button>
      </div>
      <small role={error ? "alert" : undefined}>
        {error ? <>{error} <button type="button" className="cd-link" onClick={reload}>Yeniden dene</button> · </> : none ? "Bu ilde açık sezon yok; maç fikstüre eklenmez. " : reason ? `${reason} · ` : ""}
        <button type="button" className="cd-link" disabled={busy} onClick={() => onSave({})}>Şimdilik ligsiz ayarla</button>
      </small>
    </>
  );
}
