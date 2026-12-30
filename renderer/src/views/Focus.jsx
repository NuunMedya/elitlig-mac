// Odak Sayacı: pomodoro, geri sayım ve kronometre. Sayaç ana süreçte çalışır;
// pencere kapalıyken de menü çubuğunda kalan süre görünür, bitince bildirim gelir.
// Konu Yapılacaklar'dan seçilebilir; biten turlar sunucuya da yazılır ve
// istatistik bütün cihazların turlarını gösterir (lib/focusSync.js).
import React, { useEffect, useMemo, useState } from "react";
import { Field, Icon, Modal, Segmented, Spinner, ViewHeader, isMac, useResult } from "../components/ui";
import { formatClock, formatDate, formatTime, includesTr } from "../lib/helpers";
import { get, patch, useResource } from "../api";
import { lastDays, minutesText, weeklyTotals } from "../lib/focusStats";
import "./focus.css";

const PHASES = [{ value: "focus", label: "Odak" }, { value: "short", label: "Kısa mola" }, { value: "long", label: "Uzun mola" }];

/** Yapılacaklar'dan iş seçme penceresi. */
function TaskPicker({ onPick, onClose }) {
  const [tasks, setTasks] = useState(null);
  const [q, setQ] = useState("");
  useEffect(() => { get("/api/todos", { view: "mine" }).then((r) => setTasks(r.ok ? (r.data?.items || []).filter((t) => t.status !== "done" && !(t.project?.held && !t.dueAt)) : [])); }, []);
  const shown = (tasks || []).filter((t) => !q.trim() || includesTr(`${t.title} ${t.project?.name || ""}`, q)).sort((a, b) => (Date.parse(a.dueAt) || Infinity) - (Date.parse(b.dueAt) || Infinity) || 0).slice(0, 50);
  return (
    <Modal title="Hangi işe odaklanacaksınız?" width={440} onClose={onClose}>
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="İş ara" aria-label="İş ara" onKeyDown={(e) => { if (e.key === "Enter" && shown[0]) onPick(shown[0]); }} />
      <div className="fc-pick">
        {tasks === null ? <Spinner /> : !shown.length ? <p className="muted">{q ? "Eşleşen iş yok." : "Açık iş yok."}</p> : shown.map((t) => (
          <button key={t.id} type="button" onClick={() => onPick(t)}><strong>{t.title}</strong><small>{[t.project?.name, t.dueAt ? formatDate(t.dueAt, { day: "numeric", month: "short" }) : null].filter(Boolean).join(" · ")}</small></button>
        ))}
      </div>
    </Modal>
  );
}

function Stats() {
  const [mode, setMode] = useState("day");
  const res = useResource("/api/tools/focus?days=84");
  useEffect(() => {
    const again = () => res.reload({ quiet: true });
    window.addEventListener("elitlig:focus-saved", again);
    return () => window.removeEventListener("elitlig:focus-saved", again);
  }, [res.reload]); // eslint-disable-line react-hooks/exhaustive-deps
  const data = res.data;
  const bars = useMemo(() => (!data ? [] : mode === "week" ? weeklyTotals(data.daily, 12) : lastDays(data.daily, 7)), [data, mode]);
  if (!data) return res.loading ? <section className="card"><Spinner /></section> : null;
  const max = Math.max(1, ...bars.map((b) => b.minutes));
  return (
    <section className="card">
      <div className="fc-head"><h3 className="card__title">İstatistik</h3><Segmented value={mode} onChange={setMode} size="sm" options={[{ value: "day", label: "7 gün" }, { value: "week", label: "12 hafta" }]} /></div>
      <div className="focus-mini">
        <div><strong>{minutesText(data.totals.week)}</strong><span>bu hafta</span></div>
        <div><strong>{data.totals.streak}</strong><span>gün üst üste</span></div>
      </div>
      <ol className="fc-bars" aria-label={mode === "week" ? "Haftalık odak dakikaları" : "Günlük odak dakikaları"}>
        {bars.map((b, i) => <li key={b.day} title={`${b.label}: ${minutesText(b.minutes)}`} className={i === bars.length - 1 ? "is-now" : ""}><span style={{ height: `${(b.minutes / max) * 100}%` }} />{(mode === "day" || i % 3 === 2) && <small>{b.short}</small>}</li>)}
      </ol>
      {data.top.length > 0 && <ul className="focus-history">{data.top.slice(0, 5).map((t) => <li key={t.label}><span className="fc-label">{t.label}</span><strong>{minutesText(t.minutes)}</strong></li>)}</ul>}
    </section>
  );
}

