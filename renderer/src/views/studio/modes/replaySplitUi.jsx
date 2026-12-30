// YAN YANA TEKRAR ve OYUNCU TAKİBİ — deste denetimleri (monitör kaplaması, Tekrar paneli).
//
//   SplitChips     yerleşim çipleri (50/50 · Üst–alt · PiP · 1+2 · 2×2) + kırp / sığdır + etiket + kapat
//   SplitPanes     her pencerenin üstünde (yalnız operatör): açı adı, ±kare kayması, "Ana yap"
//                  (önizleme), odak çerçevesi (yakınlaştırma düğmeleri o pencereye)
//   CellPicker     pencereye dokununca: o pencerede görünecek açı / canlı kamera / boş
//   TrackBar       takip aracı: vurgu biçimi, renk, boyut, isim (kadrodan), Otomatik izle,
//                  Dondur ve göster, Yeni oyuncu, izler
// deck.split / deck.track: useReplayMode (decks.preview | decks.program).
import React, { useEffect, useRef } from "react";
import { Icon } from "../../../components/ui";
import { cellPick } from "../../../lib/studio/replaySplit";
import "./varOverlay.css";
import { SPLIT_LAYOUTS } from "../../../lib/studio/replaySplit";

const SHORT = { ok: "Ok", spot: "Spot", huzme: "Sütun", radar: "Halka", cerceve: "Çerçeve" };
const offText = (n) => (n > 0 ? `+${n}` : String(n || 0));

export function SplitChips({ deck, compact = false, closable = true }) {
  const S = deck?.split;
  if (!S?.available) return null;
  return (
    <span className="rsp-chips" role="group" aria-label="Yan yana tekrar yerleşimi">
      {!compact && <b className="rsp-chips__h">YAN YANA</b>}
      {SPLIT_LAYOUTS.map((l) => (
        <button key={l.key} type="button" className={S.layout === l.key ? "is-on" : ""} onClick={() => S.setLayout(l.key)}
          disabled={!S.active && deck.target !== "preview"} title={`${l.label}${S.active ? "" : " — aynı anın açıları yan yana (önizleme)"}`}>
          <i className={`rsp-ico is-${l.key}`} aria-hidden="true" />{compact ? "" : <span>{l.short}</span>}
        </button>
      ))}
      {S.active && !compact && (
        <>
          <button type="button" className={S.fit === "cover" ? "is-on" : ""} onClick={() => S.setFit(S.fit === "cover" ? "contain" : "cover")} title="Pencereyi doldur (kırp) / tüm kareyi sığdır">{S.fit === "cover" ? "Kırp" : "Sığdır"}</button>
          <button type="button" className={S.labels ? "is-on" : ""} onClick={S.toggleLabels} title="Açı adlarını yayında göster / gizle">Ad</button>
        </>
      )}
      {S.active && closable && <button type="button" className="rsp-chips__x" onClick={S.close} title={deck.target === "program" ? "Yayında tek açıya dön (ana açı sürer)" : "Yan yanayı kapat (tek açı)"}>✕{compact ? "" : " Tek açı"}</button>}
    </span>
  );
}

/** Pencere çubuğu yüksekliği (px) ve kenar payı: avoid hesabı. */
const PANE_BAR_H = 22;
const PANE_BAR_GAP = 4;

/**
 * Pencere çubuğunun yeri: üst satırdaki pencerelerde kaplamanın üst şeridinin altı; alt panelle
 * çakışacaksa gizli (null). avoid: { top, panel, h } px (ölçülmediyse h = 0: CSS varsayılanı).
 */
export function paneBarPlace(rect, avoid) {
  const h = avoid?.h || 0;
  if (!h) return { top: undefined };
  const isTop = rect.y < 0.01;
  const y = isTop ? Math.max(avoid.top || 0, 0) + PANE_BAR_GAP : rect.y * h + PANE_BAR_GAP;
  if (y + PANE_BAR_H > h - (avoid.panel || 0)) return null;
  return { top: isTop ? y - rect.y * h : undefined };
}

