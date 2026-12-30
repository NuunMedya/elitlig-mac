// Gol, kart ve değişiklik bildirimleri: biçim, boy ve yer. Ekranın ne kadarını kapladığı örnekte görünür.
//   <NoticeControls g={g} width={300} />   (Grafik paneli ve Ayarlar › Grafik paketi ortak kullanır)
import React, { useMemo, useState } from "react";
import { CARD_FORMS, GOAL_FORMS, NOTICE_POS, SIZE_MAX, SIZE_MIN, noticeShare } from "../../../lib/studio/graphics";
import AirThumb from "./AirThumb";
import { previewOf } from "./previews";
import "./packages.css";

export const Pick = ({ label, value, options, onChange }) => (
  <div className="gpn-row"><span>{label}</span>
    <div className="gpn-seg" role="group" aria-label={label}>{options.map(([k, l]) => <button key={k} type="button" className={value === k ? "is-on" : ""} aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}</div>
  </div>
);

const FULL = [0, 0, 1920, 1080];
export default function NoticeControls({ g, width = 300 }) {
  const n = g.look.notices;
  const goalOn = g.look.goalCard;
  const [show, setShow] = useState("goal"); // örnekte gösterilen
  const snap = useMemo(() => {
    const p = previewOf(g.baseSnapshot, g.package, "goal", { notices: n }).snapshot;
    return { ...p, variant: ["scoreboard", "scoreboardv2", "bottomboard"].includes(g.scorebugVariant) ? g.scorebugVariant : "scoreboard", goal: show === "goal" && goalOn ? p.goal : null, event: show === "card" ? { ...p.goal, kind: "yellow", label: "SARI KART", title: "Sarı kart", player: "MERT KILIÇ", name: "Mert Kılıç" } : null };
  }, [g.baseSnapshot, g.package, g.scorebugVariant, n, goalOn, show]);
  const text = show === "goal"
    ? goalOn ? <>Gol bildirimi ekranın <b>%{noticeShare(n, "goal")}</b> kadarını kaplar{n.goal === "buyuk" ? ", başta bir an boydan boya şerit geçer" : ""}.</> : "Gol girilince ekranda bildirim çıkmaz."
    : n.card === "yok" ? "Kart ve değişiklik ekranda gösterilmez." : n.card === "satir" ? "Skorbordun yanında kısa bir yazı çıkar, fotoğraf gösterilmez." : <>Kart ve değişiklik bildirimi ekranın <b>%{noticeShare(n, "card")}</b> kadarını kaplar.</>;
  return (
    <div className="gpn">
      <AirThumb snapshot={snap} area={FULL} width={width} />
      <p className="gpn-share" aria-live="polite">{text}</p>
      <Pick label="Gol" value={goalOn ? n.goal : "yok"} options={[...GOAL_FORMS, ["yok", "Kapalı"]]} onChange={(k) => { setShow("goal"); if (k === "yok") g.setLook({ goalCard: false }); else { if (!goalOn) g.setLook({ goalCard: true }); g.setNotices({ goal: k }); } }} />
      <Pick label="Kart ve değişiklik" value={n.card} options={CARD_FORMS} onChange={(k) => { setShow("card"); g.setNotices({ card: k }); }} />
      <label className="gpn-row is-range"><span>Boy <b>%{n.size}</b></span><input type="range" min={SIZE_MIN} max={SIZE_MAX} step={5} value={n.size} onChange={(e) => g.setNotices({ size: Number(e.target.value) })} /></label>
      <Pick label="Yer" value={n.pos} options={NOTICE_POS} onChange={(k) => g.setNotices({ pos: k })} />
    </div>
  );
}
