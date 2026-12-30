// Yeni düzen · TEMA SEÇİMİ: beş görünümün gerçek çizimle küçük örnekleri.
import React, { useMemo } from "react";
import { THEMES, THEME_ELEMENTS } from "../../../lib/studio/graphics";
import AirThumb from "../graphics/AirThumb";

const AREA = { scorebug: [30, 24, 640, 128], ticker: [0, 950, 1010, 130], interview: [40, 806, 900, 224] };
const KLASIK_INTERVIEW = [400, 750, 1120, 279]; // klasik bant ortada durur
const DEMO = [{ name: "Can Aydın", role: "Kaptan", side: "home", team: "", image: "" }];

export default function ThemePick({ g, element }) {
  const base = g.snapshot;
  const cur = g.look.themes[element];
  const snaps = useMemo(() => THEMES.map((t) => {
    const s = { ...base, fade: null, qr: null, goal: null, info: null, sponsorMedia: null, event: null, visibility: null, themes: { ...base.themes, [element]: t.key } };
    if (element === "scorebug") return { ...s, variant: "scoreboard", subtitle: { ...base.subtitle, onAir: false }, interview: { ...base.interview, onAir: false } };
    if (element === "ticker") return { ...s, variant: "off", subtitle: { ...base.subtitle, onAir: true, mode: "ticker", rotate: false, blocks: base.subtitle.blocks.length ? base.subtitle.blocks : [{ type: "cat", tone: "puan", label: "PUAN DURUMU" }, { type: "headline", tag: "1.", text: "Örnek takım 24 puan" }] }, interview: { ...base.interview, onAir: false } };
    const people = base.interview.people.length ? base.interview.people.slice(0, 1) : [{ ...DEMO[0], team: base.match.homeName }];
    return { ...s, variant: "off", subtitle: { ...base.subtitle, onAir: false }, interview: { ...base.interview, onAir: true, since: 1, people } };
  }), [base, element]);
  return (
    <div className="sh-themes" role="radiogroup" aria-label={`${THEME_ELEMENTS.find((e) => e.key === element)?.label} teması`}>
      {THEMES.map((t, i) => (
        <button key={t.key} type="button" role="radio" aria-checked={cur === t.key} className={cur === t.key ? "is-on" : ""} title={t.hint} onClick={() => { g.beginFade(); g.setTheme(element, t.key); }}>
          <AirThumb snapshot={snaps[i]} area={element === "interview" && t.key === "klasik" ? KLASIK_INTERVIEW : AREA[element]} width={260} />
          <span>{t.label}</span>
        </button>
      ))}
    </div>
  );
}
