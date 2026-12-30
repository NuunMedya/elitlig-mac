// Yeni düzen · hazır düzen kartları: ilk açılış sorusu ve Ayarlar › Ekran düzeni.
import React, { useState } from "react";
import { PRESETS } from "./shellModel";

function Mini({ p }) {
  return (
    <span className="sh-mini" aria-hidden="true">
      {p.L.length > 0 && <span style={{ flex: 1 }}>{p.L.map((k) => <u key={k} />)}</span>}
      <span style={{ flex: 3 }}>
        <span className="is-row" style={{ flex: p.band ? 3 : 4 }}>{p.pv && <u className="is-next" />}<u className="is-air" style={{ flex: 2 }} /></span>
        <span className="is-row" style={{ flex: 1 }}><u /><u /><u /></span>
        {p.band && <u style={{ flex: 1 }} />}
      </span>
      {p.R.length > 0 && <span style={{ flex: p.w === "s" ? 0.8 : 1.1 }}>{p.R.map((k) => <u key={k} />)}</span>}
    </span>
  );
}
export function PresetCards({ value, onPick }) {
  return (
    <div className="sh-presets">
      {PRESETS.map((p) => <button key={p.key} type="button" className={value === p.key ? "is-on" : ""} aria-pressed={value === p.key} onClick={() => onPick(p.key)}><Mini p={p} /><b>{p.label}</b><small>{p.hint}</small></button>)}
    </div>
  );
}
export default function Chooser({ tone, onTone, onDone }) {
  const [key, setKey] = useState("tek");
  return (
    <div className="sh-modal is-first">
      <div role="dialog" aria-modal="true" aria-label="Nasıl çalışıyorsun?">
        <h2>Nasıl çalışıyorsun?</h2>
        <p>Ekranını buna göre kuralım. Sahnelerin, kısayol tuşların ve ayarların olduğu gibi duruyor; bu düzeni istediğin an değiştirebilirsin.</p>
        <PresetCards value={key} onPick={setKey} />
        <footer>
          <div className="sh-seg" role="group" aria-label="Görünüm">{[["dark", "Koyu görünüm"], ["light", "Açık görünüm"]].map(([k, l]) => <button key={k} type="button" className={tone === k ? "is-on" : ""} aria-pressed={tone === k} onClick={() => onTone(k)}>{l}</button>)}</div>
          <span className="sh-sp" />
          <button type="button" className="sh-b is-pri" autoFocus onClick={() => onDone(key)}>Bu düzenle başla</button>
        </footer>
      </div>
    </div>
  );
}