/** Hücreye ne gelsin: pozisyonun açıları, canlı kameralar ya da boş (VAR çerçevesindeki seçimle aynı). */
export function CellPicker({ deck, index, onClose }) {
  const S = deck.split;
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const down = (e) => { if (ref.current && !ref.current.contains(e.target)) close.current(); };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); close.current(); } };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("keydown", key, true);
    return () => { window.removeEventListener("pointerdown", down, true); window.removeEventListener("keydown", key, true); };
  }, []);
  const r = S.rects[index];
  const pane = S.panes[index];
  if (!r || !pane) return null;
  const put = (angle) => { S.setCell(pane.cell, angle); onClose(); };
  const item = (angle, label, live) => {
    const at = cellPick(S.panes, angle);
    return <button key={angle} type="button" role="menuitem" className={`${live ? "is-live" : ""} ${at === pane.cell ? "is-on" : ""}`} onClick={() => put(angle)} title={at >= 0 && at !== pane.cell ? "Başka pencerede: ikisi yer değişir" : undefined}>{live ? <i className="vo-live" /> : <Icon name="repeat" size={11} />} {label}</button>;
  };
  return (
    <div className="vo-pickwrap" style={{ left: `${Math.min(66, r.x * 100 + 1)}%`, top: `${Math.min(46, r.y * 100 + 9)}%` }}>
      <div ref={ref} className="vo-pick is-plain" role="menu" aria-label="Bu pencerede ne görünsün?" onPointerDown={(e) => e.stopPropagation()}>
        <h6>Tekrar açıları</h6>
        <div className="vo-pick__g">{S.angles.map((a) => item(a.angle, a.label, false))}</div>
        <h6>Canlı kameralar</h6>
        <div className="vo-pick__g">{S.cameras.map((c) => item(c.angle, c.label, true))}{!S.cameras.length && <small>Canlı kamera yok</small>}</div>
        <div className="vo-pick__g"><button type="button" role="menuitem" className={pane.empty ? "is-on" : ""} onClick={() => put(null)}><Icon name="x" size={11} /> Boş bırak</button></div>
      </div>
    </div>
  );
}

/** Pencere üstü denetimler (DOM; yayına çizilmez). */
export function SplitPanes({ deck, avoid = null, onPick = null }) {
  const S = deck?.split;
  if (!S?.active) return null;
  return (
    <div className="rsp-panes" aria-hidden="false">
      {S.rects.map((r, i) => {
        const p = S.panes[i];
        if (!p || !r) return null;
        const place = paneBarPlace(r, avoid);
        return (
          <div key={p.angle} className={`rsp-pane ${S.focus === i ? "is-focus" : ""} ${r.inset ? "is-inset" : ""} ${r.y < 0.01 ? "is-top" : ""}`} style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }}>
            {place && <span className="rsp-pane__bar" style={place.top != null ? { top: place.top } : undefined} onPointerDown={(e) => e.stopPropagation()}>
              <button type="button" className="rsp-pane__name" onClick={() => { S.setFocus(i); onPick?.(i); }} title="Bu pencerede ne görünsün?">{p.live && <i className="vo-live" />}{p.empty ? "Görüntü seç" : p.label}{!p.ready ? " …" : ""} <Icon name="chevronDown" size={10} /></button>
              {i > 0 && !p.live && !p.empty && (
                <span className="rsp-off" title="Kamera gecikmesi: bu açıyı ana açıya göre kare kare kaydır (30 fps)">
                  <button type="button" onClick={() => S.nudge(i, -1)} aria-label="Bir kare geri">−</button>
                  <b onDoubleClick={() => S.resetOffset(i)}>{offText(p.offsetFrames)}k</b>
                  <button type="button" onClick={() => S.nudge(i, 1)} aria-label="Bir kare ileri">+</button>
                </span>
              )}
              {i > 0 && !p.live && !p.empty && deck.target === "preview" && <button type="button" onClick={() => S.swap(i)} title="Ana açı yap: taşıma, ses ve yükleme bu açıyı izler">Ana</button>}
            </span>}
          </div>
        );
      })}
    </div>
  );
}

