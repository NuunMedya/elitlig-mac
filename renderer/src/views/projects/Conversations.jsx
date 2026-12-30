// Kişiler → Görüşmeler: projedeki bütün görüşmeler tek listede. Güne ya da kişiye
// göre gruplanır; tür, sonuç, kişi, tarih ve metinle süzülür; Excel / CSV'ye iner.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Empty, ErrorNote, Icon, MenuButton, Segmented, Spinner, useToast } from "../../components/ui";
import { get } from "../../api";
import { prettyPhone } from "../../lib/helpers";
import { addDays, dayOf, groupConversations } from "../../lib/projectInsights";
import { outcomeOf, stageOf } from "../../lib/projectUtils";
import { BASE, StagePill, dayHeading, label, saveRowsCsv, saveRowsXlsx } from "./common";
import { ConversationEntry, leadTitle } from "./LeadNotes";

const RANGES = [["", "Tüm zamanlar"], ["0", "Bugün"], ["6", "Son 7 gün"], ["29", "Son 30 gün"], ["89", "Son 90 gün"]];

/** ctx.settings: türün (müşteri / tedarik) aşama ve sonuç listeleriyle. */
export default function Conversations({ ctx, rawCtx, kind, onOpen }) {
  const toast = useToast();
  const path = `${BASE}/${ctx.project.id}/conversations`;
  const [by, setBy] = useState(() => localStorage.getItem("proj:convBy") || "day");
  const [f, setF] = useState({ q: "", type: "", outcome: "", by: "", range: "" });
  const [state, setState] = useState({ items: null, total: 0, pages: 0, page: 1 });
  const [authors, setAuthors] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = useRef(0);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const query = useCallback(() => ({ kind, q: f.q.trim(), type: f.type, outcome: f.outcome, by: f.by, from: f.range !== "" ? addDays(dayOf(new Date()), -Number(f.range)) : "", sort: by === "lead" ? "lead" : "" }), [kind, f, by]);
  const load = useCallback(async (page = 1) => {
    const mine = ++run.current;
    setBusy(true);
    const r = await get(path, { ...clean(query()), page, limit: 50 });
    if (mine !== run.current) return;
    setBusy(false);
    if (!r.ok) { setError(r.offline ? { message: "Görüşme listesi için internet bağlantısı gerekir." } : r.error); setState((s) => ({ ...s, items: s.items || [] })); return; }
    setError(null);
    setState((s) => ({ items: page === 1 ? r.data.items : [...(s.items || []), ...r.data.items.filter((x) => !s.items?.some((y) => y.id === x.id))], total: r.data.total, pages: r.data.pages, page }));
    if (page === 1) setAuthors(r.data.authors || []);
  }, [path, query]);
  useEffect(() => { const t = setTimeout(() => load(1), f.q ? 300 : 0); return () => clearTimeout(t); }, [load, f.q]);

  const exportAs = async (type) => {
    const rows = [["Tarih", "Kişi", "Firma", ...(kind === "supplier" ? ["Konu"] : []), "Telefon", "Tür", "Sonuç", "Not", "Görüşen", "Güncel aşama"]];
    for (let page = 1; page <= 40; page += 1) {
      const r = await get(path, { ...clean(query()), page, limit: 500 });
      if (!r.ok) { toast(r.error?.message || "Liste indirilemedi.", { tone: "error" }); return; }
      r.data.items.forEach((a) => rows.push([new Date(a.occurred_at).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" }), a.lead.name, a.lead.company || "", ...(kind === "supplier" ? [a.lead.item || ""] : []), prettyPhone(a.lead.phone), label(ctx.meta.activity_types, a.type), outcomeOf(ctx.settings, a.outcome)?.label || "", a.note || "", ctx.people[a.created_by]?.name || "", stageOf(ctx.settings, a.lead.stage)?.label || ""]));
      if (page >= r.data.pages) break;
    }
    const name = `${ctx.project.name}-Gorusmeler`.replace(/[\\/:*?"<>|]/g, "-");
    if (type === "csv") saveRowsCsv(name, rows); else saveRowsXlsx(name, rows, "Görüşmeler", { A: 130, B: 160, C: 160, G: 320, F: 150 });
  };
  const onChanged = (item, gone) => setState((s) => ({ ...s, items: gone ? s.items.filter((x) => x.id !== gone) : s.items.map((x) => (x.id === item.id ? { ...x, ...item } : x)), total: gone ? s.total - 1 : s.total }));
  const groups = groupConversations(state.items || [], by);
  const filtered = Object.values(f).some(Boolean);
  return (
    <>
      <div className="filters">
        <div className="search-box"><Icon name="search" size={14} /><input id="lead-search" value={f.q} onChange={set("q")} placeholder="Notlarda, kişilerde ara…" aria-label="Görüşmelerde ara" /></div>
        <select className="select-sm" value={f.range} onChange={set("range")} aria-label="Tarih">{RANGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select className="select-sm" value={f.type} onChange={set("type")} aria-label="Tür"><option value="">Tüm türler</option>{ctx.meta.activity_types.filter((t) => !t.system).map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
        <select className="select-sm" value={f.outcome} onChange={set("outcome")} aria-label="Sonuç"><option value="">Tüm sonuçlar</option>{ctx.settings.outcomes.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select>
        {authors.length > 1 && <select className="select-sm" value={f.by} onChange={set("by")} aria-label="Görüşen"><option value="">Herkes</option>{authors.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}
        <span className="spacer" />
        <Segmented size="sm" value={by} onChange={(v) => { setBy(v); localStorage.setItem("proj:convBy", v); }} options={[{ value: "day", label: "Güne göre" }, { value: "lead", label: "Kişiye göre" }]} ariaLabel="Gruplama" />
        <MenuButton icon="download" label="Görüşmeleri indir" items={[{ label: "Excel (.xlsx)", icon: "grid", onClick: () => exportAs("xlsx") }, { label: "CSV", icon: "download", onClick: () => exportAs("csv") }]} />
      </div>
      <ErrorNote error={error} onRetry={() => load(1)} />
      {!state.items ? <Spinner /> : !groups.length ? (!error && <Empty icon="message" title={filtered ? "Eşleşen görüşme yok" : "Henüz görüşme yok"} text={filtered ? "Süzgeçleri değiştirin." : "Listede bir kişinin satırını açıp ilk notu ekleyin."} />) : (
        <div className={`card card--flat pw-convlist ${busy ? "is-busy" : ""}`}>
          {groups.map((g) => (
            <section key={g.key}>
              <h3 className="pw-convlist__day">{g.day ? dayHeading(`${g.day}T12:00:00`) : <><button type="button" className="pw-who" onClick={() => onOpen(g.lead.id)}>{leadTitle({ ...g.lead, kind })}</button><StagePill stage={stageOf(ctx.settings, g.lead.stage)} small /></>}<span className="muted small">{g.items.length}</span></h3>
              <ul className="pw-convs">{g.items.map((a) => <ConversationEntry key={a.id} a={a} ctx={rawCtx} kind={kind} q={f.q} showLead={by === "day"} onOpenLead={onOpen} onChanged={onChanged} />)}</ul>
            </section>
          ))}
          <p className="muted small">{state.items.length} / {state.total} görüşme{state.page < state.pages && <> · <button type="button" className="link-btn small" disabled={busy} onClick={() => load(state.page + 1)}>{busy ? "Yükleniyor…" : "Daha eski görüşmeler"}</button></>}</p>
        </div>
      )}
    </>
  );
}
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v != null));
