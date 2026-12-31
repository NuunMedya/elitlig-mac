// Adaylar: sistemde olmayan takımlar. Tablo ve pano görünümü, ekleme ve
// düzenleme, dosyadan ya da yapıştırarak içe aktarma. Site ve masaüstünde aynıdır.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Dialog, Icon, Menu, cls, saveTable, store, useAsk } from "../calldesk/kit";
import { DECLINE_REASONS, ago, dueText, toLocalInput } from "../calldesk/callDeskUtils";
import { IMPORT_FIELDS, STATUS_TONES, buildRows, fold, guessMapping, newClientId, parsePaste, preferredText } from "./salesUtils";
import { readTable } from "./salesKit";
import { Chips, Failed, Field, Loading, useLoad, useSales } from "./shared";

const COLUMNS = ["new", "calling", "interested", "offered", "won", "lost"];

export function ProspectDialog({ item = null, onClose, onSaved, onOpen }) {
  const { call, meta, notice, teams } = useSales();
  const ask = useAsk();
  const [form, setForm] = useState({ team_name: item?.team_name || "", contact_name: item?.contact_name || "", phone: item?.phone || "", district: item?.district || "", source: item?.source || "", level: item?.level || "", preferred: preferredText(item?.preferred), note: item?.note || "", assigned_to: item?.assigned_to || "", next_call_at: item?.next_call_at ? toLocalInput(item.next_call_at) : "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const clientId = useRef(newClientId());
  const locked = item?.status === "won";
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });
  const found = useMemo(() => { const text = link.trim().toLocaleLowerCase("tr-TR"); return text ? teams.filter((team) => String(team.team_name || "").toLocaleLowerCase("tr-TR").includes(text) && (team.city_id ? Number(team.city_id) === meta.city.id : !team.city || fold(team.city) === fold(meta.city.name))).slice(0, 6) : []; }, [link, teams, meta]);
  const save = async (event) => {
    event?.preventDefault();
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const body = { ...form, assigned_to: form.assigned_to ? Number(form.assigned_to) : null, next_call_at: form.next_call_at ? new Date(form.next_call_at).toISOString() : null };
      const data = item ? await call("patch", `/prospects/${item.id}`, { body }) : await call("post", "/prospects", { body: { ...body, client_id: clientId.current } });
      notice(data.message); onSaved(data.item); onClose();
    } catch (failure) { setError(failure); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!(await ask({ title: "Aday silinsin mi?", message: `${item.team_name} ve görüşme kayıtları silinir.`, confirmLabel: "Sil", danger: true }))) return;
    try { await call("delete", `/prospects/${item.id}`); notice("Aday silindi."); onSaved(null); onClose(); } catch (failure) { setError(failure); }
  };
  const join = async (team) => { setBusy(true); try { const data = await call("post", `/prospects/${item.id}/link`, { body: { team_id: Number(team.id) } }); notice(data.message); onSaved(data.item); onClose(); } catch (failure) { setError(failure); } finally { setBusy(false); } };
  const twin = error?.code === "DUPLICATE_PHONE" ? error.details?.[0] : null;
  return (
    <Dialog title={item ? item.team_name : "Aday ekle"} wide onClose={onClose} footer={<>{item && !locked ? <button type="button" className={cls.danger} onClick={remove}>Sil</button> : null}<span className="cd-grow" /><button type="button" className={cls.btn} onClick={onClose}>Vazgeç</button><button type="button" className={cls.primary} disabled={busy || !form.team_name.trim() || !form.phone.trim()} onClick={save}>{item ? "Kaydet" : "Aday ekle"}</button></>}>
      <form className="cd-form" onSubmit={save}>
        <Field label="Takım adı"><input autoFocus={!item} className={cls.input} value={form.team_name} maxLength={160} onChange={set("team_name")} /></Field>
        <Field label="Telefon"><input className={cls.input} type="tel" inputMode="tel" value={form.phone} placeholder="05xx xxx xx xx" onChange={set("phone")} /></Field>
        <Field label="Yetkili"><input className={cls.input} value={form.contact_name} maxLength={120} onChange={set("contact_name")} /></Field>
        <Field label="İlçe">{meta.districts?.length ? <select className={cls.input} value={form.district} onChange={set("district")}><option value="">Belirtilmedi</option>{meta.districts.map((name) => <option key={name}>{name}</option>)}</select> : <input className={cls.input} value={form.district} onChange={set("district")} />}</Field>
        <Field label="Uygun gün / saat"><input className={cls.input} value={form.preferred} placeholder="Salı 21:00, Cumartesi" onChange={set("preferred")} /></Field>
        <Field label="Seviye"><select className={cls.input} value={form.level} onChange={set("level")}><option value="">Belirtilmedi</option>{meta.levels.map((name) => <option key={name}>{name}</option>)}</select></Field>
        <Field label="Nereden geldi"><select className={cls.input} value={form.source} onChange={set("source")}><option value="">Belirtilmedi</option>{[...new Set([...meta.sources, form.source].filter(Boolean))].map((name) => <option key={name}>{name}</option>)}</select></Field>
        <Field label="Sorumlu"><select className={cls.input} value={form.assigned_to} onChange={set("assigned_to")}><option value="">Sorumlu yok</option>{meta.staff.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></Field>
        <Field label="Sonraki arama"><input className={cls.input} type="datetime-local" value={form.next_call_at} onChange={set("next_call_at")} /></Field>
        <Field label="Not" wide><textarea rows={2} maxLength={1000} value={form.note} onChange={set("note")} /></Field>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1}>Kaydet</button>
      </form>
      {error ? <p className="cd-error" role="alert">{error.message} {twin?.kind === "prospect" && onOpen && twin.id !== item?.id ? <button type="button" className="cd-link" onClick={() => onOpen(twin.id)}>Adayı aç</button> : null}</p> : null}
      {locked ? <p className="cd-muted">Bu aday {item.team_name_linked || "bir takım"} olarak sistemde.</p> : item && teams.length ? (
        <details className="sd-link"><summary>Sistemdeki bir takıma bağla</summary><div className="cd-teamfield"><div className="cd-search"><Icon name="search" /><input value={link} placeholder="Takım ara" aria-label="Takım ara" onChange={(event) => setLink(event.target.value)} /></div>{found.length ? <ul>{found.map((team) => <li key={team.id}><button type="button" disabled={busy} onClick={() => join(team)}>{team.team_name}</button></li>)}</ul> : link.trim() ? <p className="cd-muted">Bu adla takım yok.</p> : null}</div></details>
      ) : null}
    </Dialog>
  );
}

