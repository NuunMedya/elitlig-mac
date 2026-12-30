// Yayındaki logo ve marka adı (paket değişse de kalır; yalnız bu maça kaydedilir).
import React, { useState } from "react";
import { Icon, useToast } from "../../../components/ui";
import { LOGO_SCALE_MAX, LOGO_SCALE_MIN, normalizeLogoUrl } from "../../../lib/studio/graphics/branding";
import { pickAndUploadImage } from "./graphicsApi";

export default function BrandLogo({ g, live }) {
  const toast = useToast();
  const b = g.brand;
  const d = b.branding;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const setLogo = (url) => { b.update({ logoUrl: url }); setText(""); };
  const upload = async () => {
    setBusy(true);
    const res = await pickAndUploadImage();
    setBusy(false);
    if (res.ok) setLogo(res.url); else if (!res.cancelled) toast(res.error?.message || "Logo yüklenemedi.", { tone: "error" });
  };
  const useUrl = (e) => {
    e.preventDefault();
    const url = normalizeLogoUrl(text);
    if (url) setLogo(url); else toast("Logo adresi http ya da https ile başlamalı.", { tone: "warn" });
  };
  return (
    <div className="gpb">
      <div className="gpb__top">
        <span className="gx-logo__img">{d.logoUrl ? <img src={d.logoUrl} alt="" /> : <span className="mg-muted">ElitLig</span>}</span>
        <div className="gpb__btns">
          <button type="button" className="btn btn--sm" onClick={upload} disabled={busy}><Icon name="upload" size={13} /> {busy ? "Yükleniyor" : "Logo yükle"}</button>
          {d.logoUrl && <button type="button" className="btn btn--sm" onClick={() => setLogo(null)}>ElitLig logosu</button>}
          {live?.logos?.home && <button type="button" className="btn btn--sm" title={live.homeName} onClick={() => setLogo(live.logos.home)}>Ev sahibinin arması</button>}
        </div>
      </div>
      <label className="gpk-field"><span>Marka adı</span><input value={d.brandName || ""} maxLength={40} placeholder="ELİT LİG" onChange={(e) => b.update({ brandName: e.target.value || null })} /></label>
      <label className="gpk-field"><span>Logo boyu %{d.scoreboard.logoScale}</span><input type="range" min={LOGO_SCALE_MIN} max={LOGO_SCALE_MAX} step={5} value={d.scoreboard.logoScale} onChange={(e) => { const v = { logoScale: Number(e.target.value) }; b.update({ scoreboard: v, led: v }); }} /></label>
      <form className="gpb__url" onSubmit={useUrl}><label className="gpk-field"><span>Ya da logo adresi</span><input value={text} placeholder="https://" onChange={(e) => setText(e.target.value)} /></label><button type="submit" className="btn btn--sm" disabled={!text.trim()}>Kullan</button></form>
      {b.dirty && <div className="gpb__save"><button type="button" className="btn btn--sm btn--ghost" disabled={b.saving} onClick={b.revert}>Geri al</button><button type="button" className="btn btn--sm btn--primary" disabled={b.saving} onClick={() => b.save()}>{b.saving ? "Kaydediliyor" : "Logoyu kaydet"}</button></div>}
      {b.error && <p className="mg-error">{b.error}</p>}
    </div>
  );
}
