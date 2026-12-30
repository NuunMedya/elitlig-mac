// Ekipman (masaüstü) › Sayım: konum / kategori seçip açılır; etiket okutarak
// (her okutma +1) ya da elle sayılır. Fark listesi, sayım tutanağı ve kapanışta
// adetli ekipmanın stoğunu sayılana eşitleme. Bağlantı ister (stok değişir).
import React, { useEffect, useMemo, useState } from "react";
import { Empty, ErrorNote, Field, Icon, Modal, Segmented, Spinner, useConfirm, useResult } from "../../components/ui";
import { del, get, patch, post, useResource } from "../../api";
import { LINE_STATES, codeFromScan, countReportHtml, diffText, filterLines, findCountLine, lineState } from "../../lib/equipmentCount";
import { fmtDay, num, parseAmount } from "../../lib/equipmentUtils";
import { BASE, useEq } from "./common";

const ONLINE = { queue: false };

function NewCount({ onClose, onCreated }) {
  const eq = useEq();
  const result = useResult();
  const [form, setForm] = useState({ title: "", location_id: "", category_id: "" });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const r = await post(`${BASE}/counts`, form, ONLINE);
    if (result(r)) onCreated(r.data.item); else setBusy(false);
  };
  return (
    <Modal title="Yeni sayım" width={440} onClose={onClose} footer={<><button type="button" className="btn" onClick={onClose}>Vazgeç</button><button type="submit" form="eq-count-form" className="btn btn--primary" disabled={busy}>Sayımı başlat</button></>}>
      <form id="eq-count-form" className="eqc-form" onSubmit={submit}>
        <Field label="Ad"><input autoFocus value={form.title} onChange={set("title")} maxLength={120} placeholder={`Sayım ${new Date().toLocaleDateString("tr-TR")}`} /></Field>
        <Field label="Konum"><select value={form.location_id} onChange={set("location_id")}><option value="">Tüm konumlar</option>{(eq.meta?.locations || []).map((l) => <option key={l.id} value={l.id}>{"  ".repeat(l.depth || 0)}{l.name}</option>)}</select></Field>
        <Field label="Kategori"><select value={form.category_id} onChange={set("category_id")}><option value="">Tüm kategoriler</option>{(eq.meta?.categories || []).map((c) => <option key={c.id} value={c.id}>{"  ".repeat(c.depth || 0)}{c.name}</option>)}</select></Field>
      </form>
    </Modal>
  );
}