const ROW_LABEL = { new: "Eklenecek", duplicate: "Zaten var", invalid: "Eksik / hatalı", dnc: "Aranmasın" };
const ROW_TONE = { new: "green", duplicate: "amber", invalid: "red", dnc: "red" };
export function ImportDialog({ onClose, onDone }) {
  const { call, meta, notice } = useSales();
  const [rows, setRows] = useState([]);
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [map, setMap] = useState({ header: false, mapping: [] });
  const [check, setCheck] = useState(null);
  const [extra, setExtra] = useState({ source: "", assigned_to: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState("");
  const input = useRef(null);
  const take = (table, title) => { if (!table.length) { setError("Dosyada satır bulunamadı."); return; } setRows(table); setName(title); setMap(guessMapping(table)); setCheck(null); setError(""); };
  const readFile = async (file) => { if (!file) return; setBusy(true); setError(""); try { take(await readTable(file), file.name); } catch (failure) { setError(failure.message || "Dosya okunamadı."); } finally { setBusy(false); } };
  const built = useMemo(() => buildRows(rows, map), [rows, map]);
  const ready = map.mapping.includes("team_name") && map.mapping.includes("phone");
  const send = async (dryRun) => {
    setBusy(true); setError("");
    try {
      // Sunucu bir seferde 1000 satır alır; uzun dosya parça parça gider.
      const total = { rows: [], counts: { new: 0, duplicate: 0, invalid: 0, dnc: 0 }, created: 0 };
      for (let start = 0; start < built.length; start += 1000) {
        const data = await call("post", "/prospects/import", { body: { rows: built.slice(start, start + 1000), dry_run: dryRun, source: extra.source, assigned_to: extra.assigned_to ? Number(extra.assigned_to) : null } }); // eslint-disable-line no-await-in-loop
        total.rows.push(...data.rows.map((row) => ({ ...row, index: row.index + start })));
        Object.keys(total.counts).forEach((key) => { total.counts[key] += data.counts[key] || 0; });
        total.created += data.created;
      }
      if (dryRun) { setCheck(total); setShow(""); } else { notice(`${total.created} aday eklendi.`); onDone(); onClose(); }
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  };
  const step = check ? 3 : rows.length ? 2 : 1;
  return (
    <Dialog title={`Aday içe aktar · ${step}/3`} wide onClose={onClose} footer={step === 1 ? <><button type="button" className={cls.btn} onClick={onClose}>Vazgeç</button><button type="button" className={cls.primary} disabled={busy || !text.trim()} onClick={() => take(parsePaste(text), "Yapıştırılan liste")}>Devam</button></> : step === 2 ? <><button type="button" className={cls.btn} onClick={() => { setRows([]); setError(""); }}>Geri</button><button type="button" className={cls.primary} disabled={busy || !ready} onClick={() => send(true)}>{busy ? "Denetleniyor…" : `${built.length} satırı denetle`}</button></> : <><button type="button" className={cls.btn} onClick={() => setCheck(null)}>Geri</button><button type="button" className={cls.primary} disabled={busy || !check.counts.new} onClick={() => send(false)}>{busy ? "Ekleniyor…" : `${check.counts.new} adayı ekle`}</button></>}>
      <div className="cd-stack">
        {step === 1 ? <>
          <div className="sd-drop" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); readFile(event.dataTransfer.files?.[0]); }}>
            <p>Excel ya da CSV dosyasını buraya bırakın</p><button type="button" className={cls.btn} disabled={busy} onClick={() => input.current.click()}>{busy ? "Okunuyor…" : "Dosya seç"}</button>
            <input ref={input} type="file" hidden accept=".xlsx,.xlsm,.csv,.tsv,.txt" aria-label="Dosya" onChange={(event) => { readFile(event.target.files?.[0]); event.target.value = ""; }} />
          </div>
          <label className="cd-field"><span>ya da listeyi yapıştırın</span><textarea rows={7} value={text} placeholder={"Yıldızlar FK\t0532 000 00 00\tAli Kaya\nMavi Şimşek 0541 000 00 00"} onChange={(event) => setText(event.target.value)} /></label>
        </> : step === 2 ? <>
          <p><b>{name}</b> · {built.length} satır. Her sütunun ne olduğunu denetleyin.</p>
          <label className="cd-check"><input type="checkbox" checked={map.header} onChange={(event) => setMap({ ...map, header: event.target.checked })} /> İlk satır başlık</label>
          <div className="cd-tablewrap"><table className="cd-table sd-map"><thead><tr>{map.mapping.map((field, index) => <th key={index}><select className={`${cls.input} cd-select`} aria-label={`${index + 1}. sütun`} value={field} onChange={(event) => setMap({ ...map, mapping: map.mapping.map((old, at) => (at === index ? event.target.value : old === event.target.value && old && old !== "note" ? "" : old)) })}><option value="">Alma</option>{IMPORT_FIELDS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></th>)}</tr></thead>
            <tbody>{rows.slice(0, map.header ? 6 : 5).map((row, at) => <tr key={at} className={map.header && at === 0 ? "is-done" : ""}>{map.mapping.map((field, index) => <td key={index} className={field ? "" : "cd-muted"}>{row[index]}</td>)}</tr>)}</tbody></table></div>
          {!ready ? <p className="cd-error">Takım adı ve telefon sütunlarını seçin.</p> : null}
          <div className="cd-form"><Field label="Hepsinin kaynağı"><select className={cls.input} value={extra.source} onChange={(event) => setExtra({ ...extra, source: event.target.value })}><option value="">Belirtilmedi</option>{meta.sources.map((item) => <option key={item}>{item}</option>)}</select></Field><Field label="Sorumlu"><select className={cls.input} value={extra.assigned_to} onChange={(event) => setExtra({ ...extra, assigned_to: event.target.value })}><option value="">Sorumlu yok</option>{meta.staff.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></Field></div>
        </> : <>
          <Chips label="Satır durumu" value={show} onChange={(value) => setShow(value === show ? "" : value)} items={Object.keys(ROW_LABEL).filter((key) => check.counts[key]).map((key) => [key, ROW_LABEL[key], check.counts[key]])} />
          <div className="cd-tablewrap sd-check"><table className="cd-table"><tbody>{check.rows.filter((row) => !show || row.status === show).slice(0, 200).map((row) => { const source = built[row.index] || {}; return <tr key={row.index}><td><b>{source.team_name || "—"}</b><small>{[source.contact_name, row.preview?.district || source.district].filter(Boolean).join(" · ")}</small></td><td>{row.preview?.phone || source.phone || "—"}</td><td><span className="cd-status"><i className={`cd-dot is-${ROW_TONE[row.status]}`} />{row.reason || ROW_LABEL[row.status]}</span></td></tr>; })}</tbody></table></div>
          {check.rows.length > 200 ? <small>İlk 200 satır gösteriliyor.</small> : null}
          {!check.counts.new ? <p className="cd-muted">Eklenecek yeni aday yok.</p> : null}
        </>}
        {error ? <p className="cd-error" role="alert">{error}</p> : null}
      </div>
    </Dialog>
  );
}

function ProspectBoard({ items, onOpen, onCall, onMove }) {
  const { meta } = useSales();
  const [over, setOver] = useState("");
  const [narrow, setNarrow] = useState("new");
  const drag = useRef(null);
  const label = (key) => meta.statuses.find((item) => item.key === key)?.label || key;
  return (
    <>
      <div className="sd-kanban__pick"><Chips label="Sütun" value={narrow} onChange={setNarrow} items={COLUMNS.map((key) => [key, label(key), items.filter((item) => item.status === key).length])} /></div>
      <div className="sd-kanban">{COLUMNS.map((key) => { const list = items.filter((item) => item.status === key); return (
        <section key={key} className={`${over === key ? "is-over" : ""}${narrow === key ? " is-shown" : ""}`} aria-label={label(key)} onDragOver={(event) => { if (key !== "won") { event.preventDefault(); setOver(key); } }} onDragLeave={() => setOver("")} onDrop={(event) => { event.preventDefault(); setOver(""); const item = drag.current; drag.current = null; if (item && item.status !== key && key !== "won") onMove(item, key); }}>
          <h4><i className={`cd-dot is-${STATUS_TONES[key]}`} />{label(key)} <b>{list.length}</b></h4>
          <ul>{list.slice(0, 60).map((item) => (
            <li key={item.id} draggable={item.status !== "won"} onDragStart={(event) => { drag.current = item; event.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => setOver("")}>
              <button type="button" className="cd-link cd-link--text" onClick={() => onOpen(item)}>{item.team_name}</button>
              <small>{[item.contact_name, item.district].filter(Boolean).join(" · ") || item.phone}</small>
              <small>{item.next_call_at ? dueText(item.next_call_at).label : item.status === "lost" ? item.lost_reason_label : item.last_call_at ? `Son arama ${ago(item.last_call_at)}` : "Hiç aranmadı"}</small>
              <div className="cd-row cd-row--between">{["won", "dnc"].includes(item.status) ? <span /> : <button type="button" className="cd-link" onClick={() => onCall(item.id)}><Icon name="phone" /> Ara</button>}{item.status === "won" ? null : <Menu label={`${item.team_name} durumu`} items={COLUMNS.filter((next) => next !== item.status && next !== "won").map((next) => ({ label: `${label(next)} yap`, onClick: () => onMove(item, next) }))} />}</div>
            </li>
          ))}</ul>
          {list.length > 60 ? <small>{list.length - 60} aday daha; tabloda süzün.</small> : !list.length ? <small>Boş</small> : null}
        </section>
      ); })}</div>
    </>
  );
}

export default function Prospects({ onCall }) {
  const { call, meta, notice } = useSales();
  const [view, setViewState] = useState(() => store.get("sales-prospect-view", "table"));
  const setView = (value) => { setViewState(value); store.set("sales-prospect-view", value); };
  const [status, setStatus] = useState("");
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [district, setDistrict] = useState("");
  const [assigned, setAssigned] = useState("");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState(null); // "import" | { item }
  const [losing, setLosing] = useState(null);
  useEffect(() => { const timer = window.setTimeout(() => { setQ(typed.trim()); setPage(1); }, 250); return () => window.clearTimeout(timer); }, [typed]);
  const list = useLoad("/prospects", view === "board" ? { view: "board", q, district, assigned } : { status, q, district, assigned, page });
  const canWrite = Boolean(meta.can?.manage);
  const data = list.data;
  const filtered = Boolean(q || district || assigned || (view === "table" && status));
  const total = Object.values(data?.counts || {}).reduce((sum, value) => sum + value, 0);
  const openById = async (id) => { try { const found = await call("get", `/contacts/prospect/${id}`); setDialog({ item: found.prospect }); } catch (failure) { notice(failure.message, "error"); } };
  const move = async (item, next, reason) => {
    if (next === "lost" && !reason) { setLosing(item); return; }
    setLosing(null);
    try { await call("patch", `/prospects/${item.id}`, { body: { status: next, lost_reason: reason } }); } catch (failure) { notice(failure.message, "error"); }
    list.reload();
  };
  const exportAll = async (kind) => {
    try { const { items } = await call("get", "/prospects/export"); await saveTable(`Adaylar ${meta.city.name}`, [["Takım", (row) => row.team_name, 200], ["Yetkili", (row) => row.contact_name, 150], ["Telefon", (row) => row.phone, 130], ["İlçe", (row) => row.district, 120], ["Durum", (row) => row.status_label, 120], ["Gün / saat", (row) => preferredText(row.preferred), 170], ["Seviye", (row) => row.level, 100], ["Kaynak", (row) => row.source, 120], ["Arama", (row) => row.attempts, 70], ["Son arama", (row) => (row.last_call_at ? toLocalInput(row.last_call_at).replace("T", " ") : ""), 140], ["Sorumlu", (row) => row.assigned_name, 140], ["Not", (row) => row.note, 260]], items, kind); } catch (failure) { notice(failure.message, "error"); }
  };
  return (
    <div className="cd-stack">
      <div className="cd-toolbar">
        <label className="cd-search sd-find"><Icon name="search" /><input value={typed} placeholder="Takım, yetkili, telefon" aria-label="Adaylarda ara" onChange={(event) => setTyped(event.target.value)} /></label>
        <select className={`${cls.input} cd-select`} aria-label="İlçe" value={district} onChange={(event) => { setDistrict(event.target.value); setPage(1); }}><option value="">Bütün ilçeler</option>{(meta.districts || []).map((name) => <option key={name}>{name}</option>)}</select>
        <select className={`${cls.input} cd-select`} aria-label="Sorumlu" value={assigned} onChange={(event) => { setAssigned(event.target.value); setPage(1); }}><option value="">Herkes</option><option value="me">Benim</option><option value="none">Sorumlusu yok</option>{meta.staff.filter((person) => person.id !== meta.me).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select>
        <div className={cls.seg} role="group" aria-label="Görünüm"><button type="button" className={cls.segBtn(view === "table")} aria-pressed={view === "table"} onClick={() => setView("table")}>Tablo</button><button type="button" className={cls.segBtn(view === "board")} aria-pressed={view === "board"} onClick={() => setView("board")}>Pano</button></div>
        <span className="cd-grow" />
        {canWrite ? <><Menu label="Dışa aktar" items={[{ label: "Excel olarak indir", icon: "download", onClick: () => exportAll("xlsx") }, { label: "CSV olarak indir", icon: "download", onClick: () => exportAll("csv") }]} /><button type="button" className={cls.btn} onClick={() => setDialog("import")}>İçe aktar</button><button type="button" className={cls.primary} onClick={() => setDialog({ item: null })}><Icon name="plus" /> Aday ekle</button></> : null}
      </div>
      {view === "table" && total ? <Chips label="Durum" value={status} onChange={(value) => { setStatus(value); setPage(1); }} items={[["", "Hepsi", total], ...meta.statuses.filter((item) => data.counts[item.key]).map((item) => [item.key, item.label, data.counts[item.key]])]} /> : null}
      {list.error && !data ? <Failed text={list.error} onRetry={list.reload} /> : !data ? <Loading /> : !data.items.length ? (
        <div className="sd-pane cd-empty"><b>{filtered ? "Bu süzgeçte aday yok" : "Henüz aday yok"}</b><p>{filtered ? "Aramayı ya da süzgeçleri değiştirin." : "Sistemde olmayan takımları tek tek ya da bir listeden ekleyin; arama sırasına kendiliğinden girer."}</p>{!filtered && canWrite ? <button type="button" className={cls.btn} onClick={() => setDialog("import")}>Listeyi içe aktar</button> : null}</div>
      ) : view === "board" ? <ProspectBoard items={data.items} onOpen={(item) => setDialog({ item })} onCall={onCall} onMove={move} /> : (
        <>
          <div className="sd-pane cd-tablewrap"><table className="cd-table sd-people"><thead><tr><th>Takım</th><th>Telefon</th><th>İlçe</th><th>Durum</th><th>Sonraki arama</th><th>Sorumlu</th><th><span className="cd-sr">İşlem</span></th></tr></thead>
            <tbody>{data.items.map((item) => { const due = item.next_call_at ? dueText(item.next_call_at) : null; return (
              <tr key={item.id}>
                <td><button type="button" className="cd-link cd-link--text" onClick={() => setDialog({ item })}>{item.team_name}</button><small>{[item.contact_name, preferredText(item.preferred)].filter(Boolean).join(" · ")}</small></td>
                <td className="sd-nowrap">{item.phone}</td><td>{item.district || <span className="cd-muted">—</span>}</td>
                <td><span className="cd-status"><i className={`cd-dot is-${STATUS_TONES[item.status]}`} />{item.status_label}</span>{item.lost_reason_label ? <small>{item.lost_reason_label}</small> : null}</td>
                <td>{due ? <span className={due.late ? "cd-error" : ""}>{due.label}</span> : <span className="cd-muted">{item.last_call_at ? `Son ${ago(item.last_call_at)}` : "Hiç aranmadı"}</span>}</td>
                <td>{item.assigned_name || <span className="cd-muted">—</span>}</td>
                <td className="is-num">{["won", "dnc"].includes(item.status) ? null : <button type="button" className={cls.btn} aria-label={`${item.team_name} takımını ara`} onClick={() => onCall(item.id)}><Icon name="phone" /> Ara</button>}</td>
              </tr>
            ); })}</tbody></table></div>
          {data.pages > 1 ? <div className="cd-row cd-row--between"><small>{data.total} aday</small><div className="cd-row"><button type="button" className={cls.btn} disabled={page <= 1} onClick={() => setPage(page - 1)}>Önceki</button><span>{page} / {data.pages}</span><button type="button" className={cls.btn} disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Sonraki</button></div></div> : null}
        </>
      )}
      {dialog === "import" ? <ImportDialog onClose={() => setDialog(null)} onDone={list.reload} /> : dialog ? <ProspectDialog key={dialog.item?.id || "new"} item={dialog.item} onClose={() => setDialog(null)} onSaved={list.reload} onOpen={openById} /> : null}
      {losing ? <Dialog title={`${losing.team_name}: neden olmadı?`} onClose={() => setLosing(null)}><div className="cd-chips">{DECLINE_REASONS.map(([key, label]) => <button key={key} type="button" className="cd-chip" onClick={() => move(losing, "lost", key)}>{label}</button>)}</div></Dialog> : null}
    </div>
  );
}
