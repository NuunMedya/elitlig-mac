// Arama listeleri: adlandırılmış listeler, kişilere dağıtım, ilerleme ve özet.
// ListDialog başka ekranlardan da açılır (takım listeleri, görüşmeler,
// program): seçilen takımlardan yeni liste kurar ya da var olana ekler.
// Site ve masaüstünde aynıdır.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Dialog, Icon, Menu, cls, contact, load, saveTable, send, useAsk } from "./kit";
import { LIST_SOURCES, ago, lower, outcomeOf, slotShort } from "./callDeskUtils";
import { useTexts } from "./CallTexts";
import "./callDesk.css";

const ITEM_STATUS = { pending: "Bekliyor", retry: "Yeniden aranacak", done: "Tamam", skipped: "Atlandı" };

/** Yeni liste ya da var olana ekleme. teams: [{ team_id, team_name }] (boşsa hazır kaynaktan seçilir). */
export function ListDialog({ teams = null, slots = [], suggestedName = "", onClose, onDone, onNotice }) {
  const { texts } = useTexts();
  const [lists, setLists] = useState([]);
  const [staff, setStaff] = useState([]);
  const [target, setTarget] = useState("new");
  const [name, setName] = useState(suggestedName);
  const [scriptId, setScriptId] = useState("");
  const [due, setDue] = useState("");
  const [people, setPeople] = useState([]);
  const [sourceKey, setSourceKey] = useState("idle");
  const [sources, setSources] = useState(teams ? {} : null);
  const [excluded, setExcluded] = useState(() => new Set());
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    load("/call-lists", { status: "active" }).then((data) => setLists((data.items || []).filter((item) => item.kind === "list"))).catch(() => {});
    load("/call-desk/staff").then((data) => setStaff(data.items || [])).catch(() => {});
    if (!teams) load("/planning/team-lists").then((data) => setSources(data.lists || {})).catch((failure) => { setSources({}); setError(failure.message); });
  }, [teams]);
  const source = LIST_SOURCES.find((item) => item.key === sourceKey);
  const pool = useMemo(() => teams || (sources?.[sourceKey] || []), [teams, sources, sourceKey]);
  const shown = pool.filter((team) => !query || lower(team.team_name).includes(lower(query)));
  const picked = pool.filter((team) => !excluded.has(team.team_id));
  const toggle = (id) => setExcluded((all) => { const next = new Set(all); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const allShown = shown.length > 0 && shown.every((team) => !excluded.has(team.team_id));
  const save = async () => {
    const teamIds = picked.map((team) => team.team_id);
    const finalName = name.trim() || (teams ? "" : source.name);
    if (target === "new" && !finalName) { setError("Listeye bir ad yazın."); return; }
    if (!teamIds.length) { setError("En az bir takım seçin."); return; }
    setBusy(true);
    setError("");
    try {
      const data = target === "new"
        ? await send("post", "/call-lists", { name: finalName, teamIds, slots, assignTo: people, scriptId: scriptId || null, dueDate: due || null })
        : await send("post", `/call-lists/${target}/items`, { teamIds, slots, assignTo: people });
      onNotice?.(data.message);
      onDone?.(data.list);
      onClose();
    } catch (failure) { setError(failure.message); setBusy(false); }
  };
  return (
    <Dialog wide title={target === "new" ? "Yeni arama listesi" : "Listeye ekle"} onClose={onClose}
      footer={<><span className="cd-muted cd-grow">{picked.length} takım{slots.length ? ` · ${slots.length} boş saat için` : ""}</span><button type="button" className={cls.btn} onClick={onClose}>Vazgeç</button><button type="button" className={cls.primary} disabled={busy || !picked.length} onClick={save}>{target === "new" ? "Listeyi oluştur" : "Listeye ekle"}</button></>}>
      <div className="cd-form">
        {teams && lists.length ? <label><span>Liste</span><select className={cls.input} value={target} onChange={(event) => setTarget(event.target.value)}><option value="new">Yeni liste</option>{lists.map((item) => <option key={item.list_id} value={item.list_id}>{item.name}</option>)}</select></label> : null}
        {target === "new" ? <label><span>Ad</span><input className={cls.input} value={name} maxLength={120} placeholder={teams ? "ör. Bu hafta boş saatler" : source.name} onChange={(event) => setName(event.target.value)} /></label> : null}
        {!teams ? <label><span>Takımlar</span><select className={cls.input} value={sourceKey} onChange={(event) => { setSourceKey(event.target.value); setExcluded(new Set()); }}>{LIST_SOURCES.map((item) => <option key={item.key} value={item.key}>{item.label}{sources?.[item.key] ? ` (${sources[item.key].length})` : ""}</option>)}</select></label> : null}
        {target === "new" ? <label><span>Konuşma metni</span><select className={cls.input} value={scriptId} onChange={(event) => setScriptId(event.target.value)}><option value="">Duruma göre</option>{texts.scripts.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label> : null}
        {target === "new" ? <label><span>Bitiş tarihi (isteğe bağlı)</span><input type="date" className={cls.input} value={due} onChange={(event) => setDue(event.target.value)} /></label> : null}
      </div>
      {staff.length > 1 ? <div className="cd-assign"><b>Kimler arayacak?</b><div className="cd-chips">{staff.map((item) => <button key={item.id} type="button" className={`cd-chip${people.includes(item.id) ? " is-on" : ""}`} aria-pressed={people.includes(item.id)} onClick={() => setPeople(people.includes(item.id) ? people.filter((id) => id !== item.id) : [...people, item.id])}>{item.name}</button>)}</div><small className="cd-muted">{people.length > 1 ? `Takımlar ${people.length} kişiye eşit dağıtılır.` : people.length ? "Bütün takımlar bu kişiye atanır." : "Seçmezseniz listeyi herkes arayabilir."}</small></div> : null}
      {error ? <p className="cd-error" role="alert">{error}</p> : null}
      <div className="cd-pick">
        <div className="cd-row cd-row--between"><label className="cd-check"><input type="checkbox" checked={allShown} onChange={() => setExcluded((all) => { const next = new Set(all); shown.forEach((team) => (allShown ? next.add(team.team_id) : next.delete(team.team_id))); return next; })} /> Hepsi</label>{pool.length > 10 ? <label className="cd-search"><Icon name="search" /><input value={query} placeholder="Takım ara" aria-label="Takım ara" onChange={(event) => setQuery(event.target.value)} /></label> : null}</div>
        {!sources && !teams ? <p className="cd-muted">Takımlar yükleniyor…</p> : shown.length ? <ul>{shown.map((team) => <li key={team.team_id}><label className="cd-check"><input type="checkbox" checked={!excluded.has(team.team_id)} onChange={() => toggle(team.team_id)} /><span>{team.team_name}</span>{team.last_contact_at ? <small>Son görüşme {ago(team.last_contact_at)}</small> : null}</label></li>)}</ul> : <p className="cd-muted">Bu grupta takım yok. Başka bir grup seçin.</p>}
      </div>
    </Dialog>
  );
}

const Progress = ({ progress }) => <div className="cd-progress"><div className="cd-bar" aria-hidden="true"><i style={{ width: `${progress.total ? (progress.called / progress.total) * 100 : 0}%` }} /></div><small>{progress.called}/{progress.total} arandı · {progress.reached} ulaşıldı · {progress.positive} olumlu</small></div>;

function ListDetail({ listId, staff, onBack, onStart, onNotice, onOpenTeam, onChanged }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const [filter, setFilter] = useState("");
  const [distribute, setDistribute] = useState(null);
  const [rename, setRename] = useState(null);
  const ask = useAsk();
  const reload = useCallback(() => load(`/call-lists/${listId}`).then((body) => { setData(body); setError(""); }).catch((failure) => setError(failure.message)), [listId]);
  useEffect(() => { reload(); }, [reload]);
  const act = async (body, path = "/items") => {
    try { const next = await send("patch", `/call-lists/${listId}${path}`, body); setData(next); setSelected(new Set()); onChanged?.(); return true; } catch (failure) { onNotice?.(failure.message, "error"); return false; }
  };
  if (error) return <div className="cd-empty" role="alert"><b>Liste açılamadı</b><p>{error}</p><button type="button" className={cls.btn} onClick={onBack}>Listelere dön</button></div>;
  if (!data) return <p className="cd-muted cd-pad">Liste açılıyor…</p>;
  const { list, items } = data;
  const shown = items.filter((item) => !filter || (filter === "open" ? ["pending", "retry"].includes(item.status) : filter === "positive" ? ["interested", "other_slot"].includes(item.outcome) : item.outcome === filter || item.status === filter));
  const ids = [...selected];
  const remove = async () => { if (await ask({ title: "Liste silinsin mi?", message: "Yapılan görüşmelerin kayıtları silinmez.", confirmLabel: "Sil", danger: true })) { try { await send("delete", `/call-lists/${listId}`); onNotice?.("Liste silindi."); onChanged?.(); onBack(); } catch (failure) { onNotice?.(failure.message, "error"); } } };
  const download = (kind) => saveTable(list.name, [["Takım", (row) => row.team_name, 190], ["Yetkili", (row) => contact(data.teams, row.team_id).name || "", 150], ["Telefon", (row) => contact(data.teams, row.team_id).phone || "", 120], ["Sorumlu", (row) => row.assigned_name, 120], ["Durum", (row) => ITEM_STATUS[row.status], 120], ["Sonuç", (row) => (row.outcome ? outcomeOf(row.outcome).label : ""), 120], ["Deneme", (row) => row.attempts, 80], ["Arayan", (row) => row.called_by_name, 120]], items, kind).catch(() => onNotice?.("Dosya kaydedilemedi. Yeniden deneyin.", "error"));
  return (
    <div className="cd-listview">
      <div className="cd-toolbar">
        <button type="button" className={cls.icon} aria-label="Listelere dön" onClick={onBack}><Icon name="chevronLeft" /></button>
        <div className="cd-grow"><h2>{list.name}</h2><small className="cd-muted">{[list.created_by_name, list.due_date ? `Bitiş ${slotShort({ date: list.due_date, hour: 0 }).replace(/ 00:00$/, "")}` : "", list.status === "done" ? "Tamamlandı" : ""].filter(Boolean).join(" · ")}</small></div>
        {list.status === "active" && list.progress.remaining ? <button type="button" className={cls.primary} onClick={() => onStart(list.list_id)}><Icon name="phone" /> Aramaya başla</button> : null}
        <Menu label="Liste işlemleri" items={[
          { label: "Adını değiştir", icon: "edit", onClick: () => setRename(list.name) },
          staff.length > 1 && { label: "Kişilere dağıt", icon: "users", onClick: () => setDistribute([]) },
          { label: "Excel indir", icon: "download", onClick: () => download("xlsx") },
          { label: "CSV indir", icon: "download", onClick: () => download("csv") },
          { label: list.status === "done" ? "Yeniden aç" : "Tamamla", icon: "check", onClick: () => act({ status: list.status === "done" ? "active" : "done" }, "") },
          { label: "Listeyi sil", icon: "trash", danger: true, onClick: remove },
        ]} />
      </div>
      <Progress progress={list.progress} />
      {list.people.length ? <ul className="cd-people">{list.people.map((person) => <li key={person.id}><b>{person.name}</b><small>{person.called}/{person.total} arandı · {person.positive} olumlu</small></li>)}{list.unassigned ? <li><b>Sorumlusuz</b><small>{list.unassigned} takım</small></li> : null}</ul> : null}
      <div className="cd-chips" role="group" aria-label="Süz">{[["", "Hepsi"], ["open", "Aranacak"], ["positive", "Olumlu"], ["no_answer", "Cevap yok"], ["declined", "İstemiyor"]].map(([key, text]) => <button key={key} type="button" className={`cd-chip${filter === key ? " is-on" : ""}`} aria-pressed={filter === key} onClick={() => setFilter(key)}>{text}</button>)}</div>
      {ids.length ? <div className="cd-bulk"><b>{ids.length} takım</b>{staff.length > 1 ? <select className={`${cls.input} cd-select`} value="" aria-label="Seçilenleri ata" onChange={(event) => act({ action: "assign", itemIds: ids, assignedTo: event.target.value === "none" ? null : event.target.value })}><option value="" disabled>Ata…</option>{staff.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}<option value="none">Sorumluyu kaldır</option></select> : null}<button type="button" className={cls.btn} onClick={() => act({ action: "skip", itemIds: ids })}>Atla</button><button type="button" className={cls.btn} onClick={() => act({ action: "reopen", itemIds: ids })}>Yeniden sıraya al</button><button type="button" className={cls.danger} onClick={() => act({ action: "remove", itemIds: ids })}>Listeden çıkar</button></div> : null}
      <div className="cd-tablewrap"><table className="cd-table cd-listtable"><thead><tr><th><input type="checkbox" aria-label="Hepsini seç" checked={shown.length > 0 && shown.every((item) => selected.has(item.item_id))} onChange={(event) => setSelected(event.target.checked ? new Set(shown.map((item) => item.item_id)) : new Set())} /></th><th>Takım</th><th>Sonuç</th><th>Sorumlu</th><th>Son arama</th></tr></thead>
        <tbody>{shown.map((item) => <tr key={item.item_id} className={["done", "skipped"].includes(item.status) ? "is-done" : ""}>
          <td><input type="checkbox" aria-label={`${item.team_name} seç`} checked={selected.has(item.item_id)} onChange={() => setSelected((all) => { const next = new Set(all); if (next.has(item.item_id)) next.delete(item.item_id); else next.add(item.item_id); return next; })} /></td>
          <td><button type="button" className="cd-link cd-link--text" onClick={() => onOpenTeam?.(item.team_id)}>{item.team_name}</button>{item.slots.length ? <small>{item.slots.slice(0, 2).map(slotShort).join(", ")}{item.slots.length > 2 ? ` +${item.slots.length - 2}` : ""}</small> : null}</td>
          <td>{item.outcome ? <span className="cd-status"><i className={`cd-dot is-${outcomeOf(item.outcome).tone}`} />{outcomeOf(item.outcome).label}{item.attempts > 1 ? ` (${item.attempts})` : ""}</span> : <span className="cd-muted">{ITEM_STATUS[item.status]}</span>}</td>
          <td>{item.assigned_name || <span className="cd-muted">–</span>}</td><td>{item.called_at ? <>{ago(item.called_at)}<small>{item.called_by_name}</small></> : <span className="cd-muted">–</span>}</td>
        </tr>)}</tbody></table>{!shown.length ? <p className="cd-muted cd-pad">Bu süzgeçte takım yok.</p> : null}</div>
      {distribute ? (
        <Dialog title="Kişilere dağıt" onClose={() => setDistribute(null)} footer={<><button type="button" className={cls.btn} onClick={() => setDistribute(null)}>Vazgeç</button><button type="button" className={cls.primary} disabled={!distribute.length} onClick={async () => { if (await act({ action: "distribute", people: distribute })) setDistribute(null); }}>Dağıt</button></>}>
          <p className="cd-muted">Aranmamış {list.progress.remaining} takım seçtiğiniz kişilere eşit bölünür.</p>
          <div className="cd-chips">{staff.map((person) => <button key={person.id} type="button" className={`cd-chip${distribute.includes(person.id) ? " is-on" : ""}`} aria-pressed={distribute.includes(person.id)} onClick={() => setDistribute(distribute.includes(person.id) ? distribute.filter((id) => id !== person.id) : [...distribute, person.id])}>{person.name}</button>)}</div>
        </Dialog>
      ) : null}
      {rename !== null ? <Dialog title="Listenin adı" onClose={() => setRename(null)} footer={<><button type="button" className={cls.btn} onClick={() => setRename(null)}>Vazgeç</button><button type="button" className={cls.primary} disabled={!rename.trim()} onClick={async () => { if (await act({ name: rename }, "")) setRename(null); }}>Kaydet</button></>}><input className={cls.input} value={rename} maxLength={120} aria-label="Liste adı" onChange={(event) => setRename(event.target.value)} /></Dialog> : null}
    </div>
  );
}

export default function CallLists({ onStart, onNotice, onOpenTeam, onBack, refreshKey = 0 }) {
  const [lists, setLists] = useState(null);
  const [error, setError] = useState("");
  const [staff, setStaff] = useState([]);
  const [status, setStatus] = useState("active");
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const reload = useCallback(() => load("/call-lists").then((data) => { setLists(data.items || []); setError(""); }).catch((failure) => setError(failure.message)), []);
  useEffect(() => { reload(); }, [reload, refreshKey]);
  useEffect(() => { load("/call-desk/staff").then((data) => setStaff(data.items || [])).catch(() => {}); }, []);
  const shown = (lists || []).filter((item) => item.status === status);
  if (openId) return <div className="cd-scope"><ListDetail listId={openId} staff={staff} onBack={() => { setOpenId(null); reload(); }} onStart={onStart} onNotice={onNotice} onOpenTeam={onOpenTeam} onChanged={reload} /></div>;
  return (
    <div className="cd-scope cd-listview">
      <div className="cd-toolbar">
        {onBack ? <button type="button" className={cls.icon} aria-label="Arama masasına dön" onClick={onBack}><Icon name="chevronLeft" /></button> : null}
        <h2 className="cd-grow">Arama listeleri</h2>
        <div className={cls.seg} role="group" aria-label="Durum">{[["active", "Sürüyor"], ["done", "Tamamlanan"]].map(([key, text]) => <button key={key} type="button" className={cls.segBtn(status === key)} aria-pressed={status === key} onClick={() => setStatus(key)}>{text}</button>)}</div>
        <button type="button" className={cls.primary} onClick={() => setCreating(true)}><Icon name="plus" /> Yeni liste</button>
      </div>
      {error ? <div className="cd-empty" role="alert"><b>Listeler yüklenemedi</b><p>{error}</p><button type="button" className={cls.btn} onClick={reload}>Yeniden dene</button></div> : !lists ? <p className="cd-muted cd-pad">Yükleniyor…</p> : !shown.length ? (
        <div className="cd-empty"><b>{status === "active" ? "Süren arama listesi yok" : "Tamamlanan liste yok"}</b><p>{status === "active" ? "Yeni kayıtlar, maçı azalanlar gibi gruplardan liste kurun ve ekibe dağıtın." : "Bitirdiğiniz listeler özetiyle burada kalır."}</p></div>
      ) : (
        <ul className="cd-cards">{shown.map((item) => (
          <li key={item.list_id}>
            <button type="button" className="cd-cards__main" onClick={() => setOpenId(item.list_id)}><b>{item.name}</b><small>{[item.people.length ? item.people.map((person) => person.name.split(" ")[0]).join(", ") : item.created_by_name, item.due_date ? `Bitiş ${slotShort({ date: item.due_date, hour: 0 }).replace(/ 00:00$/, "")}` : ago(item.created_at)].filter(Boolean).join(" · ")}</small><Progress progress={item.progress} /></button>
            {item.status === "active" && item.progress.remaining ? <button type="button" className={cls.btn} onClick={() => onStart(item.list_id)}><Icon name="phone" /> Ara</button> : null}
          </li>
        ))}</ul>
      )}
      {creating ? <ListDialog onClose={() => setCreating(false)} onNotice={onNotice} onDone={(list) => { reload(); if (list) setOpenId(list.list_id); }} /> : null}
    </div>
  );
}
