// Yeni düzen · panellerin ortak parçaları: anahtar, seçim grubu, geniş düğme.
import React from "react";

export function Switch({ label, note, on, onChange, disabled, title }) {
  return (
    <button type="button" role="switch" aria-checked={Boolean(on)} className={`sh-sw ${on ? "is-on" : ""}`} disabled={disabled} title={title} onClick={() => onChange(!on)}>
      <span>{label}{note && <small>{note}</small>}</span><i />
    </button>
  );
}
export const Seg = ({ value, options, onChange, label }) => (
  <div className="sh-seg" role="group" aria-label={label}>{options.map(([k, l]) => <button key={k} type="button" className={value === k ? "is-on" : ""} aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}</div>
);
export const Wide = ({ children, ...p }) => <button type="button" className="sh-b is-wide" {...p}>{children}</button>;

