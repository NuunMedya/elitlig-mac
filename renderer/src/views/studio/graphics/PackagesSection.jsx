// Yayın grafikleri · GRAFİK PAKETİ (Ayarlar › Grafik paketi): yayının bütün görünümü tek yerde.
//
// Paket seçimi skorbordun üç hâlini, gol ve kart bildirimlerini, altyazıyı, röportaj bandını,
// maç öncesi / devre arası / maç sonu ekranlarını, geçişi, VAR'ı, kapağı ve LED ekranını birlikte
// değiştirir. Altında paketten bağımsız kalanlar: skorbordun yeri, bildirimlerin boyu, logo.
// Model: lib/studio/graphics/packages.js · uygulama: usePackageControl · örnekler: previews.js
import React, { useMemo, useRef, useState } from "react";
import { Icon, Modal, useConfirm } from "../../../components/ui";
import { THEMES } from "../../../lib/studio/graphics";
import {
  MAX_CUSTOM_PACKAGES, PACKAGE_COVER_TEMPLATES, PACKAGE_ELEMENTS, PACKAGE_FONTS, PACKAGE_TRANSITIONS, PACKAGE_VAR_THEMES,
  SPONSOR_TONES, duplicatePackage, exportPackagesJson, materializePackage, mergePackage, packageFromBranding,
  packageSummary, packageSwatches, parsePackagesImport, removePackage, upsertPackage, validatePackageName, withLeagueDefault,
} from "../../../lib/studio/graphics/packages";
import { INTERVIEW_STYLES } from "../../../lib/studio/graphics/drawInterview";
import { TRANSITION_KINDS } from "../../../lib/studio/transitions";
import { VAR_THEMES } from "../../../lib/studio/varThemes";
import { COVER_TEMPLATES } from "../../../lib/studio/cover/model";
import AirThumb from "./AirThumb";
import BrandLogo from "./BrandLogo";
import NoticeControls, { Pick } from "./NoticeControls";
import SceneVisibility from "./SceneVisibility";
import { PREVIEW_KINDS, previewOf } from "./previews";
import { teamColorsFor } from "./usePackageControl";
import "./packages.css";

export const PackageSwatches = ({ pkg }) => <span className="gpk-sw" aria-hidden="true">{packageSwatches(pkg).map((c, i) => <i key={i} style={{ background: c }} />)}</span>;

/* ------------------------------ dosya yardımcıları ------------------------------ */

