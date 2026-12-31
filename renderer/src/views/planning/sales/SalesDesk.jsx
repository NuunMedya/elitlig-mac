// Satış masası: maç pazarlaması yapan görevlinin tek ekranı. Sekmeler: Masa
// (sıra + görüşme + satılacak saatler), Adaylar, Kampanyalar, Pano, Konuşma
// metinleri, Aranmasın. Her şey tek ilin verisiyle çalışır; ülke geneli yetkili
// ili değiştirebilir. Site ve masaüstünde aynıdır.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { cls, store } from "../calldesk/kit";
import { request } from "./salesKit";
import { SalesContext } from "./shared";
import SalesCall, { TodayBar } from "./SalesCall";
import Prospects from "./Prospects";
import Campaigns from "./Campaigns";
import SalesBoard from "./SalesBoard";
import Playbook from "./Playbook";
import DncList from "./DncList";
import "../calldesk/callDesk.css";
import "./sales.css";

const TABS = [["desk", "Masa"], ["prospects", "Adaylar"], ["campaigns", "Kampanyalar"], ["board", "Pano"], ["playbook", "Konuşma metinleri"], ["dnc", "Aranmasın"]];

export default function SalesDesk({ onNotice, onOpenTeam, onOpenSlot, onChanged, teams = [] }) {
  const [tab, setTabState] = useState(() => { const saved = store.get("sales-tab", "desk"); return TABS.some(([key]) => key === saved) ? saved : "desk"; });
  const setTab = (key) => { setTabState(key); store.set("sales-tab", key); };
  const [cityId, setCityState] = useState(() => store.get("sales-city", ""));
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState(null);
  const [focus, setFocus] = useState(null);
  const [campaign, setCampaign] = useState("");
  const [today, setToday] = useState(null);

  const call = useCallback((method, path, options = {}) => request(method, path, { ...options, query: { ...(options.query || {}), city_id: cityId } }), [cityId]);
  const loadMeta = useCallback(async () => {
    try { setMeta(await call("get", "/meta")); setError(null); } catch (failure) { setError(failure); }
  }, [call]);
  useEffect(() => { loadMeta(); }, [loadMeta]);

  const setCity = (value) => { setCityState(value); store.set("sales-city", value); setMeta(null); setFocus(null); setCampaign(""); };
  const context = useMemo(() => ({ call, meta, reloadMeta: loadMeta, notice: (text, kind) => onNotice?.(text, kind), onOpenTeam, onOpenSlot, teams }), [call, meta, loadMeta, onNotice, onOpenTeam, onOpenSlot, teams]);

  if (error && !meta) return <div className="cd-scope cd-empty" role="alert"><b>Satış masası açılamadı</b><p>{error.message}</p>{cityId && error.status && error.status !== 403 ? <button type="button" className={cls.btn} onClick={() => { setCity(""); }}>Ankara'ya dön</button> : <button type="button" className={cls.btn} onClick={loadMeta}>Yeniden dene</button>}</div>;
  if (!meta) return <div className="cd-scope cd-empty"><p className="cd-muted">Satış masası hazırlanıyor…</p></div>;

  const start = (person, campaignId = "") => { setFocus(person ? { ...person, at: Date.now() } : null); setCampaign(campaignId ? String(campaignId) : ""); setTab("desk"); };
  return (
    <SalesContext.Provider value={context}>
      <div className="cd-scope sd">
        <div className="sd-top">
          <div className="sd-tabs" role="tablist" aria-label="Satış masası bölümleri">
            {TABS.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-on" : ""} onClick={() => setTab(key)}>{label}</button>)}
          </div>
          {tab === "desk" ? <TodayBar today={today} /> : null}
          {(meta.cities || []).length > 1 ? <select className={`${cls.input} cd-select`} aria-label="İl" value={String(meta.city.id)} onChange={(event) => setCity(event.target.value)}>{meta.cities.map((city) => <option key={city.id} value={city.id}>{city.name}</option>)}</select> : null}
        </div>
        <div key={meta.city.id} role="tabpanel" aria-label={TABS.find(([key]) => key === tab)[1]}>
          {tab === "desk" ? <SalesCall focus={focus} onFocused={() => setFocus(null)} onToday={setToday} campaign={campaign} onCampaign={setCampaign} onImport={() => setTab("prospects")} onChanged={onChanged} />
            : tab === "prospects" ? <Prospects onCall={(id) => start({ kind: "prospect", id })} />
              : tab === "campaigns" ? <Campaigns onStart={(id) => start(null, id)} />
                : tab === "board" ? <SalesBoard />
                  : tab === "playbook" ? <Playbook />
                    : <DncList />}
        </div>
      </div>
    </SalesContext.Provider>
  );
}
