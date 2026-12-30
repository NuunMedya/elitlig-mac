// Tablolar: ekleme ve veri pencereleri — İşlev ekle, Adlar, Grafik, Özet tablo,
// Metni sütunlara böl, Yinelenenleri kaldır, Özel yapıştır, Bağlantı, Not,
// Sürüm geçmişi, Yazdır; ayrıca hücrenin üzerinde beliren not / bağlantı kartı.
import React, { useEffect, useMemo, useState } from "react";
import { Field, Modal, canPdf, relativeTime, sheetApi, useConfirm } from "./kit";
import {
  CHART_TYPES, FUNCTION_INFO, PIVOT_FNS, PIVOT_GROUPS, addr, blankSheet, buildPivot, chartBlocks, chartData, colName, createBookEvaluator, formatValue, guessSeparator,
  isValidName, parseRange, pivotFieldValues, pivotSource, signatureParts, splitText, styleAt, usedBounds, valueLabel,
} from "./lib";
import { ChartView } from "./SheetChart";
import { SIcon } from "./sheetUi";

const low = (t) => String(t).toLocaleLowerCase("tr-TR");
const Footer = ({ onClose, onOk, ok = "Tamam", disabled, left = null }) => (<>
  {left}<span className="sx-spacer" />
  <button type="button" className="sx-b" onClick={onClose}>Vazgeç</button>
  <button type="button" className="sx-b sx-b--primary" onClick={onOk} disabled={disabled}>{ok}</button>
</>);

/* ---------------------------------- İşlev ekle ---------------------------------- */

const RECENT_FN = "sheets.recentFns";
const recentFns = () => { try { return JSON.parse(localStorage.getItem(RECENT_FN) || "[]"); } catch { return []; } };
export function FunctionDialog({ onPick, onClose }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(() => (recentFns().length ? "Son kullanılan" : "Tümü"));
  const cats = useMemo(() => [...(recentFns().length ? ["Son kullanılan"] : []), "Tümü", ...new Set(FUNCTION_INFO.map((f) => f.cat))], []);
  const list = useMemo(() => {
    const words = low(q).trim();
    if (words) {
      const score = (f) => (low(f.tr).startsWith(words) || low(f.en).startsWith(words) ? 0 : low(f.tr).includes(words) || low(f.en).includes(words) ? 1 : low(f.desc).includes(words) ? 2 : 9);
      return FUNCTION_INFO.map((f) => [score(f), f]).filter(([n]) => n < 9).sort((a, b) => a[0] - b[0] || a[1].tr.localeCompare(b[1].tr, "tr")).map(([, f]) => f);
    }
    if (cat === "Son kullanılan") return recentFns().map((n) => FUNCTION_INFO.find((f) => f.tr === n)).filter(Boolean);
    return FUNCTION_INFO.filter((f) => cat === "Tümü" || f.cat === cat).sort((a, b) => a.tr.localeCompare(b.tr, "tr"));
  }, [q, cat]);
  const [sel, setSel] = useState(0);
  useEffect(() => setSel(0), [q, cat]);
  const fn = list[sel];
  const pick = (f) => {
    if (!f) return;
    try { localStorage.setItem(RECENT_FN, JSON.stringify([f.tr, ...recentFns().filter((n) => n !== f.tr)].slice(0, 10))); } catch { /* yoksay */ }
    onPick(f.tr);
  };
  const onKey = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setSel((i) => Math.max(0, Math.min(list.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))); }
    if (e.key === "Enter") { e.preventDefault(); pick(fn); }
  };
  return (
    <Modal className="sx-dialog" title="İşlev ekle" onClose={onClose} width={680} footer={<Footer onClose={onClose} onOk={() => pick(fn)} ok="Ekle" disabled={!fn} />}>
      <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Ne yapmak istiyorsunuz? (topla, en büyük, SUMIF…)" aria-label="İşlev ara" autoFocus spellCheck={false} />
      <div className="sx-fns">
        <select className="sx-fns__catsel" value={cat} onChange={(e) => { setCat(e.target.value); setQ(""); }} aria-label="Kategori">{cats.map((c) => <option key={c}>{c}</option>)}</select>
        <ul className="sx-fns__cats">{cats.map((c) => <li key={c}><button type="button" className={cat === c && !q ? "is-active" : ""} onClick={() => { setCat(c); setQ(""); }}>{c}</button></li>)}</ul>
        <ul className="sx-fns__list" role="listbox" aria-label="İşlevler">
          {list.map((f, i) => <li key={f.en}><button type="button" role="option" aria-selected={i === sel} ref={i === sel ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined} className={i === sel ? "is-active" : ""} onClick={() => setSel(i)} onDoubleClick={() => pick(f)}><b>{f.tr}</b><small>{f.en}</small></button></li>)}
          {!list.length && <li className="sx-muted">Sonuç yok</li>}
        </ul>
      </div>
      {fn && <div className="sx-fns__info"><code>{signatureParts(fn, -1).map((p) => p.text).join("")}</code><p>{fn.desc}</p></div>}
    </Modal>
  );
}

