// Sorumlu seçimi: çağrı merkezini kullanabilen ekip. Talep ayrıntısında
// kullanılır; site ve masaüstünde aynıdır.
import React, { useEffect, useState } from "react";
import { cls, load } from "./kit";
import "./callDesk.css";

export default function StaffSelect({ value, valueName, onChange, disabled = false, label = "Sorumlu" }) {
  const [staff, setStaff] = useState({ items: [], me: null });
  useEffect(() => {
    let off = false;
    load("/call-desk/staff").then((data) => { if (!off) setStaff({ items: data.items || [], me: data.me ?? null }); }).catch(() => {});
    return () => { off = true; };
  }, []);
  return (
    <span className="cd-scope">
      <select className={`${cls.input} cd-select`} aria-label={label} value={value || ""} disabled={disabled} onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null)}>
        <option value="">Sorumlu yok</option>
        {value && !staff.items.some((item) => item.id === value) ? <option value={value}>{valueName || "Atanan kişi"}</option> : null}
        {staff.items.map((item) => <option key={item.id} value={item.id}>{item.name}{item.id === staff.me ? " (ben)" : ""}</option>)}
      </select>
    </span>
  );
}