async function downloadJson(name, text) {
  const save = window.elitlig?.files?.save;
  if (save) {
    const r = await save(name, text, [{ name: "Grafik paketi", extensions: ["json"] }]);
    return r?.ok ? { ok: true } : { ok: false, canceled: true };
  }
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return { ok: true };
}
const fileSafe = (s) => String(s || "paket").toLocaleLowerCase("tr-TR").replace(/[çğıöşü]/g, (c) => ({ ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" }[c])).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "paket";

/* ------------------------------ düzenleyici ------------------------------ */

function Color({ label, value, onChange, allowEmpty = false }) {
  return (
    <label className="gpk-color">
      <span>{label}</span>
      <span className="gpk-color__in">
        <input type="color" value={value || "#000000"} onChange={(e) => onChange(e.target.value)} aria-label={label} />
        <code>{value || "—"}</code>
        {allowEmpty && value && <button type="button" className="icon-btn icon-btn--xs" onClick={() => onChange(null)} title="Paketten al"><Icon name="x" size={11} /></button>}
      </span>
    </label>
  );
}

function Select({ label, value, onChange, options }) {
  return (
    <label className="gpk-field"><span>{label}</span>
      <select value={value ?? ""} onChange={(e) => onChange(e.target.value)}>{options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select>
    </label>
  );
}

const TR_OPTS = PACKAGE_TRANSITIONS.map((k) => ({ key: k, label: TRANSITION_KINDS.find((t) => t.key === k)?.label || k }));
const VAR_OPTS = PACKAGE_VAR_THEMES.map((k) => ({ key: k, label: VAR_THEMES.find((t) => t.key === k)?.label || k }));
const COVER_OPTS = PACKAGE_COVER_TEMPLATES.map((k) => ({ key: k, label: COVER_TEMPLATES.find((t) => t.key === k)?.label || k }));
const FONT_OPTS = PACKAGE_FONTS.map((f) => ({ key: f.key, label: f.label }));

export function PackageEditor({ pkg, list, baseSnapshot, teams, onSave, onClose }) {
  const [draft, setDraft] = useState(pkg);
  const [element, setElement] = useState("scorebug");
  const set = (patch) => setDraft((d) => mergePackage(d, patch));
  const problem = validatePackageName(draft.name, list, pkg.id);
  const c = draft.colors;
  const ov = draft.overrides[element] || null;
  return (
    <Modal title={`${pkg.name} paketini düzenle`} onClose={onClose} width={1040} className="st-modal gpk-modal"
      footer={(
        <>
          {problem && <span className="gpk-warn"><Icon name="alert" size={13} /> {problem}</span>}
          <button type="button" className="btn btn--ghost" onClick={onClose}>Vazgeç</button>
          <button type="button" className="btn" disabled={Boolean(problem)} onClick={() => onSave(draft, { apply: false })}>Kaydet</button>
          <button type="button" className="btn btn--primary" disabled={Boolean(problem)} onClick={() => onSave(draft, { apply: true })}><Icon name="check" size={13} /> Kaydet ve uygula</button>
        </>
      )}>
      <div className="gpk-edit">
        <div className="gpk-edit__form">
          <fieldset className="gpk-box">
            <legend>Ad</legend>
            <label className="gpk-field"><span>Paket adı</span><input value={draft.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} /></label>
            <label className="gpk-field"><span>Açıklama</span><input value={draft.desc} maxLength={160} onChange={(e) => set({ desc: e.target.value })} /></label>
          </fieldset>
          <fieldset className="gpk-box">
            <legend>Palet {draft.auto === "teams" && <em className="gpk-tag">takım renklerinden</em>}</legend>
            {draft.auto === "teams"
              ? <p className="gpk-muted">Zemin, aksan ve takım renkleri uygulama anında iki takımın armasından üretilir. Elle renk vermek için “Takım renklerinden üretme”yi kapat.</p>
              : null}
            <div className="gpk-grid">
              <Color label="Zemin" value={c.base} onChange={(v) => set({ colors: { base: v } })} />
              <Color label="Aksan" value={c.accent} onChange={(v) => set({ colors: { accent: v } })} />
              <Color label="Yazı" value={c.text} onChange={(v) => set({ colors: { text: v } })} />
              <Color label="Ev sahibi" value={c.home} allowEmpty onChange={(v) => set({ colors: { home: v } })} />
              <Color label="Deplasman" value={c.away} allowEmpty onChange={(v) => set({ colors: { away: v } })} />
            </div>
            <label className="gpk-check"><input type="checkbox" checked={c.light} onChange={(e) => set({ colors: { light: e.target.checked, text: e.target.checked ? "#111827" : "#ffffff" } })} /> Açık (beyaz) görünüm <small>skorbord ve ekranlar beyaz zeminli</small></label>
            {draft.auto === "teams" && <label className="gpk-check"><input type="checkbox" checked onChange={() => set({ auto: null })} /> Takım renklerinden üret</label>}
          </fieldset>
          <fieldset className="gpk-box">
            <legend>Yazı ve biçim</legend>
            <div className="gpk-grid">
              <Select label="Biçim" value={draft.skin} onChange={(v) => set({ skin: v })} options={THEMES} />
              <Select label="Yazı tipi" value={draft.font} onChange={(v) => set({ font: v })} options={FONT_OPTS} />
              <label className="gpk-field"><span>Yazı boyutu · %{draft.fontScale}</span><input type="range" min={80} max={130} value={draft.fontScale} onChange={(e) => set({ fontScale: Number(e.target.value) })} /></label>
              <label className="gpk-field"><span>Köşe yuvarlaklığı · ×{draft.radius.toFixed(2)}</span><input type="range" min={0} max={2} step={0.05} value={draft.radius} onChange={(e) => set({ radius: Number(e.target.value) })} /></label>
              <Select label="Logo" value={draft.logoPosition} onChange={(v) => set({ logoPosition: v })} options={[{ key: "medal", label: "Ortada (madalya)" }, { key: "left", label: "Solda" }, { key: "off", label: "Gizli" }]} />
            </div>
          </fieldset>
          <fieldset className="gpk-box">
            <legend>Öğeler</legend>
            <div className="gpk-grid">
              <Select label="Röportaj bandı" value={draft.interview.style} onChange={(v) => set({ interview: { style: v } })} options={INTERVIEW_STYLES} />
              <Select label="Sponsor şeridi" value={draft.sponsor.tone} onChange={(v) => set({ sponsor: { tone: v } })} options={SPONSOR_TONES} />
              <Select label="Geçiş / stinger" value={draft.transition.kind} onChange={(v) => set({ transition: { kind: v } })} options={TR_OPTS} />
              <Select label="VAR teması" value={draft.var.theme} onChange={(v) => set({ var: { theme: v } })} options={VAR_OPTS} />
              <Select label="YouTube kapağı" value={draft.cover.template} onChange={(v) => set({ cover: { template: v } })} options={COVER_OPTS} />
              <Select label="Kapak rengi" value={draft.cover.accentMode} onChange={(v) => set({ cover: { accentMode: v } })} options={[{ key: "team", label: "Takım renkleri" }, { key: "brand", label: "Marka teması" }, { key: "custom", label: "Özel renk" }]} />
              {draft.cover.accentMode === "custom" && <Color label="Kapak özel rengi" value={draft.cover.color || c.accent} onChange={(v) => set({ cover: { color: v } })} />}
            </div>
            <div className="gpk-grid">
              <Color label="Stinger · koyu" value={draft.transition.primary} allowEmpty onChange={(v) => set({ transition: { primary: v } })} />
              <Color label="Stinger · orta" value={draft.transition.secondary} allowEmpty onChange={(v) => set({ transition: { secondary: v } })} />
              <Color label="Stinger · parlak" value={draft.transition.accent} allowEmpty onChange={(v) => set({ transition: { accent: v } })} />
              <Color label="LED · zemin" value={draft.led.base} allowEmpty onChange={(v) => set({ led: { base: v } })} />
              <Color label="LED · aksan" value={draft.led.accent} allowEmpty onChange={(v) => set({ led: { accent: v } })} />
            </div>
          </fieldset>
          <fieldset className="gpk-box">
            <legend>Öğe başına renk</legend>
            <div className="st-seg st-seg--wrap gpk-seg">
              {PACKAGE_ELEMENTS.map((e) => <button key={e.key} type="button" className={element === e.key ? "is-on" : ""} onClick={() => setElement(e.key)}>{e.label.split(" · ")[0]}{draft.overrides[e.key] ? " •" : ""}</button>)}
            </div>
            <label className="gpk-check"><input type="checkbox" checked={Boolean(ov)} onChange={(e) => set({ overrides: { [element]: e.target.checked ? { base: c.base, accent: c.accent, text: c.text, light: c.light } : null } })} /> {PACKAGE_ELEMENTS.find((e) => e.key === element)?.label}: ayrı renk kullan</label>
            {ov && (
              <div className="gpk-grid">
                <Color label="Zemin" value={ov.base || c.base} onChange={(v) => set({ overrides: { [element]: { base: v } } })} />
                <Color label="Aksan" value={ov.accent || c.accent} onChange={(v) => set({ overrides: { [element]: { accent: v } } })} />
                <Color label="Yazı" value={ov.text || c.text} onChange={(v) => set({ overrides: { [element]: { text: v } } })} />
                <label className="gpk-check"><input type="checkbox" checked={ov.light === null ? c.light : ov.light} onChange={(e) => set({ overrides: { [element]: { light: e.target.checked, text: e.target.checked ? "#111827" : "#ffffff" } } })} /> Açık zemin</label>
              </div>
            )}
          </fieldset>
        </div>
        <div className="gpk-edit__side">
          <div className="gpk-shots">{["scoreboard", "goal", "bottomboard", "interview", "halftime", "led"].map((k) => <PkgThumb key={k} base={baseSnapshot} pkg={draft} teams={teams} kind={k} width={190} />)}</div>
          <ul className="gpk-sum">{packageSummary(draft).map((r) => <li key={r.key}><span>{r.label}</span><b>{r.value}</b></li>)}</ul>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------ bölüm ------------------------------ */

function PkgThumb({ base, pkg, teams, kind, width = 300 }) {
  const t = useMemo(() => previewOf(base, pkg, kind, { teams }), [base, pkg, kind, teams?.home, teams?.away]); // eslint-disable-line react-hooks/exhaustive-deps
  return <AirThumb snapshot={t.snapshot} area={t.area} led={t.led} width={width} />;
}

const SCOPES = (league) => [["match", "Yalnız bu maç"], ...(league ? [["league", "Bu ligin maçları"]] : []), ["all", "Bütün maçlar"]];
const PLACES = [["scoreboard", "Üst çubuk"], ["scoreboardv2", "Üst liste"], ["bottomboard", "Alt orta"]];
const scopeText = (pk) => (pk.scope === "all" ? "Yeni açtığın maçlar da bu paketle başlar." : pk.scope === "league" && pk.league ? `${pk.league.label} maçları bu paketle başlar.` : "Diğer maçların görünümü değişmez.");

/** Eski ön ayarlar (sitede saklanan renk kayıtları) → paket. */
function OldPresets({ g, list, onConvert }) {
  if (!g?.presets?.length) return null;
  return (
    <div className="gpk-old">
      <p className="gpk-muted">Önceki sürümde kaydettiğin renkler. Pakete çevirince yukarıdaki listede görünür.</p>
      {g.presets.map((p) => <div key={p.id} className="gpk-old__row"><b>{p.name}</b><button type="button" className="btn btn--sm" onClick={() => onConvert(packageFromBranding(p.name, p.branding, { list, skin: g.package?.skin }))}>Pakete çevir</button></div>)}
    </div>
  );
}

export default function PackagesSection({ pk, g, live, scenes = [], toast }) {
  const confirm = useConfirm();
  const ask = (opts) => (confirm ? confirm(opts) : Promise.resolve(window.confirm(opts.message)));
  const fileRef = useRef(null);
  const [editing, setEditing] = useState(null);
  const [kind, setKind] = useState("scoreboard");
  if (!pk) return <p className="st-hint">Grafik paketleri yüklenemedi.</p>;
  const { store, setStore, list, activeId, pending } = pk;
  const base = g?.baseSnapshot || null;
  const teams = teamColorsFor(g, live);
  const hasMatch = Boolean(g?.matchId);

  const add = (p) => {
    if (store.custom.length >= MAX_CUSTOM_PACKAGES) { toast?.(`En çok ${MAX_CUSTOM_PACKAGES} özel paket saklanır.`, { tone: "warn" }); return false; }
    setStore((s) => upsertPackage(s, p));
    toast?.(`“${p.name}” listeye eklendi.`, { tone: "success", timeout: 2000 });
    return true;
  };
  // Takım paketinin kopyası o anki takım renklerini taşır (elle düzenlenebilir).
  const duplicate = (p) => { const copy = duplicatePackage(materializePackage(p, { teams }), list); if (add(copy)) setEditing(copy); };
  const remove = async (p) => {
    if (!(await ask({ title: "Paket silinsin mi?", message: `“${p.name}” bu bilgisayardan silinir. Bu paketi kullanan maçlar kendi renklerine döner.`, confirmLabel: "Sil", danger: true }))) return;
    setStore((s) => removePackage(s, p.id));
  };
  const exportOne = async (p) => { const r = await downloadJson(`grafik-paketi-${fileSafe(p.name)}.json`, exportPackagesJson([p])); if (r.ok) toast?.("Paket dosyaya kaydedildi.", { tone: "success" }); };
  const importText = (text) => {
    const r = parsePackagesImport(text, list);
    if (!r.ok) { toast?.(r.error, { tone: "error", timeout: 5000 }); return; }
    setStore((s) => r.packages.reduce((acc, p) => upsertPackage(acc, p), s));
    toast?.(`${r.packages.length} paket eklendi${r.skipped ? `, ${r.skipped} geçersiz paket atlandı` : ""}.`, { tone: "success" });
  };
  const save = (draft, { apply }) => {
    setStore((s) => upsertPackage(s, draft));
    setEditing(null);
    if (apply || draft.id === activeId) pk.apply(draft.id, { mode: apply ? null : "fade", quiet: !apply });
    toast?.(`“${draft.name}” kaydedildi.`, { tone: "success", timeout: 2000 });
  };
  const otherDefaults = Object.entries(store.leagueDefaults).filter(([k]) => k !== pk.league?.key);

  return (
    <div className="gpk">
      <header className="gpk-top">
        <div>
          <h4>{pk.active ? pk.active.name : "Paket seçilmedi"}</h4>
          <p className="gpk-muted">{!hasMatch ? "Paketi yayına vermek için önce maç seç. Örnekler hazır bir maçla gösteriliyor." : pk.active ? scopeText(pk) : "Bu maç sitedeki renklerini kullanıyor. Aşağıdan bir paket seç."}</p>
          {pending && <p className="gpk-wait">Sonraki geçişte: {list.find((p) => p.id === pending.id)?.name || "paket"} <button type="button" className="btn btn--xs" onClick={pk.cancelPending}>Vazgeç</button></p>}
        </div>
        <div className="gpn">
          <Pick label="Seçim nerede geçerli" value={pk.scope === "league" && !pk.league ? "match" : pk.scope} options={SCOPES(pk.league)} onChange={pk.setScope} />
          <Pick label="Ne zaman değişsin" value={store.applyMode} options={[["fade", "Hemen"], ["next", "Sonraki geçişte"]]} onChange={(k) => setStore((s) => ({ ...s, applyMode: k }))} />
        </div>
      </header>

      <div className="gpk-kinds" role="tablist" aria-label="Örneklerde gösterilen ekran">
        {PREVIEW_KINDS.map((k) => <button key={k.key} type="button" role="tab" aria-selected={kind === k.key} className={kind === k.key ? "is-on" : ""} onClick={() => setKind(k.key)}>{k.label}</button>)}
      </div>

      <div className="gpk-gallery">
        {list.map((p) => {
          const on = p.id === activeId;
          return (
            <article key={p.id} className={`gpk-card ${on ? "is-on" : ""}`} data-pkg={p.id}>
              <button type="button" className="gpk-card__pick" aria-pressed={on} disabled={!hasMatch} title={hasMatch ? `${p.name} paketini kullan` : "Önce maç seç"} onClick={() => pk.apply(p.id)}>
                <PkgThumb base={base} pkg={p} teams={teams} kind={kind} />
                <strong>{p.name}</strong>
                <small>{p.desc || "Senin paketin"}</small>
              </button>
              <footer>
                {on ? <b className="gpk-on">Kullanılıyor</b> : pending?.id === p.id ? <b className="gpk-on is-wait">Geçişi bekliyor</b> : <PackageSwatches pkg={p} />}
                <span className="gpk-sp" />
                {!p.builtin && <button type="button" className="icon-btn icon-btn--xs" onClick={() => exportOne(p)} aria-label={`${p.name}: dosyaya kaydet`} title="Dosyaya kaydet"><Icon name="download" size={13} /></button>}
                {!p.builtin && <button type="button" className="icon-btn icon-btn--xs" onClick={() => remove(p)} aria-label={`${p.name}: sil`} title="Sil"><Icon name="trash" size={13} /></button>}
                <button type="button" className="icon-btn icon-btn--xs" onClick={() => (p.builtin ? duplicate(p) : setEditing(p))} aria-label={`${p.name}: ${p.builtin ? "kopyasını düzenle" : "düzenle"}`} title={p.builtin ? "Kopyasını oluştur ve düzenle" : "Düzenle"}><Icon name="pencil" size={13} /></button>
              </footer>
            </article>
          );
        })}
      </div>

      {hasMatch && (
        <div className="gpk-cols">
          <section className="gpk-sec">
            <h5>Gol ve kart bildirimleri</h5>
            <NoticeControls g={g} width={420} />
          </section>
          <section className="gpk-sec">
            <h5>Skorbordun yeri</h5>
            <div className="gpk-places" role="radiogroup" aria-label="Skorbordun yeri">
              {PLACES.map(([k, l]) => (
                <button key={k} type="button" role="radio" aria-checked={g.scorebugVariant === k} className={g.scorebugVariant === k ? "is-on" : ""} onClick={() => g.setScorebugVariant(k)}>
                  <PkgThumb base={base} pkg={g.package} teams={teams} kind={k} width={200} /><span>{l}</span>
                </button>
              ))}
            </div>
            <SceneVisibility g={g} kind="scorebug" scenes={scenes} title="Hangi sahnelerde görünsün" />
          </section>
          <section className="gpk-sec">
            <h5>Logo ve marka adı</h5>
            <BrandLogo g={g} live={live} />
          </section>
        </div>
      )}

      <details className="gpk-more">
        <summary>Diğer</summary>
        <div className="gpk-more__in">
          <label className="gpk-check"><input type="checkbox" checked={store.writeWeb !== false} onChange={(e) => setStore((s) => ({ ...s, writeWeb: e.target.checked }))} /> Paketin renklerini web sitesindeki yayın ekranlarına da uygula</label>
          {g && <label className="gpk-check"><input type="checkbox" checked={g.syncWeb} onChange={(e) => g.setSyncWeb(e.target.checked)} /> Web sitesindeki skorbord da aynı anda değişsin</label>}
          <div className="gpb__btns">
            <button type="button" className="btn btn--sm" onClick={() => fileRef.current?.click()}><Icon name="upload" size={13} /> Dosyadan paket ekle</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) importText(await f.text()); }} />
          </div>
          {otherDefaults.map(([k, v]) => <div key={k} className="gpk-old__row"><span>{v.label || k} maçları: <b>{list.find((p) => p.id === v.id)?.name || "silinmiş paket"}</b></span><button type="button" className="btn btn--sm" onClick={() => setStore((s) => withLeagueDefault(s, { key: k }, null))}>Kaldır</button></div>)}
          <OldPresets g={g} list={list} onConvert={add} />
        </div>
      </details>
      {editing && <PackageEditor pkg={editing} list={list} baseSnapshot={base} teams={teams} onSave={save} onClose={() => setEditing(null)} />}
    </div>
  );
}