/* ------------------------------------- Adlar ------------------------------------- */

export function NamesDialog({ names, defaultRef, readOnly, onSave, onRemove, onGo, onClose }) {
  const [edit, setEdit] = useState(names.length || readOnly ? null : { name: "", ref: defaultRef, from: null });
  const [error, setError] = useState("");
  const confirm = useConfirm();
  const save = () => {
    const name = edit.name.trim();
    if (!isValidName(name)) { setError("Ad harfle başlamalı; boşluk içeremez ve hücre adına (A1) benzememeli."); return; }
    if (names.some((n) => low(n.name) === low(name) && n.name !== edit.from)) { setError("Bu ad zaten kullanılıyor."); return; }
    const res = onSave({ name, ref: edit.ref.trim().replace(/^=/, "") }, edit.from);
    if (res) { setError(res); return; }
    setEdit(null);
    setError("");
  };
  return (
    <Modal className="sx-dialog" title="Adlar" onClose={onClose} width={520} footer={edit
      ? <Footer onClose={() => (names.length ? setEdit(null) : onClose())} onOk={save} ok="Kaydet" disabled={!edit.name.trim() || !edit.ref.trim()} />
      : <><span className="sx-spacer" />{!readOnly && <button type="button" className="sx-b sx-b--primary" onClick={() => { setError(""); setEdit({ name: "", ref: defaultRef, from: null }); }}><SIcon name="plus" /> Yeni ad</button>}</>}>
      {edit ? (<>
        <Field label="Ad"><input value={edit.name} maxLength={60} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="ör. Aidatlar" autoFocus spellCheck={false} onKeyDown={(e) => { if (e.key === "Enter") save(); }} /></Field>
        <Field label="Aralık"><input value={edit.ref} onChange={(e) => setEdit({ ...edit, ref: e.target.value })} spellCheck={false} onKeyDown={(e) => { if (e.key === "Enter") save(); }} /></Field>
        {error ? <p className="sx-error">{error}</p> : <p className="sx-muted">Formüllerde aralık yerine kullanılır: =TOPLA({edit.name.trim() || "Aidatlar"})</p>}
      </>) : names.length ? (
        <ul className="sx-rules sx-rules--names">
          {names.map((n) => (
            <li key={n.name}>
              <button type="button" className="sx-linkish" onClick={() => onGo(n)}>{n.name}</button>
              <code>{n.ref.replace(/\$/g, "")}</code>
              {!readOnly && <button type="button" className="sx-btn" aria-label={`${n.name}: düzenle`} onClick={() => { setError(""); setEdit({ name: n.name, ref: n.ref, from: n.name }); }}><SIcon name="pencil" /></button>}
              {!readOnly && <button type="button" className="sx-btn" aria-label={`${n.name}: sil`} onClick={async () => { if (await confirm({ title: "Adı sil", message: `“${n.name}” silinsin mi? Bu adı kullanan formüller #AD? gösterir.`, confirmLabel: "Sil", danger: true })) onRemove(n.name); }}><SIcon name="trash" /></button>}
            </li>
          ))}
        </ul>
      ) : <p className="sx-muted">Bu dosyada ad tanımlı değil.</p>}
    </Modal>
  );
}

/* ------------------------------------- Grafik ------------------------------------- */

