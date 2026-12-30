// Yayın grafikleri · LED EKRAN grafikleri (A1'in LED sekmesine gömülür):
//   LED içerik modu (PUT led-status), paketin LED görünümü, maçın enleri,
//   LED sponsoru.
//
//   <LedGraphicsPanel g={g} live={live} embedded? />
import React from "react";
import { Icon } from "../../../components/ui";
import { LED_MODES } from "../../../lib/studio/graphics/variants";
import HighlightsDesk from "../manage/HighlightsDesk";
import { DeskError, GraphicsTabShell, GxCard, useDeskPolling } from "./parts";

function LedBody({ g, live }) {
  const desk = g.desk;
  return (
    <div className="mg-stack">
      <DeskError desk={desk} />
      <GxCard title="LED ekranda ne görünsün" icon="grid">
        <div className="mg-modes">
          {LED_MODES.map((m) => (
            <button key={m.key} type="button" className={`mg-mode is-led${g.ledMode === m.key ? " is-on" : ""}`} disabled={g.busy} onClick={() => g.setLedMode(m.key)} aria-pressed={g.ledMode === m.key}>
              <strong>{g.ledMode === m.key && <span className="mg-live__dot" />}{m.label}</strong><small>{m.hint}</small>
            </button>
          ))}
        </div>
      </GxCard>
      <div className="mg-grid2">
        <GxCard title="LED görünümü" icon="palette">
          <p className="mg-muted">{g.package ? `“${g.package.name}” grafik paketinin renklerini ve yazı tipini kullanıyor.` : "Bu maçta grafik paketi seçilmedi; LED sitedeki renklerini kullanıyor."}</p>
          <p className="mg-muted mg-small">Değiştirmek için Grafik panelinden paket seç.</p>
        </GxCard>
        <GxCard title="LED sponsoru" icon="handshake">
          <p className="mg-muted">“Marka / sponsor” içeriğinde gösterilecek sponsor. Seçince LED ekran sponsor görünümüne geçer.</p>
          <select value={desk.state.led?.sponsorId || ""} disabled={desk.saving || desk.loading} onChange={async (e) => {
            const sid = e.target.value ? Number(e.target.value) : null;
            const ok = await desk.save({ led: { sponsorId: sid } }, sid ? null : "LED sponsoru kaldırıldı.");
            if (ok && sid) await g.setLedMode("sponsor");
          }}>
            <option value="">Elit Lig marka ekranı</option>
            {desk.sponsors.filter((s) => s.placements?.includes("led_screen")).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </GxCard>
      </div>
      <HighlightsDesk matchId={g.matchId} match={live?.match} live={live} />
    </div>
  );
}

export default function LedGraphicsPanel({ g, live, embedded = false }) {
  useDeskPolling(g);
  if (embedded) return g?.matchId ? <LedBody g={g} live={live} /> : null;
  return (
    <GraphicsTabShell g={g} title="LED ekran grafikleri" icon="grid">
      {g?.matchId && <LedBody g={g} live={live} />}
    </GraphicsTabShell>
  );
}