function Qty({ line, disabled, onSave }) {
  const shown = line.counted == null ? "" : String(line.counted).replace(".", ",");
  const [value, setValue] = useState(shown);
  useEffect(() => { setValue(shown); }, [shown]);
  const commit = () => {
    if (value.trim() === shown) return;
    const n = value.trim() === "" ? null : parseAmount(value);
    if (n != null && !(n >= 0)) { setValue(shown); return; }
    onSave(n);
  };
  return <input className="eqc-qty" inputMode="decimal" value={value} disabled={disabled} placeholder="—" onChange={(e) => setValue(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} aria-label={`${line.name} sayılan`} />;
}

function CountView({ id, onBack }) {
  const eq = useEq();
  const result = useResult();
  const res = useResource(`${BASE}/counts/${id}`);
  const [local, setLocal] = useState(null);
  const [view, setView] = useState("all");
  const [q, setQ] = useState("");
  const [scan, setScan] = useState("");
  const [last, setLast] = useState(null);
  const [finishing, setFinishing] = useState(false);
  const [apply, setApply] = useState(true);
  const count = local || res.data?.item;
  const lines = useMemo(() => filterLines(count?.lines, view, q), [count, view, q]);
  if (!count) return res.error ? <ErrorNote error={res.error} onRetry={res.reload} /> : <Spinner />;
  const open = count.status === "open";
  const t = count.totals;
  const save = async (body) => {
    const r = await patch(`${BASE}/counts/${id}`, body);
    if (!result(r)) return null;
    setLocal(r.data.item);
    return r.data.item;
  };
  const onScan = async (e) => {
    e.preventDefault();
    const code = codeFromScan(scan);
    setScan("");
    if (!code) return;
    let line = findCountLine(count.lines, code);
    if (!line) { const r = await get(`${BASE}/lookup`, { code }); if (r.ok) line = count.lines.find((l) => l.item_id === r.data.id); }
    if (!line) { setLast({ bad: true, text: `${code} bu sayımda yok` }); return; }
    if (line.tracking !== "bulk" && Number(line.counted) >= 1) { setLast({ text: `${line.name} zaten sayıldı` }); return; }
    const next = await save({ add: { item_id: line.item_id, by: 1 } });
    const now = next?.lines.find((l) => l.item_id === line.item_id);
    if (now) setLast({ text: `${now.name}: ${num(now.counted)} / ${num(now.expected)}` });
  };
  const bulkDiff = count.lines.filter((l) => l.tracking === "bulk" && ["missing", "extra"].includes(lineState(l))).length;
  const finish = async () => {
    const r = await post(`${BASE}/counts/${id}/finish`, { apply: apply && bulkDiff > 0 }, ONLINE);
    setFinishing(false);
    if (!result(r, r.ok ? `Sayım tamamlandı${r.data.applied ? `, ${r.data.applied} ürünün miktarı güncellendi` : ""}${r.data.failed?.length ? `; ${r.data.failed.length} ürün güncellenemedi` : ""}.` : null)) return;
    setLocal(r.data.item);
    if (r.data.applied) eq.bump();
  };
  const report = () => window.elitlig.print(countReportHtml(count, { autoPrint: false }), `Sayim-tutanagi-${id}`);
  return (
    <section className="card eqc" aria-label={count.title}>
      <header className="eqc-head">
        <button type="button" className="icon-btn" onClick={onBack} aria-label="Sayımlara dön" title="Sayımlara dön"><Icon name="chevronLeft" /></button>
        <div><h2 className="card__title">{count.title}</h2><small className="muted">{open ? `${fmtDay(count.created_at)} · sürüyor` : `${fmtDay(count.finished_at)} · tamamlandı`}</small></div>
        <span style={{ flex: 1 }} />
        <button type="button" className="btn" onClick={report}><Icon name="printer" size={14} /> Tutanak</button>
        {open && <button type="button" className="btn btn--primary" disabled={!t.counted} onClick={() => setFinishing(true)}>Sayımı bitir</button>}
      </header>
      <div className="eqc-bar"><span style={{ width: `${(t.counted / Math.max(1, t.items)) * 100}%` }} /></div>
      <p className="muted small">{t.counted} / {t.items} sayıldı · {t.ok} tamam · {t.missing} eksik · {t.extra} fazla</p>
      <div className="eqc-tools">
        {open && <form className="eq-scan" onSubmit={onScan}><Icon name="barcode" size={14} /><input autoFocus value={scan} onChange={(e) => setScan(e.target.value)} placeholder="Okutun ya da etiket no yazın" aria-label="Sayılacak ekipmanın etiketi" /></form>}
        {last && <span className={`eqc-last${last.bad ? " is-bad" : ""}`} role="status">{last.text}</span>}
        <span style={{ flex: 1 }} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Listede ara" aria-label="Sayım listesinde ara" style={{ width: 150 }} />
        <Segmented size="sm" value={view} onChange={setView} ariaLabel="Satır süzgeci" options={[{ value: "all", label: "Tümü" }, { value: "pending", label: "Sayılmayan" }, { value: "diff", label: "Fark" }]} />
      </div>
      {!lines.length ? <Empty icon="check" title={view === "diff" ? "Fark yok" : view === "pending" ? "Sayılmayan ekipman kalmadı" : "Eşleşen ekipman yok"} /> : (
        <ul className="eqc-list">{lines.map((l) => {
          const state = lineState(l);
          const set = (counted) => save({ lines: [{ item_id: l.item_id, counted }] });
          return (
            <li key={l.item_id}>
              <button type="button" className="eq-list__main" onClick={() => eq.openItem(l.item_id)}><strong>{l.name}</strong><small>{[l.asset_tag, l.location].filter(Boolean).join(" · ")}</small></button>
              <span className="eqc-exp">{num(l.expected)} {l.tracking === "bulk" ? l.unit || "adet" : ""}</span>
              {l.tracking === "bulk" ? <Qty line={l} disabled={!open} onSave={set} /> : (
                <span className="eqc-unit">
                  <button type="button" disabled={!open} aria-pressed={Number(l.counted) >= 1} className={Number(l.counted) >= 1 ? "is-ok" : ""} onClick={() => set(Number(l.counted) >= 1 ? null : 1)} aria-label={`${l.name} var`} title="Var"><Icon name="check" size={14} /></button>
                  <button type="button" disabled={!open} aria-pressed={l.counted === 0} className={l.counted === 0 ? "is-no" : ""} onClick={() => set(l.counted === 0 ? null : 0)} aria-label={`${l.name} yok`} title="Yok"><Icon name="x" size={14} /></button>
                </span>
              )}
              <span className={`eqc-state is-${state}`}>{state === "missing" || state === "extra" ? `${LINE_STATES[state]} ${diffText(l)}` : LINE_STATES[state]}</span>
            </li>
          );
        })}</ul>
      )}
      {finishing && (
        <Modal title="Sayımı bitir" width={420} onClose={() => setFinishing(false)} footer={<><button type="button" className="btn" onClick={() => setFinishing(false)}>Vazgeç</button><button type="button" className="btn btn--primary" onClick={finish} autoFocus>Bitir</button></>}>
          <p>{t.items - t.counted > 0 ? `${t.items - t.counted} ekipman henüz sayılmadı. ` : ""}Biten sayım değiştirilemez.</p>
          {bulkDiff > 0 && <label className="eqc-check"><input type="checkbox" checked={apply} onChange={(e) => setApply(e.target.checked)} /> Farklı çıkan {bulkDiff} adetli ürünün stoğunu sayılan miktara eşitle</label>}
        </Modal>
      )}
    </section>
  );
}

export default function Counts() {
  const result = useResult();
  const confirm = useConfirm();
  const res = useResource(`${BASE}/counts`);
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  useEffect(() => { if (!openId) res.reload({ quiet: true }); }, [openId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (openId) return <CountView key={openId} id={openId} onBack={() => setOpenId(null)} />;
  const items = res.data?.items;
  const remove = async (c) => {
    if (!(await confirm({ title: "Sayımı sil", message: `"${c.title}" ve sayım satırları silinir; envanter değişmez.`, confirmLabel: "Sil", danger: true }))) return;
    if (result(await del(`${BASE}/counts/${c.id}`))) res.reload({ quiet: true });
  };
  const add = <button type="button" className="btn" onClick={() => setCreating(true)}><Icon name="plus" size={14} /> Yeni sayım</button>;
  return (
    <>
      {!items ? (res.error ? <ErrorNote error={res.error} onRetry={res.reload} /> : <Spinner />) : !items.length ? <Empty icon="check" title="Henüz sayım yok" text="Bir konum ya da kategori seçin, etiketleri okutun; eksik ve fazlalar kendiliğinden çıkar." action={add} /> : (
        <section className="card" aria-label="Sayımlar">
          <header className="card__head"><h2 className="card__title">Sayımlar</h2>{add}</header>
          <ul className="eq-list">{items.map((c) => (
            <li key={c.id}>
              <button type="button" className="eq-list__main" onClick={() => setOpenId(c.id)}><strong>{c.title}</strong><small>{c.totals.counted} / {c.totals.items} sayıldı{c.totals.missing ? ` · ${c.totals.missing} eksik` : ""}{c.totals.extra ? ` · ${c.totals.extra} fazla` : ""}</small></button>
              <span className="eq-list__when">{c.status === "open" ? "Sürüyor" : fmtDay(c.finished_at)}</span>
              <button type="button" className="icon-btn" onClick={() => remove(c)} aria-label={`${c.title} sayımını sil`} title="Sil"><Icon name="trash" size={14} /></button>
            </li>
          ))}</ul>
        </section>
      )}
      {creating && <NewCount onClose={() => setCreating(false)} onCreated={(c) => { setCreating(false); setOpenId(c.id); }} />}
    </>
  );
}