export function ChartDialog({ book, evaluator, si, chart, dark, onSave, onClose }) {
  const [c, setC] = useState(chart);
  const set = (patch) => setC((cur) => { const next = { ...cur, ...patch }; for (const k of Object.keys(patch)) if (!patch[k] && k !== "title") delete next[k]; return next; });
  const ok = Boolean(chartBlocks(book, c, si));
  const data = useMemo(() => chartData(book, evaluator, c, si), [book, evaluator, c, si]);
  const round = c.type === "pie" || c.type === "doughnut";
  return (
    <Modal className="sx-dialog" title="Grafik" onClose={onClose} width={640} footer={<Footer onClose={onClose} onOk={() => { onSave({ ...c, title: (c.title || "").trim() }); onClose(); }} ok="Uygula" disabled={!ok} />}>
      <div className="sx-types" role="radiogroup" aria-label="Grafik türü">
        {CHART_TYPES.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={c.type === k} className={c.type === k ? "is-active" : ""} onClick={() => set({ type: k })}><SIcon name={k} size={20} />{l}</button>)}
      </div>
      <div className="sx-chartprev"><ChartView data={data} chart={c} w={560} h={250} dark={dark} /></div>
      <div className="sx-grid2">
        <Field label="Başlık"><input value={c.title || ""} maxLength={120} onChange={(e) => set({ title: e.target.value })} placeholder="Başlıksız" /></Field>
        <Field label="Veri aralığı"><input value={c.ref} onChange={(e) => setC({ ...c, ref: e.target.value })} spellCheck={false} aria-invalid={!ok} /></Field>
      </div>
      <div className="sx-checkrow">
        {!round && <label className="sx-check"><input type="checkbox" checked={Boolean(c.stacked)} onChange={(e) => set({ stacked: e.target.checked })} disabled={c.type === "line"} /> Yığılmış</label>}
        <label className="sx-check"><input type="checkbox" checked={Boolean(c.byRow)} onChange={(e) => set({ byRow: e.target.checked })} /> Satırları seri yap</label>
        <label className="sx-check"><input type="checkbox" checked={!c.noLegend} onChange={(e) => set({ noLegend: !e.target.checked })} /> Açıklama</label>
        {!round && <label className="sx-check"><input type="checkbox" checked={Boolean(c.labels)} onChange={(e) => set({ labels: e.target.checked })} /> Değerleri yaz</label>}
      </div>
    </Modal>
  );
}

/* ----------------------------------- Özet tablo ----------------------------------- */

