// Muhasebe → Banka / kart hareketi içe aktarma: dosya → sütunlar → önizleme.
import React, { useMemo, useRef, useState } from "react";
import { Btn, Empty, Icon, Modal, books, inputClass, money, readTable, useBook, useNotify } from "./kit";
import { AccountSelect, ErrorBox, Segment, cx, shortDate } from "./parts";
import { IMPORT_FIELDS, applyRules, lower, statementRows, suggestMapping, sum } from "./booksUtils";

const STATUS = { imported: "Daha önce aktarıldı", similar: "Benzeri kayıtlı", match: "Bekleyen kaydı karşılıyor", new: "" };

export default function ImportWizard({ accounts, categories = [], onClose, onDone }) {
  const [file, setFile] = useState(null); // { name, rows }
  const [map, setMap] = useState({ header: -1, columns: {}, invert: false });
  const [account, setAccount] = useState("");
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [over, setOver] = useState(false);
  const [rule, setRule] = useState(null);
  const input = useRef(null);
  const settings = useBook("/settings");
  const notify = useNotify();
  const rules = useMemo(() => settings.data?.rules || [], [settings.data]);
  const kind = accounts.find((a) => String(a.id) === String(account))?.kind;

  const choose = async (f) => {
    if (!f) return;
    setBusy(true);
    setError(null);
    try {
      const table = (await readTable(f)).filter((r) => r.some((c) => String(c).trim()));
      if (!table.length) throw new Error("Dosyada satır bulunamadı.");
      if (table.length > 2100) throw new Error("Dosyada 2000'den fazla satır var. Daha kısa bir dönem indirin.");
      setFile({ name: f.name, rows: table });
      setMap({ ...suggestMapping(table), invert: false });
    } catch (err) { setError(err.message || "Dosya okunamadı."); }
    setBusy(false);
  };
  const width = file ? Math.max(...file.rows.slice(0, 50).map((r) => r.length)) : 0;
  const parsed = useMemo(() => (file ? statementRows(file.rows, map) : []), [file, map]);
  const good = parsed.filter((r) => !r.error);
  const mapped = map.columns.date != null && (map.columns.amount != null || map.columns.debit != null || map.columns.credit != null);

  const preview = async () => {
    setBusy(true);
    setError(null);
    const list = good.map((r) => applyRules(r, rules));
    const r = await books.post("/import/check", { account_id: account || null, rows: list });
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    setRows(list.map((x, i) => ({ ...x, id: i, ...r.data.items[i], action: r.data.items[i].status === "match" ? "settle" : r.data.items[i].status === "new" ? "create" : "skip" })));
  };
  const change = (id, patch) => setRows((list) => list.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const saveRule = async () => {
    const next = [{ contains: rule.contains.trim(), type: rule.type, category: rule.category, party: "" }, ...rules.filter((r) => lower(r.contains) !== lower(rule.contains.trim()))];
    const r = await books.put("/settings", { rules: next });
    if (!r.ok) { notify(r.error?.message, "error"); return; }
    settings.reload();
    setRows((list) => list.map((x) => (!x.category || x.id === rule.id ? applyRules({ ...x, category: "" }, next) : x)));
    setRule(null);
  };
  const active = rows ? rows.filter((r) => r.action !== "skip") : [];
  const run = async () => {
    setBusy(true);
    const r = await books.post("/import", { account_id: account || null, method: kind === "kart" ? "card" : "bank", rows: rows.map((x) => ({ date: x.date, amount: x.amount, description: x.description, category: x.category, party: x.party, document_no: x.document_no, action: x.action, entry_id: x.action === "settle" ? x.entry?.id : null })) });
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    const d = r.data;
    onDone([d.created && `${d.created} hareket eklendi`, d.settled && `${d.settled} bekleyen kayıt kapandı`, d.duplicates && `${d.duplicates} yinelenen atlandı`].filter(Boolean).join(", ") + ".");
  };
  const visible = rows ? rows.filter((r) => filter === "all" || (filter === "empty" ? r.action === "create" && !r.category : r.status === filter)) : [];
  const n = (s) => rows.filter((r) => r.status === s).length;

  const footer = rows
    ? <><Btn icon="back" onClick={() => setRows(null)}>Geri</Btn><span className="ac-grow ac-hint">{active.length} hareket · <span className="ac-in">+{money(sum(active.filter((r) => r.amount > 0), "amount"))}</span> · <span className="ac-out">−{money(-sum(active.filter((r) => r.amount < 0), "amount"))}</span></span><Btn kind="primary" disabled={busy || !active.length} onClick={run}>{busy ? "Aktarılıyor…" : `${active.length} hareketi aktar`}</Btn></>
    : <><span className="ac-grow" /><Btn onClick={onClose}>Vazgeç</Btn>{file && <Btn kind="primary" disabled={busy || !mapped || !good.length} onClick={preview}>{busy ? "Denetleniyor…" : "Önizle"}</Btn>}</>;

  return (
    <Modal title="Banka hareketi aktar" size="xl" onClose={onClose} footer={footer}>
      <ErrorBox error={error} />
      {!file && (
        <button type="button" className={cx("ac-drop", over && "is-over")} onClick={() => input.current?.click()} disabled={busy} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); choose(e.dataTransfer.files[0]); }}>
          <Icon name="upload" /><strong>{busy ? "Okunuyor…" : "Ekstre dosyasını seçin ya da buraya bırakın"}</strong><small>Bankanızın internet şubesinden Excel ya da CSV olarak indirin</small>
        </button>
      )}
      <input ref={input} type="file" hidden accept=".xlsx,.xlsm,.csv,.txt,.tsv,.xls,.pdf" onChange={(e) => { choose(e.target.files[0]); e.target.value = ""; }} />
      {file && !rows && (
        <>
          <div className="ac-row ac-row--between"><span className="ac-hint"><Icon name="file" /> {file.name} · {good.length} hareket okundu{parsed.length > good.length && <span className="is-bad"> · {parsed.length - good.length} satır okunamadı</span>}</span><Btn small onClick={() => setFile(null)}>Başka dosya</Btn></div>
          <div className="ac-form">
            <AccountSelect accounts={accounts} value={account} onChange={(v) => { setAccount(v); setMap((m) => ({ ...m, invert: accounts.find((a) => String(a.id) === v)?.kind === "kart" })); }} label="Hangi hesabın hareketleri" empty="Hesaba bağlama" wide />
            <label className="ac-check ac-wide"><input type="checkbox" checked={map.invert} onChange={(e) => setMap({ ...map, invert: e.target.checked })} /> Harcamalar dosyada artı yazılmış (kart ekstresi)</label>
          </div>
          <p className="ac-hint">Sütunların karşılığını denetleyin:</p>
          <div className="ac-table ac-table--map"><table>
            <thead><tr>{Array.from({ length: width }, (_, c) => <th key={c}><select className={inputClass} aria-label={`${c + 1}. sütun`} value={Object.keys(map.columns).find((k) => map.columns[k] === c) || ""} onChange={(e) => setMap((m) => { const columns = Object.fromEntries(Object.entries(m.columns).filter(([k, v]) => v !== c && k !== e.target.value)); if (e.target.value) columns[e.target.value] = c; return { ...m, columns }; })}><option value="">Kullanma</option>{IMPORT_FIELDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></th>)}</tr></thead>
            <tbody>{file.rows.slice(Math.max(0, map.header), Math.max(0, map.header) + 6).map((r, i) => <tr key={i} className={map.header >= 0 && i === 0 ? "is-bold" : ""}>{Array.from({ length: width }, (_, c) => <td key={c} className={Object.values(map.columns).includes(c) ? "" : "is-zero"}>{r[c]}</td>)}</tr>)}</tbody>
          </table></div>
          {good[0] && <p className="ac-callout">İlk hareket: <b>{shortDate(good[0].date)}</b> · {good[0].description || "açıklama yok"} · <b className={good[0].amount > 0 ? "ac-in" : "ac-out"}>{good[0].amount > 0 ? "giriş" : "çıkış"} {money(Math.abs(good[0].amount))}</b></p>}
        </>
      )}
      {rows && (
        <>
          <div className="ac-bar"><Segment label="Göster" value={filter} onChange={setFilter} options={[["all", "Tümü", rows.length], ["new", "Yeni", n("new")], ["match", "Eşleşen", n("match")], ["similar", "Benzer", n("similar")], ["imported", "Aktarılmış", n("imported")], ["empty", "Kategorisiz", rows.filter((r) => r.action === "create" && !r.category).length]].filter(([k, , c]) => k === "all" || c)} /></div>
          {rule && (
            <div className="ac-callout ac-rule"><span>Açıklamasında</span><input className={inputClass} aria-label="Geçen metin" value={rule.contains} onChange={(e) => setRule({ ...rule, contains: e.target.value })} autoFocus /><span>geçenler hep <b>{rule.category}</b> olsun</span><Btn small kind="primary" disabled={rule.contains.trim().length < 2} onClick={saveRule}>Kuralı kaydet</Btn><Btn small onClick={() => setRule(null)}>Vazgeç</Btn></div>
          )}
          {visible.length ? (
            <div className="ac-table ac-table--import"><table>
              <thead><tr><th><span className="ac-sr">Aktar</span></th><th>Tarih</th><th>Açıklama</th><th>Kategori</th><th className="n">Tutar</th></tr></thead>
              <tbody>{visible.map((r) => (
                <tr key={r.id} className={r.action === "skip" ? "is-off" : ""}>
                  <td><input type="checkbox" aria-label={`${r.description} aktarılsın`} disabled={r.status === "imported"} checked={r.action !== "skip"} onChange={(e) => change(r.id, { action: e.target.checked ? (r.status === "match" ? "settle" : "create") : "skip" })} /></td>
                  <td>{shortDate(r.date)}</td>
                  <td>{r.description}{r.status !== "new" && <small className={r.status === "match" ? "ac-in" : "ac-warn"}>{STATUS[r.status]}{r.entry?.title && `: ${r.entry.title}`}{r.status === "match" && r.action !== "skip" && <button type="button" className="ac-linkbtn" onClick={() => change(r.id, { action: r.action === "settle" ? "create" : "settle" })}>{r.action === "settle" ? "Ayrı kayıt aç" : "Bekleyeni kapat"}</button>}</small>}</td>
                  <td>{r.action === "create" ? <span className="ac-join"><input className={inputClass} list="ac-import-cats" aria-label="Kategori" value={r.category} placeholder="Seçin" onChange={(e) => change(r.id, { category: e.target.value, rule: "" })} />{r.category && !r.rule && r.description && <button type="button" className="ac-x" title="Benzerlerine de uygula" aria-label="Bu kategori için kural oluştur" onClick={() => setRule({ id: r.id, contains: r.description.split(/\s+/).slice(0, 2).join(" "), type: r.amount > 0 ? "income" : "expense", category: r.category })}><Icon name="bolt" /></button>}</span> : <span className="ac-hint">—</span>}</td>
                  <td className={cx("n", r.amount > 0 ? "ac-in" : "ac-out")}><b>{r.amount > 0 ? "+" : "−"}{money(Math.abs(r.amount))}</b></td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <Empty icon="check" title="Bu süzgeçte hareket yok" />}
          <datalist id="ac-import-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        </>
      )}
    </Modal>
  );
}

/** Kayıtlı aktarma kuralları (sil). */
export const RulesDialog = ({ onClose }) => {
  const settings = useBook("/settings");
  const notify = useNotify();
  const rules = settings.data?.rules || [];
  const remove = async (i) => { const r = await books.put("/settings", { rules: rules.filter((_, n) => n !== i) }); if (r.ok) settings.reload(); else notify(r.error?.message, "error"); };
  return (
    <Modal title="Otomatik kategori kuralları" onClose={onClose}>
      {rules.length ? <ul className="ac-list">{rules.map((r, i) => <li key={r.contains + i} className="ac-item"><span className="ac-item__main"><strong>“{r.contains}”</strong><small>{r.type === "income" ? "Gelirlerde" : r.type === "expense" ? "Giderlerde" : "Hepsinde"} → {r.category || r.party}</small></span><button type="button" className="ac-x" aria-label={`${r.contains} kuralını sil`} onClick={() => remove(i)}><Icon name="trash" /></button></li>)}</ul> : <Empty icon="bolt" title="Kural yok" text="Banka hareketi aktarırken kategorinin yanındaki şimşekle kural oluşturabilirsiniz." />}
    </Modal>
  );
};
