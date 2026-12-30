// Projeler ana sayfası: proje kartları, Takip ve genel Portföy.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Empty, ErrorNote, Icon, MenuButton, OfflineNote, Segmented, Spinner, ViewHeader } from "../../components/ui";
import { useCommand, useResource } from "../../api";
import ExportButton from "../../components/ExportButton";
import { projectsListReport } from "../../lib/export/reports";
import { dueLabel, formatWhen, groupFollowups, PROJECT_STATUS_TONE } from "../../lib/projectUtils";
import { includesTr } from "../../lib/helpers";
import { Avatar, BASE, ProjectBadge, Progress, ROLE_LABEL, label, money } from "./common";
import NewProject from "./NewProject";
import Timeline from "./timeline/Timeline";
import { GlobalPortfolio } from "./Portfolio";
import { PROJECT_VIEWS, PROJECT_SORTS, sortProjects } from "../../lib/projectViews";
import MyWork from "./MyWork";
import { request } from "../../api";
import { useRun } from "./common";
import "./projHome.css";
import "./work.css";

export default function Home({ section, newProject, nonce, onSection, onOpen, go, auth }) {
  const [archived, setArchived] = useState("0");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [creating, setCreating] = useState(Boolean(newProject));
  const [view, setView] = useState(() => { try { return localStorage.getItem("projects:view") || "cards"; } catch { return "cards"; } });
  const [sort, setSort] = useState(() => { try { return localStorage.getItem("projects:sort") || "updated"; } catch { return "updated"; } });
  const chooseView = (v) => { setView(v); try { localStorage.setItem("projects:view", v); } catch { /* yoksay */ } };
  const chooseSort = (v) => { setSort(v); try { localStorage.setItem("projects:sort", v); } catch { /* yoksay */ } };
  const list = useResource(BASE, { archived });
  const follow = useResource(`${BASE}/followups`, { days: 7 });
  const searchRef = useRef(null);
  useEffect(() => { if (newProject) setCreating(true); }, [newProject, nonce]);
  useCommand("new", () => setCreating(true));
  useCommand("find", () => searchRef.current?.focus());

  const items = useMemo(() => list.data?.items || [], [list.data]);
  const meta = list.data?.meta || {};
  const run = useRun();
  const [group, setGroup] = useState(""); // "f:klasör" | "t:etiket"
  const folders = useMemo(() => [...new Set(items.map((p) => p.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr")), [items]);
  const tags = useMemo(() => [...new Set(items.flatMap((p) => p.tags || []))].sort((a, b) => a.localeCompare(b, "tr")), [items]);
  const inGroup = (p) => !group || (group.startsWith("f:") ? p.folder === group.slice(2) : (p.tags || []).includes(group.slice(2)));
  const shown = sortProjects(items.filter((p) => (!status || p.status === status) && inGroup(p) && (!q || includesTr([p.name, p.description, p.owner_name, p.folder, ...(p.tags || [])].filter(Boolean).join(" "), q))), sort);
  const archive = async (p) => {
    const r = await request({ method: "PATCH", path: `${BASE}/${p.id}`, body: { archived: !p.archived }, queue: false });
    if (run(r, p.archived ? `“${p.name}” arşivden çıkarıldı.` : `“${p.name}” arşive kaldırıldı.`)) list.reload({ quiet: true });
  };
  // Klasör varsa projeler klasör başlıklarıyla sıralanır.
  const folded = folders.length > 0 && !group ? [...folders, null].map((f) => ({ name: f, items: shown.filter((p) => (p.folder || null) === f) })).filter((g) => g.items.length) : [{ name: null, items: shown }];
  const fu = useMemo(() => groupFollowups(follow.data), [follow.data]);
  const dueCount = fu.overdueLeads.length + fu.todayLeads.length + fu.overdueSteps.length;
  const totals = items.reduce((t, p) => ({ steps: t.steps + p.stats.steps.total, done: t.done + p.stats.steps.done, leads: t.leads + p.stats.leads.total, due: t.due + p.stats.leads.due }), { steps: 0, done: 0, leads: 0, due: 0 });

  const sections = [
    { key: "projects", label: "Projeler", icon: "layers", hint: items.length ? `${items.length} proje · ${totals.done}/${totals.steps} adım` : "Süreçler ve şablonlar" },
    { key: "timeline", label: "Takvim", icon: "calendar", hint: "Dönemler, Gantt, çakışmalar" },
    { key: "followups", label: "Takip", icon: "bell", hint: dueCount ? `${fu.todayLeads.length + fu.overdueLeads.length} arama · ${fu.overdueSteps.length} geciken adım` : "Bugün aranacaklar, adımlarım" },
    { key: "portfolio", label: "Portföy", icon: "briefcase", hint: "Satışı kapananlar" },
  ];

  return (
    <div className="view view--projects">
      <ViewHeader icon="layers" title="Projeler" subtitle="Süreçlerinizi adım adım yönetin: sorumlular, sonuçlar, aranan kişiler, sorular ve portföy tek yerde.">
        {items.length > 0 && <ExportButton id="projects-list" title="Projeler"
          scopes={[{ value: "view", label: `Listedekiler (${shown.length})` }, { value: "all", label: `Tümü (${items.length})` }]}
          report={({ scope: sc }) => projectsListReport(sc === "all" ? items : shown, { filters: sc === "all" ? [] : [status && label(meta.project_statuses, status), q && `"${q}"`].filter(Boolean), statusLabel: (k) => label(meta.project_statuses, k) })} />}
        <button type="button" className="btn btn--primary" onClick={() => setCreating(true)}><Icon name="plus" /> Yeni proje</button>
      </ViewHeader>
      <nav className="acc-tabs" aria-label="Projeler bölümleri">
        {sections.map((s) => (
          <button key={s.key} type="button" className={section === s.key ? "is-active" : ""} onClick={() => onSection(s.key)}>
            <span className="acc-tabs__icon"><Icon name={s.icon} size={17} strokeWidth={2} /></span>
            <span><strong>{s.label}{s.key === "followups" && dueCount > 0 && <em className="tab-count is-alert">{dueCount}</em>}</strong><small>{s.hint}</small></span>
          </button>
        ))}
      </nav>
      <OfflineNote offline={list.offline || follow.offline} savedAt={list.savedAt || follow.savedAt} />

      {section === "projects" && (<>
        <div className="filters">
          <div className="search-box"><Icon name="search" size={14} /><input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Projelerde ara" /></div>
          <select className="select-sm" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Durum">
            <option value="">Tüm durumlar</option>
            {(meta.project_statuses || []).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          <select className="select-sm" value={sort} onChange={(e) => chooseSort(e.target.value)} aria-label="Sıralama">
            {PROJECT_SORTS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
          {(folders.length > 0 || tags.length > 0) && <select className="select-sm" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Klasör ve etiket"><option value="">Tüm klasörler</option>{folders.length > 0 && <optgroup label="Klasör">{folders.map((f) => <option key={f} value={`f:${f}`}>{f}</option>)}</optgroup>}{tags.length > 0 && <optgroup label="Etiket">{tags.map((t) => <option key={t} value={`t:${t}`}>{t}</option>)}</optgroup>}</select>}
          <span className="spacer" />
          <div className="proj-views" role="radiogroup" aria-label="Görünüm">
            {PROJECT_VIEWS.map((v) => (
              <button key={v.key} type="button" role="radio" aria-checked={view === v.key} aria-label={v.label} title={v.label} className={view === v.key ? "is-active" : ""} onClick={() => chooseView(v.key)}><Icon name={v.icon} size={15} /></button>
            ))}
          </div>
          <Segmented size="sm" value={archived} onChange={setArchived} options={[{ value: "0", label: "Etkin" }, { value: "1", label: "Arşiv", icon: "archive" }]} />
        </div>
        {dueCount > 0 && archived === "0" && (
          <button type="button" className="follow-banner" onClick={() => onSection("followups")}>
            <span className="follow-banner__icon"><Icon name="bell" size={16} /></span>
            <span><strong>Bugün takipte {fu.todayLeads.length + fu.overdueLeads.length} kişi</strong>{fu.overdueLeads.length > 0 && <> · <b className="text-red">{fu.overdueLeads.length} gecikmiş arama</b></>}{fu.overdueSteps.length > 0 && <> · {fu.overdueSteps.length} geciken adım</>}</span>
            <span className="link-btn">Takibe git →</span>
          </button>
        )}
        <ErrorNote error={list.error && !list.data ? list.error : null} onRetry={list.reload} />
        {list.loading && !list.data ? <Spinner /> : (
          (view === "list" || view === "table") ? (
            <>
              {view === "list"
                ? <div className="proj-list">{folded.map((g) => <React.Fragment key={g.name || "-"}>{folded.length > 1 && <FolderTitle g={g} />}{g.items.map((p) => <ProjectRow key={p.id} p={p} onArchive={() => archive(p)} meta={meta} onOpen={(extra) => onOpen(p.id, extra)} onOpenStep={(stepId) => onOpen(p.id, { tab: "process", step: stepId })} />)}</React.Fragment>)}</div>
                : <ProjectTable items={shown} meta={meta} onOpen={(id, extra) => onOpen(id, extra)} />}
              {!shown.length && <Empty icon="layers" title={archived === "1" ? "Arşivde proje yok" : q || status ? "Eşleşen proje yok" : "Henüz proje yok"} text={q || status ? "Süzgeçleri değiştirip yeniden deneyin." : "Yeni proje ile başlayın."} action={archived === "0" && !q && !status ? <button type="button" className="btn btn--primary" onClick={() => setCreating(true)}><Icon name="plus" /> Yeni proje</button> : null} />}
            </>
          ) : (
          <div className={`proj-grid proj-grid--${view}`}>
            {folded.map((g) => <React.Fragment key={g.name || "-"}>{folded.length > 1 && <FolderTitle g={g} />}{g.items.map((p) => <ProjectCard key={p.id} p={p} onArchive={() => archive(p)} meta={meta} compact={view === "compact"} onOpen={(extra) => onOpen(p.id, extra)} onOpenStep={(stepId) => onOpen(p.id, { tab: "process", step: stepId })} onOpenLeads={() => onOpen(p.id, { tab: "leads", kind: "customer", leadFilter: { due: "due" } })} />)}</React.Fragment>)}
            {archived === "0" && !q && !status && (
              <button type="button" className="proj-card proj-card--new" onClick={() => setCreating(true)}>
                <span className="proj-card__plus"><Icon name="plus" size={22} /></span>
                <strong>Yeni proje</strong>
                <small>Organizasyon sezonu şablonuyla 19 aşama ve 208 adım hazır gelir.</small>
              </button>
            )}
            {!shown.length && (q || status || archived === "1") && <Empty icon="layers" title={archived === "1" ? "Arşivde proje yok" : "Eşleşen proje yok"} text="Süzgeçleri değiştirip yeniden deneyin." />}
          </div>
          )
        )}
      </>)}

      {section === "timeline" && <Timeline onOpenProject={(id) => onOpen(id, { tab: "timeline" })} />}
      {section === "followups" && <Followups res={follow} fu={fu} onOpen={onOpen} statuses={meta.step_statuses} />}
      {section === "portfolio" && <GlobalPortfolio projects={items} onOpenProject={(id) => onOpen(id, { tab: "portfolio" })} />}

      {creating && <NewProject meta={meta} onClose={() => setCreating(false)} onCreated={(item) => { setCreating(false); list.reload({ quiet: true }); onOpen(item.id); }} />}
    </div>
  );
}

const endLabel = (p) => (p.end_date ? new Date(`${p.end_date}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" }) : null);
const FolderTitle = ({ g }) => <h3 className="pw-folder" style={{ gridColumn: "1 / -1" }}><Icon name="folder" size={14} /> {g.name || "Klasörsüz"} <small>{g.items.length}</small></h3>;
const PROJECT_MENU = (onOpen, p, onArchive) => [
  { label: "Süreç", icon: "list", onClick: () => onOpen({ tab: "process" }) },
  { label: "Müşteri görüşmeleri", icon: "users", onClick: () => onOpen({ tab: "leads", kind: "customer" }) },
  { label: "Tedarik görüşmeleri", icon: "handshake", onClick: () => onOpen({ tab: "leads", kind: "supplier" }) },
  { label: "Bütçe", icon: "wallet", onClick: () => onOpen({ tab: "budget" }) },
  { label: "Portföy", icon: "briefcase", onClick: () => onOpen({ tab: "portfolio" }) },
  "-",
  { label: "Ayarlar", icon: "sliders", onClick: () => onOpen({ tab: "settings" }) },
  p.access?.can_edit && { label: p.archived ? "Arşivden çıkar" : "Arşive kaldır", icon: "archive", onClick: onArchive },
];

function ProjectCard({ p, onArchive, meta, compact = false, onOpen, onOpenStep, onOpenLeads }) {
  const s = p.stats;
  const tone = PROJECT_STATUS_TONE[p.status];
  return (
    <article className={`proj-card${compact ? " proj-card--compact" : ""}`} style={{ "--pc": p.color }} onClick={() => onOpen()} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) onOpen(); }} tabIndex={0} role="button" aria-label={p.name}>
      <header className="proj-card__head">
        <ProjectBadge project={p} size={42} />
        <div className="proj-card__title">
          <strong title={p.name}>{p.name}</strong>
          <small><span className={`pill pill--xs ${tone ? `pill--${tone}` : ""}`}>{label(meta.project_statuses, p.status)}</span>{endLabel(p) ? <> · bitiş {endLabel(p)}</> : null}</small>
        </div>
        <MenuButton label="Proje kısayolları" items={PROJECT_MENU(onOpen, p, onArchive)} />
      </header>
      {p.tags?.length > 0 && !compact && <div className="pw-tags">{p.tags.map((t) => <span key={t} className="pill pill--xs">{t}</span>)}</div>}
      {p.description && !compact && <p className="proj-card__desc">{p.description}</p>}
      <div className="proj-card__progress">
        <div><strong>%{s.steps.progress}</strong><span>{s.steps.done}/{s.steps.total - s.steps.skipped} adım tamamlandı</span></div>
        <Progress value={s.steps.progress} color={p.color} />
      </div>
      <div className="proj-card__stats">
        <span className={s.steps.overdue ? "is-alert" : ""} title="Geciken adım"><Icon name="clock" size={12} /> {s.steps.overdue} geciken</span>
        <span title="Açık soru"><Icon name="help" size={12} /> {s.open_questions} soru</span>
        <button type="button" className={s.leads.due ? "is-warn" : ""} title="Bugün aranacak / gecikmiş" onClick={(e) => { e.stopPropagation(); onOpenLeads(); }}><Icon name="phone" size={12} /> {s.leads.due} aranacak</button>
        <span title="Portföy"><Icon name="briefcase" size={12} /> {s.portfolio} portföy</span>
        {s.finance && (s.finance.estimate_income || s.finance.estimate_expense) ? <button type="button" title="Tahmini net bütçe" className={s.finance.estimate_net < 0 ? "is-alert" : ""} onClick={(e) => { e.stopPropagation(); onOpen({ tab: "budget" }); }}><Icon name="wallet" size={12} /> {money(s.finance.estimate_net)}</button> : null}
      </div>
      {s.next_due && !compact && (
        <button type="button" className={`proj-card__next ${s.next_due.overdue ? "is-late" : ""}`} onClick={(e) => { e.stopPropagation(); onOpenStep(s.next_due.id); }}>
          <span>Sıradaki</span><strong>{s.next_due.title}</strong><em>{dueLabel(s.next_due.due_date)}</em>
        </button>
      )}
      <footer className="proj-card__foot">
        <Avatar name={p.owner_name || "?"} size={22} />
        <span>{p.owner_name}{p.member_count ? ` + ${p.member_count} üye` : ""}</span>
        {s.mine > 0 && <span className="pill pill--tool pill--xs">{s.mine} adım bende</span>}
        <span className="spacer" />
        <span className="pill pill--xs">{ROLE_LABEL[p.access?.role]}</span>
      </footer>
    </article>
  );
}

function ProjectRow({ p, onArchive, meta, onOpen, onOpenStep }) {
  const s = p.stats;
  const tone = PROJECT_STATUS_TONE[p.status];
  return (
    <div className="proj-row" style={{ "--pc": p.color }} role="button" tabIndex={0} onClick={() => onOpen()} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) onOpen(); }} aria-label={p.name}>
      <ProjectBadge project={p} size={36} />
      <div className="proj-row__main">
        <strong>{p.name}</strong>
        <small><span className={`pill pill--xs ${tone ? `pill--${tone}` : ""}`}>{label(meta.project_statuses, p.status)}</span>{endLabel(p) ? ` · bitiş ${endLabel(p)}` : ""}{p.owner_name ? ` · ${p.owner_name}` : ""}{p.member_count ? ` + ${p.member_count} üye` : ""}</small>
      </div>
      <div className="proj-row__progress">
        <span><strong>%{s.steps.progress}</strong> {s.steps.done}/{s.steps.total - s.steps.skipped} adım</span>
        <Progress value={s.steps.progress} color={p.color} />
      </div>
      <div className="proj-row__chips">
        {s.steps.overdue > 0 && <span className="is-alert"><Icon name="clock" size={12} /> {s.steps.overdue} geciken</span>}
        {s.open_questions > 0 && <span><Icon name="help" size={12} /> {s.open_questions} soru</span>}
        {s.leads.due > 0 && <span className="is-warn"><Icon name="phone" size={12} /> {s.leads.due} aranacak</span>}
        {s.next_due && <button type="button" className={s.next_due.overdue ? "is-alert" : ""} onClick={(e) => { e.stopPropagation(); onOpenStep(s.next_due.id); }} title={s.next_due.title}><Icon name="flag" size={12} /> {dueLabel(s.next_due.due_date)}</button>}
      </div>
      <span onClick={(e) => e.stopPropagation()} role="presentation"><MenuButton label="Proje kısayolları" items={PROJECT_MENU(onOpen, p, onArchive)} /></span>
    </div>
  );
}

const TABLE_COLS = [
  ["name", "Proje"], ["status", "Durum"], ["progress", "İlerleme"], ["overdue", "Geciken"], ["next", "Sıradaki"], ["questions", "Soru"], ["due", "Aranacak"], ["portfolio", "Portföy"], ["spend", "Gider (ödenen / plan)"], ["budget", "Tahmini net"], ["end", "Bitiş"], ["owner", "Sahip"],
];
function ProjectTable({ items, meta, onOpen }) {
  const [order, setOrder] = useState({ key: null, dir: 1 });
  const rows = useMemo(() => {
    if (!order.key) return items;
    const val = (p) => ({ name: p.name, status: label(meta.project_statuses, p.status), progress: p.stats.steps.progress, overdue: p.stats.steps.overdue, next: p.stats.next_due?.due_date || "9999", spend: p.stats.finance?.paid_expense ?? 0, questions: p.stats.open_questions, due: p.stats.leads.due, portfolio: p.stats.portfolio, budget: p.stats.finance?.estimate_net ?? 0, end: p.end_date || "9999", owner: p.owner_name || "" }[order.key]);
    return [...items].sort((a, b) => { const x = val(a); const y = val(b); return (typeof x === "number" ? x - y : String(x).localeCompare(String(y), "tr")) * order.dir; });
  }, [items, order, meta]);
  const head = (k, t) => <th key={k} className={["progress", "overdue", "questions", "due", "portfolio", "spend", "budget"].includes(k) ? "num" : ""}><button type="button" className="proj-table__sort" onClick={() => setOrder((o) => ({ key: k, dir: o.key === k ? -o.dir : 1 }))}>{t}{order.key === k ? (order.dir > 0 ? " ▲" : " ▼") : ""}</button></th>;
  if (!items.length) return null;
  return (
    <div className="table-wrap proj-table">
      <table className="table">
        <thead><tr>{TABLE_COLS.map(([k, t]) => head(k, t))}</tr></thead>
        <tbody>
          {rows.map((p) => {
            const s = p.stats;
            return (
              <tr key={p.id} className="is-clickable" onClick={() => onOpen(p.id)}>
                <td><span className="proj-table__name"><ProjectBadge project={p} size={26} /><strong>{p.name}</strong></span></td>
                <td><span className={`pill pill--xs ${PROJECT_STATUS_TONE[p.status] ? `pill--${PROJECT_STATUS_TONE[p.status]}` : ""}`}>{label(meta.project_statuses, p.status)}</span></td>
                <td className="num"><span className="proj-table__prog"><Progress value={s.steps.progress} color={p.color} /> %{s.steps.progress}</span></td>
                <td className={`num ${s.steps.overdue ? "text-red" : ""}`}>{s.steps.overdue}</td>
                <td>{s.next_due ? <button type="button" className="pw-next" title={s.next_due.title} onClick={(e) => { e.stopPropagation(); onOpen(p.id, { tab: "process", step: s.next_due.id }); }}><b className={s.next_due.overdue ? "text-red" : ""}>{dueLabel(s.next_due.due_date)}</b> {s.next_due.title}</button> : "—"}</td>
                <td className="num">{s.open_questions}</td>
                <td className="num">{s.leads.due}</td>
                <td className="num">{s.portfolio}</td>
                <td className={`num ${s.finance?.estimate_expense > 0 && s.finance.paid_expense > s.finance.estimate_expense ? "text-red" : ""}`}>{s.finance?.paid_expense || s.finance?.estimate_expense ? <>{money(s.finance.paid_expense || 0)} <small className="muted">/ {money(s.finance.estimate_expense || 0)}</small></> : "—"}</td>
                <td className={`num ${(s.finance?.estimate_net || 0) < 0 ? "text-red" : ""}`}>{s.finance && (s.finance.estimate_income || s.finance.estimate_expense) ? money(s.finance.estimate_net) : "—"}</td>
                <td>{endLabel(p) || "—"}</td>
                <td>{p.owner_name || "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Followups({ res, fu, onOpen, statuses }) {
  if (res.loading && !res.data) return <Spinner />;
  if (res.error && !res.data) return <ErrorNote error={res.error} onRetry={res.reload} />;
  const leads = [...fu.overdueLeads, ...fu.todayLeads, ...fu.upcomingLeads];
  return (
    <div className="follow-grid">
      <section className={`card ${fu.overdueLeads.length ? "due-col--alert" : ""}`}>
        <header className="card__head"><h2 className="card__title"><Icon name="phone" /> Aranacaklar</h2><span className="muted small">7 gün içinde · {leads.length}</span></header>
        {leads.length ? leads.map((l) => {
          const late = fu.overdueLeads.includes(l);
          return (
            <button key={`l${l.id}`} type="button" className="fu-row" onClick={() => onOpen(l.project_id, { tab: "leads", lead: l.id })}>
              <span className="fu-row__bar" style={{ background: l.project_color }} />
              <span className="fu-row__main"><strong>{l.name}{l.company && l.company !== l.name ? <small> · {l.company}</small> : null}</strong><small>{l.project_name} · {l.stage_label}{l.next_action ? ` · ${l.next_action}` : ""}</small></span>
              <span className={`fu-row__when ${late ? "text-red" : ""}`}>{late ? "Gecikti" : formatWhen(l.next_action_at).split(" ")[0]}<small>{new Date(l.next_action_at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</small></span>
            </button>
          );
        }) : <Empty icon="phone" title="Aranacak kimse yok" text="Görüşme sonucu girdiğinizde sonraki arama tarihi kendiliğinden buraya düşer." />}
      </section>
      <MyWork statuses={statuses} onOpen={onOpen} onChanged={() => res.reload({ quiet: true })} />
      <section className="card">
        <header className="card__head"><h2 className="card__title"><Icon name="help" /> Açık sorular</h2><span className="muted small">{fu.questions.length}</span></header>
        {fu.questions.length ? fu.questions.slice(0, 60).map((q) => (
          <button key={`q${q.id}`} type="button" className="fu-row" onClick={() => onOpen(q.project_id, { tab: "questions", question: q.id })}>
            <span className="fu-row__bar" style={{ background: q.project_color }} />
            <span className="fu-row__main"><strong>{q.question}</strong><small>{q.project_name}{q.category ? ` · ${q.category}` : ""}</small></span>
            {q.due_date && <span className="fu-row__when">{dueLabel(q.due_date)}</span>}
          </button>
        )) : <Empty icon="help" title="Açık soru yok" text="İhtiyaçlar ve müşteri soruları cevaplanınca listeden düşer." />}
      </section>
    </div>
  );
}