export function PivotDialog({ book, evaluator, si, pivot = null, defaultSrc, onSave, onRemove, onClose }) {
  const [def, setDef] = useState(() => pivot || { src: defaultSrc, rows: [], cols: [], vals: [], filters: [] });
  const [place, setPlace] = useState("new");
  const [at, setAt] = useState(pivot?.at || "A1");
  const [openFilter, setOpenFilter] = useState(null);
  const source = useMemo(() => pivotSource(book, evaluator, def.src), [book, evaluator, def.src]);
  const fields = source.fields || [];
  const kindOf = (f) => fields.find((x) => x.name === f)?.kind;
  // İlk açılışta anlamlı bir öneri: ilk metin alanı satır, ilk sayı alanı değer.
  useEffect(() => {
    if (pivot || !fields.length || def.rows.length || def.vals.length) return;
    const r = fields.find((f) => f.kind === "text") || fields[0];
    const v = fields.find((f) => f.kind === "number" && f.name !== r.name);
    setDef((d) => ({ ...d, rows: [r.name], vals: [v ? { f: v.name, fn: "sum" } : { f: r.name, fn: "count" }] }));
  }, [fields.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const built = useMemo(() => (source.error ? { error: source.error } : buildPivot(book, evaluator, def)), [book, evaluator, def, source.error]);
  const used = new Set([...def.rows, ...def.cols, ...(def.filters || []).map((x) => x.f)]);
  const free = fields.filter((f) => !used.has(f.name));
  const Adder = ({ onAdd, list, label }) => (list.length ? (
    <select className="sx-pv__add" value="" onChange={(e) => e.target.value && onAdd(e.target.value)} aria-label={`${label}: alan ekle`}>
      <option value="">+ Alan ekle</option>{list.map((f) => <option key={f.name} value={f.name}>{f.name}</option>)}
    </select>
  ) : null);
  const axis = (key, label) => (
    <section>
      <h4>{label}</h4>
      {def[key].map((f) => (
        <div key={f} className="sx-pv__chip">
          <span>{f}</span>
          {kindOf(f) === "date" && (
            <select value={def.group?.[f] || ""} onChange={(e) => setDef({ ...def, group: { ...(def.group || {}), [f]: e.target.value || undefined } })} aria-label={`${f} gruplama`}>{PIVOT_GROUPS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          )}
          <button type="button" className="sx-btn" aria-label={`${f}: çıkar`} onClick={() => setDef({ ...def, [key]: def[key].filter((x) => x !== f) })}><SIcon name="x" size={13} /></button>
        </div>
      ))}
      {def[key].length < 4 && <Adder label={label} list={free} onAdd={(f) => setDef({ ...def, [key]: [...def[key], f], ...(kindOf(f) === "date" && !def.group?.[f] ? { group: { ...(def.group || {}), [f]: "month" } } : {}) })} />}
    </section>
  );
  const atOk = place === "new" && !pivot ? true : Boolean(parseRange(at.trim().toUpperCase()));
  const save = () => {
    const group = Object.fromEntries(Object.entries(def.group || {}).filter(([f, v]) => v && (def.rows.includes(f) || def.cols.includes(f))));
    onSave({ ...def, group, filters: (def.filters || []).filter((x) => x.hide?.length || pivot) }, place === "new" && !pivot ? null : at.trim().toUpperCase());
  };
  return (
    <Modal className="sx-dialog sx-dialog--pivot" title="Özet tablo" onClose={onClose} width={860} footer={
      <Footer onClose={onClose} onOk={save} ok={pivot ? "Uygula" : "Oluştur"} disabled={Boolean(built.error) || !atOk}
        left={pivot && <button type="button" className="sx-b sx-b--danger" onClick={onRemove}>Özeti sil</button>} />}>
      <div className="sx-pv">
        <div className="sx-pv__side">
          <Field label="Kaynak"><input value={def.src} onChange={(e) => setDef({ ...def, src: e.target.value })} spellCheck={false} aria-invalid={Boolean(source.error)} /></Field>
          {axis("rows", "Satırlar")}
          {axis("cols", "Sütunlar")}
          <section>
            <h4>Değerler</h4>
            {def.vals.map((v, i) => (
              <div key={i} className="sx-pv__chip">
                <span>{v.f}</span>
                <select value={v.fn} onChange={(e) => setDef({ ...def, vals: def.vals.map((x, j) => (j === i ? { ...x, fn: e.target.value } : x)) })} aria-label={`${v.f} hesabı`}>{PIVOT_FNS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                <button type="button" className="sx-btn" aria-label={`${valueLabel(v)}: çıkar`} onClick={() => setDef({ ...def, vals: def.vals.filter((_, j) => j !== i) })}><SIcon name="x" size={13} /></button>
              </div>
            ))}
            {def.vals.length < 6 && <Adder label="Değerler" list={fields} onAdd={(f) => setDef({ ...def, vals: [...def.vals, { f, fn: kindOf(f) === "number" ? "sum" : "count" }] })} />}
          </section>
          <section>
            <h4>Filtre</h4>
            {(def.filters || []).map((flt) => {
              const values = pivotFieldValues(source, flt.f, def.group?.[flt.f]);
              const hide = new Set((flt.hide || []).map(low));
              const setHide = (next) => setDef({ ...def, filters: def.filters.map((x) => (x.f === flt.f ? { ...x, hide: next } : x)) });
              return (
                <div key={flt.f}>
                  <div className="sx-pv__chip">
                    <button type="button" className="sx-linkish" aria-expanded={openFilter === flt.f} onClick={() => setOpenFilter(openFilter === flt.f ? null : flt.f)}>{flt.f}<small>{hide.size ? `${values.length - hide.size} / ${values.length}` : "tümü"}</small></button>
                    <button type="button" className="sx-btn" aria-label={`${flt.f}: çıkar`} onClick={() => setDef({ ...def, filters: def.filters.filter((x) => x.f !== flt.f) })}><SIcon name="x" size={13} /></button>
                  </div>
                  {openFilter === flt.f && <div className="sx-pv__values">
                    <label><input type="checkbox" checked={!hide.size} onChange={() => setHide(hide.size ? [] : values)} /> Tümü</label>
                    {values.slice(0, 200).map((t) => <label key={t}><input type="checkbox" checked={!hide.has(low(t))} onChange={() => setHide(hide.has(low(t)) ? flt.hide.filter((x) => low(x) !== low(t)) : [...(flt.hide || []), t])} /> {t}</label>)}
                  </div>}
                </div>
              );
            })}
            <Adder label="Filtre" list={fields.filter((f) => !(def.filters || []).some((x) => x.f === f.name))} onAdd={(f) => { setDef({ ...def, filters: [...(def.filters || []), { f, hide: [] }] }); setOpenFilter(f); }} />
          </section>
          <label className="sx-check"><input type="checkbox" checked={!def.noTotals} onChange={(e) => setDef({ ...def, noTotals: !e.target.checked })} /> Genel toplamlar</label>
        </div>
        <div className="sx-pv__main">
          <div className="sx-pv__preview">
            {built.error ? <p className="sx-muted">{built.error}</p> : (
              <table><tbody>{built.cells.slice(0, 14).map((row, r) => <tr key={r}>{row.slice(0, 8).map((cell, i) => <td key={i} style={{ fontWeight: cell.s?.b ? 700 : 400 }} className={`${cell.s?.bg ? "is-head" : ""} ${r > 0 && i > 0 && /\d/.test(cell.v) ? "is-num" : ""}`}>{previewText(cell)}</td>)}</tr>)}</tbody></table>
            )}
          </div>
          {!built.error && (built.rows > 14 || built.cols > 8) && <p className="sx-muted">{built.rows} satır, {built.cols} sütun oluşacak.</p>}
          {pivot ? <Field label="Başlangıç hücresi"><input value={at} onChange={(e) => setAt(e.target.value)} aria-invalid={!atOk} /></Field> : (
            <div className="sx-seg sx-pv__place">
              <label><input type="radio" checked={place === "new"} onChange={() => setPlace("new")} /> Yeni sayfaya</label>
              <label><input type="radio" checked={place === "here"} onChange={() => setPlace("here")} /> Bu sayfada</label>
              {place === "here" && <input value={at} onChange={(e) => setAt(e.target.value)} aria-label="Başlangıç hücresi" aria-invalid={!atOk} autoFocus />}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
/** Özet hücreleri yazılacak metindir; önizlemede biçimiyle gösterilir. */
const previewEv = new Map();
function previewText(cell) {
  if (cell.v === "" || cell.v == null) return "";
  const key = `${cell.v}|${JSON.stringify(cell.s || {})}`;
  if (!previewEv.has(key)) {
    if (previewEv.size > 2000) previewEv.clear();
    const ev = createBookEvaluator({ sheets: [{ ...blankSheet("x"), cells: { A1: { v: cell.v } } }] });
    previewEv.set(key, formatValue(ev.value(0, "A1"), cell.s || {}));
  }
  return previewEv.get(key);
}

/* ------------------------------ Metni sütunlara böl ------------------------------ */

const SEPS = [[";", "Noktalı virgül"], [",", "Virgül"], ["\t", "Sekme"], [" ", "Boşluk"], ["-", "Tire"], ["/", "Eğik çizgi"], ["other", "Diğer"]];
export function SplitDialog({ texts, rangeLabel, onSplit, onClose }) {
  const [sep, setSep] = useState(() => { const g = guessSeparator(texts); return SEPS.some(([k]) => k === g) ? g : "other"; });
  const [other, setOther] = useState("|");
  const [merge, setMerge] = useState(false);
  const real = sep === "other" ? other : sep;
  const rows = real ? texts.slice(0, 6).map((t) => splitText(t, real, { merge })) : [];
  const cols = Math.max(1, ...rows.map((r) => r.length));
  return (
    <Modal className="sx-dialog" title="Metni sütunlara böl" onClose={onClose} width={520} footer={<Footer onClose={onClose} onOk={() => onSplit(real, merge)} ok="Böl" disabled={!real || cols < 2} />}>
      <div className="sx-pills" role="radiogroup" aria-label="Ayraç">{SEPS.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={sep === k} className={sep === k ? "is-active" : ""} onClick={() => setSep(k)}>{l}</button>)}</div>
      {sep === "other" && <Field label="Ayraç"><input value={other} maxLength={5} onChange={(e) => setOther(e.target.value)} autoFocus /></Field>}
      <label className="sx-check"><input type="checkbox" checked={merge} onChange={(e) => setMerge(e.target.checked)} /> Art arda gelen ayraçları tek say</label>
      <div className="sx-pv__preview"><table><tbody>{rows.map((r, i) => <tr key={i}>{Array.from({ length: Math.min(8, cols) }, (_, c) => <td key={c}>{r[c] ?? ""}</td>)}</tr>)}</tbody></table></div>
      {cols < 2 && <p className="sx-muted">{rangeLabel} aralığında bu ayraç yok.</p>}
    </Modal>
  );
}

/* ----------------------------- Yinelenenleri kaldır ----------------------------- */

export function DuplicatesDialog({ range, header: guess, labels, onApply, onClose }) {
  const all = Array.from({ length: range.c2 - range.c1 + 1 }, (_, i) => range.c1 + i);
  const [header, setHeader] = useState(guess);
  const [cols, setCols] = useState(all);
  return (
    <Modal className="sx-dialog" title="Yinelenenleri kaldır" onClose={onClose} width={420} footer={<Footer onClose={onClose} onOk={() => { onApply(cols, header); onClose(); }} ok="Kaldır" disabled={!cols.length} />}>
      <label className="sx-check"><input type="checkbox" checked={header} onChange={(e) => setHeader(e.target.checked)} /> İlk satır başlık</label>
      <p className="sx-muted">Şu sütunları aynı olan satırlardan ilki kalır:</p>
      <div className="sx-filter__list">
        <label className="sx-filter__all"><input type="checkbox" checked={cols.length === all.length} onChange={() => setCols(cols.length === all.length ? [] : all)} /><span>Tümü</span></label>
        {all.map((c) => <label key={c}><input type="checkbox" checked={cols.includes(c)} onChange={() => setCols(cols.includes(c) ? cols.filter((x) => x !== c) : [...cols, c].sort((a, b) => a - b))} /><span>{(header && labels[c]) || `Sütun ${colName(c)}`}</span></label>)}
      </div>
    </Modal>
  );
}

/* ------------------------------------ Özel yapıştır ------------------------------------ */

export function PasteSpecialDialog({ onPaste, onClose }) {
  const [mode, setMode] = useState("all");
  const [op, setOp] = useState("");
  const [transpose, setTranspose] = useState(false);
  const [skipBlanks, setSkip] = useState(false);
  return (
    <Modal className="sx-dialog" title="Özel yapıştır" onClose={onClose} width={440} footer={<Footer onClose={onClose} onOk={() => { onClose(); onPaste({ mode, op: op || null, transpose, skipBlanks }); }} ok="Yapıştır" />}>
      <div className="sx-radios" role="radiogroup" aria-label="Yapıştırılacak">
        {[["all", "Tümü"], ["values", "Yalnız değerler"], ["valuesFormats", "Değerler ve biçimler"], ["formulas", "Yalnız formüller"], ["formats", "Yalnız biçimler"], ["noBorders", "Kenarlık dışında tümü"]].map(([k, l]) => <label key={k}><input type="radio" name="sx-paste" checked={mode === k} onChange={() => setMode(k)} /> {l}</label>)}
      </div>
      <Field label="Hedefteki sayılarla işlem"><select value={op} onChange={(e) => setOp(e.target.value)}><option value="">Yok</option><option value="add">Topla</option><option value="sub">Çıkar</option><option value="mul">Çarp</option><option value="div">Böl</option></select></Field>
      <div className="sx-checkrow">
        <label className="sx-check"><input type="checkbox" checked={transpose} onChange={(e) => setTranspose(e.target.checked)} /> Satır ve sütunu çevir</label>
        <label className="sx-check"><input type="checkbox" checked={skipBlanks} onChange={(e) => setSkip(e.target.checked)} /> Boşları atla</label>
      </div>
    </Modal>
  );
}

/* --------------------------------- Bağlantı ve not --------------------------------- */

export function normalizeLink(input) {
  const t = String(input || "").trim();
  if (!t) return null;
  if (/^(https?:\/\/|mailto:|tel:|#)/i.test(t)) return t.slice(0, 1000);
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) return `mailto:${t}`;
  if (/^\+?[\d\s()-]{7,20}$/.test(t)) return `tel:${t.replace(/[^\d+]/g, "")}`;
  if (/^[\p{L}\d-]+(\.[\p{L}\d-]+)+([/?#].*)?$/u.test(t)) return `https://${t}`;
  return null;
}
export function LinkDialog({ link, text, sheets, onSave, onRemove, onClose }) {
  const inner = link?.startsWith("#");
  const [kind, setKind] = useState(inner ? "sheet" : "web");
  const [url, setUrl] = useState(inner ? "" : link || "");
  const m = /^#(?:'([^']+)'|([^!]+))?!?(.*)$/.exec(inner ? link : "");
  const [sheet, setSheet] = useState(m?.[1] || m?.[2] || sheets[0]);
  const [cell, setCell] = useState(m?.[3] || "A1");
  const [label, setLabel] = useState(text || "");
  const target = kind === "web" ? normalizeLink(url) : parseRange(cell.trim().toUpperCase()) ? `#'${sheet}'!${cell.trim().toUpperCase()}` : null;
  const save = () => { if (target) { onSave(target, label.trim() || (kind === "web" ? url.trim() : `${sheet}!${cell.toUpperCase()}`)); onClose(); } };
  const enter = (e) => { if (e.key === "Enter") { e.preventDefault(); save(); } };
  return (
    <Modal className="sx-dialog" title="Bağlantı" onClose={onClose} width={460} footer={<Footer onClose={onClose} onOk={save} ok="Kaydet" disabled={!target} left={link && <button type="button" className="sx-b sx-b--danger" onClick={() => { onRemove(); onClose(); }}>Kaldır</button>} />}>
      <div className="sx-pills" role="radiogroup" aria-label="Bağlantı türü">
        <button type="button" role="radio" aria-checked={kind === "web"} className={kind === "web" ? "is-active" : ""} onClick={() => setKind("web")}>Web, e-posta, telefon</button>
        <button type="button" role="radio" aria-checked={kind === "sheet"} className={kind === "sheet" ? "is-active" : ""} onClick={() => setKind("sheet")}>Bu dosyada bir yer</button>
      </div>
      {kind === "web"
        ? <Field label="Adres"><input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={enter} placeholder="elitlig.com, ornek@eposta.com ya da 0532…" autoFocus spellCheck={false} aria-invalid={Boolean(url.trim()) && !target} /></Field>
        : <div className="sx-grid2"><Field label="Sayfa"><select value={sheet} onChange={(e) => setSheet(e.target.value)}>{sheets.map((n) => <option key={n}>{n}</option>)}</select></Field><Field label="Hücre"><input value={cell} onChange={(e) => setCell(e.target.value)} onKeyDown={enter} /></Field></div>}
      <Field label="Görünen metin"><input value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={enter} placeholder="Boşsa adres görünür" /></Field>
    </Modal>
  );
}

export function NoteDialog({ note, cell, onSave, onClose }) {
  const [text, setText] = useState(note || "");
  const save = () => { onSave(text.trim() || null); onClose(); };
  return (
    <Modal className="sx-dialog" title={`Not · ${cell}`} onClose={onClose} width={420} footer={<Footer onClose={onClose} onOk={save} ok="Kaydet" disabled={!text.trim() && !note} left={note && <button type="button" className="sx-b sx-b--danger" onClick={() => { onSave(null); onClose(); }}>Notu sil</button>} />}>
      <textarea rows={5} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="Bu hücreyle ilgili not" aria-label="Not" autoFocus onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) save(); }} />
    </Modal>
  );
}

/** Not, bağlantı, hata ve kural kartı: hücrenin yanında belirir. */
export function HoverCard({ rect, bounds, note, link, linkLabel, error, rule, onOpen, onEditLink, onEnter, onLeave }) {
  const below = rect.y + rect.h + 130 < bounds.h;
  const right = rect.x + rect.w + 268 < bounds.w;
  const style = link && !note
    ? { left: Math.max(4, Math.min(rect.x, bounds.w - 268)), ...(below ? { top: rect.y + rect.h + 4 } : { bottom: bounds.h - rect.y + 4 }) }
    : { ...(right ? { left: rect.x + rect.w + 6 } : { left: Math.max(4, rect.x - 266) }), top: Math.max(4, Math.min(rect.y, bounds.h - 120)) };
  return (
    <div className="sx-card" style={style} onPointerEnter={onEnter} onPointerLeave={onLeave} role="note">
      {error && <p><b>{error.code}</b> {error.text}</p>}
      {rule && <p className="sx-muted">{rule}</p>}
      {link && <div className="sx-card__link"><button type="button" className="sx-linkish" onClick={onOpen}><SIcon name={link.startsWith("#") ? "sheet" : "external"} size={13} /> {linkLabel}</button>{onEditLink && <button type="button" className="sx-btn" aria-label="Bağlantıyı düzenle" onClick={onEditLink}><SIcon name="pencil" size={13} /></button>}</div>}
      {note && <p className="sx-card__note">{note}</p>}
    </div>
  );
}

/* ------------------------------------ Sürüm geçmişi ------------------------------------ */

const when = (iso) => new Date(iso).toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
export function HistoryDialog({ sheetId, onRestored, onClose }) {
  const [state, setState] = useState({ loading: true });
  const [sel, setSel] = useState(null);
  const [preview, setPreview] = useState(null);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirm = useConfirm();
  const load = async () => {
    setState({ loading: true });
    const res = await sheetApi.history(sheetId);
    if (!res.ok) { setState({ error: res.error?.message || "Sürümler alınamadı." }); return; }
    setState({ items: res.data.items || [], can: res.data.can_restore });
    if (res.data.items?.[0]) setSel(res.data.items[0].id);
  };
  useEffect(() => { load(); }, [sheetId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!sel) return undefined;
    let alive = true;
    setPreview(null);
    setPage(0);
    sheetApi.historyItem(sheetId, sel).then((res) => { if (alive) setPreview(res.ok ? { book: res.data.item.data } : { error: res.error?.message || "Sürüm açılamadı." }); });
    return () => { alive = false; };
  }, [sheetId, sel]);
  const ev = useMemo(() => (preview?.book ? createBookEvaluator(preview.book) : null), [preview]);
  const item = state.items?.find((x) => x.id === sel);
  const restore = async () => {
    if (!(await confirm({ title: "Bu sürüme dön", message: `Tablo ${when(item.saved_at)} hâline dönecek. Şimdiki hâli de sürüm olarak saklanır.`, confirmLabel: "Bu sürüme dön" }))) return;
    setBusy(true);
    const res = await sheetApi.restore(sheetId, sel);
    setBusy(false);
    if (!res.ok) { setError(res.error?.message || "Geri yüklenemedi."); return; }
    onRestored(res.data.item);
    onClose();
  };
  const sh = preview?.book?.sheets[page];
  const u = sh ? usedBounds(sh) : null;
  return (
    <Modal className="sx-dialog sx-dialog--history" title="Sürüm geçmişi" onClose={onClose} width={900} footer={state.can && item ? <Footer onClose={onClose} onOk={restore} ok={busy ? "Geri yükleniyor…" : "Bu sürüme dön"} disabled={busy || !preview?.book} /> : undefined}>
      {error && <p className="sx-error">{error}</p>}
      {state.loading ? <p className="sx-muted">Yükleniyor…</p> : state.error ? <p className="sx-error">{state.error} <button type="button" className="sx-linkish" onClick={load}>Tekrar dene</button></p> : !state.items.length ? (
        <div className="sx-emptybox"><SIcon name="history" size={26} /><b>Henüz eski sürüm yok</b><span>Tablo düzenlendikçe önceki hâlleri kendiliğinden saklanır.</span></div>
      ) : (
        <div className="sx-hist">
          <ul className="sx-hist__list">
            {state.items.map((v) => (
              <li key={v.id}><button type="button" className={v.id === sel ? "is-active" : ""} onClick={() => setSel(v.id)}><b>{when(v.saved_at)}</b><small>{v.saved_by_name || "Bilinmiyor"} · {v.cell_count} dolu hücre</small><small>{relativeTime(v.saved_at)}</small></button></li>
            ))}
          </ul>
          <div className="sx-hist__view">
            {preview?.error ? <p className="sx-error">{preview.error}</p> : !sh ? <p className="sx-muted">Yükleniyor…</p> : (<>
              {preview.book.sheets.length > 1 && <div className="sx-pills">{preview.book.sheets.map((s, i) => <button key={s.id || i} type="button" className={i === page ? "is-active" : ""} onClick={() => setPage(i)}>{s.name}</button>)}</div>}
              <div className="sx-pv__preview">
                {u.rows ? <table><tbody>{Array.from({ length: Math.min(60, u.rows) }, (_, r) => <tr key={r}><th>{r + 1}</th>{Array.from({ length: Math.min(12, u.cols) }, (_x, c) => { const s = styleAt(sh, r, c); return <td key={c} style={{ fontWeight: s.b ? 700 : 400 }}>{formatValue(ev.value(page, addr(c, r)), s)}</td>; })}</tr>)}</tbody></table> : <p className="sx-muted">Bu sayfa boş.</p>}
              </div>
            </>)}
          </div>
        </div>
      )}
    </Modal>
  );
}

/* --------------------------------------- Yazdır --------------------------------------- */

export function PrintDialog({ options, multi, hasSelection, onPrint, onClose }) {
  const [o, setO] = useState({ ...options, scope: options.scope === "selection" && !hasSelection ? "sheet" : options.scope === "all" && !multi ? "sheet" : options.scope });
  const set = (patch) => setO({ ...o, ...patch });
  return (
    <Modal className="sx-dialog" title="Yazdır" onClose={onClose} width={440} footer={<Footer onClose={onClose} onOk={() => { onClose(); onPrint(o, false); }} ok="Yazdır" left={canPdf && <button type="button" className="sx-b" onClick={() => { onClose(); onPrint(o, true); }}>PDF kaydet</button>} />}>
      <div className="sx-grid2">
        <Field label="Yazdırılacak"><select value={o.scope} onChange={(e) => set({ scope: e.target.value })}><option value="sheet">Bu sayfa</option>{hasSelection && <option value="selection">Seçili hücreler</option>}{multi && <option value="all">Tüm sayfalar</option>}</select></Field>
        <Field label="Yön"><select value={o.orientation} onChange={(e) => set({ orientation: e.target.value })}><option value="portrait">Dikey</option><option value="landscape">Yatay</option></select></Field>
      </div>
      <label className="sx-check"><input type="checkbox" checked={o.fit} onChange={(e) => set({ fit: e.target.checked })} /> Sayfa genişliğine sığdır</label>
      <label className="sx-check"><input type="checkbox" checked={o.gridlines} onChange={(e) => set({ gridlines: e.target.checked })} /> Kılavuz çizgileri</label>
      <label className="sx-check"><input type="checkbox" checked={o.headings} onChange={(e) => set({ headings: e.target.checked })} /> Satır ve sütun başlıkları</label>
    </Modal>
  );
}