/** Takip aracı şeridi. */
export function TrackBar({ deck, compact = false, onClose = null }) {
  const T = deck?.track;
  if (!T) return null;
  const tool = T.tool || {};
  const squad = T.squads ? [...(T.squads.home || []), ...(T.squads.away || [])] : [];
  const busy = T.busy;
  const active = T.tracks.find((x) => x.active) || null;
  return (
    <div className={`rtk ${compact ? "is-compact" : ""}`} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      {onClose
        ? <button type="button" className="rtk__h rtk__close" onClick={onClose} title="Oyuncu takibi aracını kapat (T)">◎ TAKİP ✕</button>
        : <b className="rtk__h">◎ TAKİP</b>}
      {!compact && <span className="rtk__hint">{T.tracks.length ? `${T.tracks.length} iz · ${active ? `${active.keys} anahtar` : "yeni: oyuncuya tıkla"}` : "Durdur (K), oyuncunun gövdesine tıkla · ⌥ tık: anahtarı sil"}</span>}
      <span className="rtk__group" role="group" aria-label="Vurgu biçimi">
        {T.styles.map((s) => <button key={s.key} type="button" className={tool.style === s.key ? "is-on" : ""} onClick={() => T.setTool({ style: s.key })} title={s.label}>{compact ? SHORT[s.key] : s.label}</button>)}
      </span>
      <span className="rtk__colors" role="group" aria-label="Renk">
        {T.colors.map((c) => <button key={c} type="button" className={tool.color === c ? "is-on" : ""} style={{ "--rtk-c": c }} onClick={() => T.setTool({ color: c })} aria-label={`Renk ${c}`} />)}
      </span>
      {!compact && (
        <span className="rtk__size" title="Oyuncu boyu (vurgu ölçüsü ve izleme yaması)">
          <button type="button" onClick={() => T.setTool({ size: Math.max(0.05, Math.round(((tool.size || 0.14) - 0.02) * 100) / 100) })}>−</button>
          <b>{Math.round((tool.size || 0.14) * 100)}</b>
          <button type="button" onClick={() => T.setTool({ size: Math.min(0.45, Math.round(((tool.size || 0.14) + 0.02) * 100) / 100) })}>+</button>
        </span>
      )}
      <input className="rtk__label" list={`rtk-squad-${deck.target}`} value={tool.label ?? ""} placeholder={T.defaultLabel || "İsim (ok için)"}
        onChange={(e) => T.setTool({ label: e.target.value.slice(0, 40) })} aria-label="Oyuncu adı (kadrodan)" />
      {squad.length > 0 && <datalist id={`rtk-squad-${deck.target}`}>{squad.map((p) => <option key={p.id} value={p.number ? `${p.number} ${p.name}` : p.name} />)}</datalist>}
      <button type="button" className={`rtk__fz ${tool.freeze ? "is-on" : ""}`} onClick={() => T.setTool({ freeze: !tool.freeze })} title="Dondur ve göster: tekrar ilk anahtar karede 2 sn durur, vurgu belirir, sonra sürer">❚❚ {compact ? "Dondur" : "Dondur ve göster"}</button>
      {busy
        ? <button type="button" className="rtk__auto is-busy" onClick={T.cancel} title="İptal">İzleniyor {Math.round((busy.p || 0) * 100)}% ✕</button>
        : <button type="button" className="rtk__auto" onClick={T.auto} disabled={!T.tracks.some((x) => x.keys > 0)} title="Otomatik izle: anahtar karelerden ileri / geri şablon eşleme; kaybolduğu yerde anahtarlar arası ara değer">⟳ {compact ? "Otomatik" : "Otomatik izle"}</button>}
      <button type="button" onClick={T.newPlayer} title="Yeni oyuncu: sonraki tık yeni iz başlatır">+ Oyuncu</button>
      {T.tracks.map((x) => (
        <span key={x.id} className={`rtk__trk ${x.active ? "is-on" : ""}`} style={{ "--rtk-c": x.color }}>
          <button type="button" onClick={() => T.select(x.id)} title={`${x.angleLabel} · ${x.keys} anahtar${x.auto.n ? ` · otomatik ${Math.round(x.auto.ratio * 100)}% güvenli` : ""}`}>
            <i />{x.label || x.angleLabel}{x.auto.n ? ` · ${Math.round(x.auto.ratio * 100)}%` : ""}
          </button>
          <button type="button" className="rtk__del" onClick={() => T.remove(x.id)} aria-label="İzi sil">✕</button>
        </span>
      ))}
    </div>
  );
}