export default function Focus() {
  const result = useResult();
  const [picking, setPicking] = useState(false);
  const [s, setS] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    window.elitlig.focus.state().then(setS);
    return window.elitlig.focus.onState(setS);
  }, []);
  useEffect(() => {
    const onKey = (e) => {
      if (e.target?.closest?.("input, textarea, select, button")) return;
      if (e.code === "Space") { e.preventDefault(); window.elitlig.focus.command("toggle"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  if (!s) return null;

  const cmd = (name, args) => window.elitlig.focus.command(name, args).then(setS);
  const stopwatch = s.mode === "stopwatch";
  const shown = stopwatch ? s.elapsedMs : s.remainingMs;
  const progress = stopwatch || !s.totalMs ? 0 : 1 - s.remainingMs / s.totalMs;
  const R = 120;
  const C = 2 * Math.PI * R;
  const todayHistory = (s.history || []).filter((h) => new Date(h.at).toDateString() === new Date().toDateString()).reverse();

  return (
    <div className="view view--focus">
      <ViewHeader icon="timer" title="Odak Sayacı" subtitle={`Boşluk tuşu başlatır/duraklatır. Sayaç ${isMac() ? "menü çubuğunda" : "bildirim alanında (sistem tepsisi)"} da görünür.`}>
        <Segmented value={s.mode} onChange={(mode) => cmd("mode", { mode })} size="sm" options={[{ value: "pomodoro", label: "Pomodoro" }, { value: "timer", label: "Geri sayım" }, { value: "stopwatch", label: "Kronometre" }]} />
        <button type="button" className="icon-btn" title="Süreler" onClick={() => setSettingsOpen((v) => !v)}><Icon name="sliders" /></button>
      </ViewHeader>

      <div className="focus-layout">
        <section className={`focus-dial focus-dial--${s.phase} ${s.running ? "is-running" : ""}`}>
          {s.mode === "pomodoro" && <Segmented value={s.phase} onChange={(phase) => cmd("phase", { phase })} size="sm" options={PHASES} />}
          <svg viewBox="0 0 280 280" className="focus-ring" aria-hidden="true">
            <circle cx="140" cy="140" r={R} className="focus-ring__track" />
            {!stopwatch && <circle cx="140" cy="140" r={R} className="focus-ring__bar" strokeDasharray={C} strokeDashoffset={C * (1 - progress)} transform="rotate(-90 140 140)" />}
          </svg>
          <div className="focus-time">
            <strong>{formatClock(shown, stopwatch)}</strong>
            <span>{s.mode === "pomodoro" ? `${PHASES.find((p) => p.value === s.phase)?.label} · ${s.round}. tur` : stopwatch ? "Kronometre" : "Geri sayım"}</span>
            {s.running && s.endsAt && <small>Bitiş {formatTime(s.endsAt)}</small>}
          </div>
          <div className="fc-task">
            <input className="focus-label" value={s.label} onChange={(e) => cmd("label", { label: e.target.value })} placeholder="Ne üzerinde çalışıyorsunuz?" aria-label="Odak konusu" />
            {s.todoId && <button type="button" className="icon-btn" title="İşi tamamla" aria-label="İşi tamamla" onClick={async () => { if (result(await patch(`/api/todos/${s.todoId}`, { status: "done" }), "İş tamamlandı.")) { cmd("label", { label: "" }); window.dispatchEvent(new Event("elitlig:todos-changed")); } }}><Icon name="check" /></button>}
            <button type="button" className={`icon-btn${s.todoId ? " is-on" : ""}`} title="Yapılacaklardan iş seç" aria-label="Yapılacaklardan iş seç" onClick={() => setPicking(true)}><Icon name="list" /></button>
          </div>
          <div className="focus-controls">
            <button type="button" className="icon-btn icon-btn--lg" title="Sıfırla" onClick={() => cmd("reset")}><Icon name="rotate" size={20} /></button>
            <button type="button" className="focus-play" onClick={() => cmd("toggle")} aria-label={s.running ? "Duraklat" : "Başlat"}><Icon name={s.running ? "pause" : "play"} size={30} /></button>
            {stopwatch ? (
              <button type="button" className="icon-btn icon-btn--lg" title="Tur" disabled={!s.running} onClick={() => cmd("lap")}><Icon name="flag" size={20} /></button>
            ) : (
              <button type="button" className="icon-btn icon-btn--lg" title="Atla" disabled={s.mode !== "pomodoro"} onClick={() => cmd("skip")}><Icon name="skip" size={20} /></button>
            )}
          </div>
          {stopwatch && s.laps?.length > 0 && (
            <ol className="laps">{s.laps.map((lap, i) => <li key={i}><span>Tur {s.laps.length - i}</span><strong>{formatClock(lap, true)}</strong></li>)}</ol>
          )}
        </section>

        <aside className="focus-side">
          {settingsOpen && (
            <section className="card">
              <h3 className="card__title">Süreler (dakika)</h3>
              <div className="form-grid">
                {[["focus", "Odak"], ["short", "Kısa mola"], ["long", "Uzun mola"], ["longEvery", "Uzun mola her … turda"], ["timer", "Geri sayım"]].map(([key, label]) => (
                  <Field key={key} label={label}><input type="number" min="1" max="600" defaultValue={s.settings[key]} onBlur={(e) => cmd("settings", { [key]: e.target.value })} /></Field>
                ))}
              </div>
            </section>
          )}
          <section className="card">
            <h3 className="card__title">Bugün</h3>
            <div className="focus-mini">
              <div><strong>{s.stats.sessions}</strong><span>tur</span></div>
              <div><strong>{s.stats.minutes}</strong><span>dakika</span></div>
            </div>
            {todayHistory.length > 0 && (
              <ul className="focus-history">{todayHistory.map((h, i) => <li key={i}><span>{formatTime(h.at)}</span><span>{h.label || "Odak"}</span><strong>{h.minutes} dk</strong></li>)}</ul>
            )}
          </section>
          <Stats />
          <section className="card">
            <h3 className="card__title">Maç süresi</h3>
            <p className="muted small">Halı saha maçı için hızlı geri sayım:</p>
            <div className="row-gap">
              {[20, 25, 30, 45].map((m) => <button key={m} type="button" className="btn btn--sm" onClick={async () => { await cmd("mode", { mode: "timer" }); await cmd("settings", { timer: m }); cmd("start"); }}>{m} dk</button>)}
            </div>
          </section>
        </aside>
      </div>
      {picking && <TaskPicker onClose={() => setPicking(false)} onPick={(t) => { cmd("label", { label: t.title, todoId: t.id }); setPicking(false); }} />}
    </div>
  );
}
