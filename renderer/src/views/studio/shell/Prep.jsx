// Yeni düzen · HAZIRLIK: yayından önce neyin eksik olduğunu söyler, her satır kendi düzeltme düğmesiyle.
import React, { useEffect, useState } from "react";
import { Icon } from "../../../components/ui";
import { BAD, STATUS_TEXT, SourceThumb } from "../SourcesPanel";

const CAPTURE = new Set(["camera", "phone", "ingest", "stream", "screen", "window", "region"]);

function useOnline() {
  const [on, setOn] = useState(() => navigator.onLine !== false);
  useEffect(() => {
    const f = () => setOn(navigator.onLine !== false);
    window.addEventListener("online", f); window.addEventListener("offline", f);
    return () => { window.removeEventListener("online", f); window.removeEventListener("offline", f); };
  }, []);
  return on;
}

export function prepChecks({ ctx, online }) {
  const { config, runtimeRef } = ctx.sourcesUi;
  const yt = ctx.broadcastUi.yt.config || {};
  const cams = config.sources.filter((s) => CAPTURE.has(s.kind));
  const statusOf = (s) => runtimeRef.current?.get(s.id)?.status;
  const bad = cams.filter((s) => BAD.includes(statusOf(s)));
  const wait = cams.filter((s) => statusOf(s) !== "live" && !bad.includes(s));
  const micBad = ["error", "denied", "missing", "ended", "off"].includes(ctx.mixer?.micStatus?.status);
  const M = ctx.event;
  return [
    ctx.match
      ? { key: "mac", ok: true, title: `${M.homeName} – ${M.awayName}`, note: "Skor, kadro ve olaylar bu maça yazılır.", act: "Değiştir" }
      : { key: "mac", ok: false, title: "Maç seçilmedi", note: "Skorbord ve kadro için bugünün maçını seç.", act: "Maç seç" },
    !cams.length ? { key: "kamera", ok: false, title: "Kamera eklenmedi", note: "En az bir görüntü kaynağı gerekli.", act: "Kamera ekle" }
      : bad.length ? { key: "kamera", ok: false, title: `${bad[0].name}: ${STATUS_TEXT[statusOf(bad[0])] || "görüntü yok"}`, note: bad.length > 1 ? `${bad.length} kaynakta görüntü yok.` : "Kabloyu ve kamera iznini kontrol et.", act: "Kameralar" }
        : wait.length ? { key: "kamera", ok: false, title: `${wait[0].name} bağlanıyor`, note: "Görüntü gelince burası yeşile döner.", act: "Kameralar" }
        : { key: "kamera", ok: true, title: cams.every((s) => s.kind === "camera") ? `${cams.length} kamera hazır` : `${cams.length} görüntü kaynağı hazır`, note: cams.map((s) => s.name).slice(0, 4).join(", "), act: "Kameralar" },
    micBad ? { key: "mik", ok: false, title: "Mikrofona ulaşılamıyor", note: "Bağlantıyı ve mikrofon iznini kontrol et.", act: "Ses ayarları" }
      : ctx.mic.muted ? { key: "mik", ok: false, title: "Mikrofon kapalı", note: "Sesin yayına gitmez.", act: "Mikrofonu aç" }
        : { key: "mik", ok: true, title: "Mikrofon açık", note: ctx.mixer?.micStatus?.label || "Ses seviyesini Ses panelinden izleyebilirsin.", act: "Ses" },
    yt.configured ? { key: "yt", ok: true, title: "YouTube bağlı", note: yt.channel?.title || "Kanal hazır", act: "Hesap" }
      : { key: "yt", ok: false, title: "YouTube'a giriş yapılmadı", note: "Kendi kanalına giriş yap. Başka bir yere yayın için Yayın panelini kullan.", act: "Giriş yap" },
    online ? { key: "net", ok: true, title: "İnternet bağlı", note: "Yükleme hızı yayın ya da prova başlayınca ölçülür." }
      : { key: "net", ok: false, title: "İnternet bağlantısı yok", note: "Bağlantı gelene kadar yayın açılamaz." },
  ];
}

export default function Prep({ ctx, monitor, openPanel, openFull, onStart, busy, onAir, onMatch }) {
  const online = useOnline();
  const list = prepChecks({ ctx, online });
  const miss = list.filter((c) => !c.ok).length;
  const go = {
    mac: () => openFull("yonetimMaclar"),
    kamera: () => (ctx.sourcesUi.config.sources.some((s) => CAPTURE.has(s.kind)) ? openPanel("kaynak") : ctx.sourcesUi.lib.onNewSource()),
    mik: () => (ctx.mic.muted ? ctx.mic.toggle() : openPanel("ses")),
    yt: () => ctx.openSettings("youtubeHesap"),
  };
  const { config, runtimeRef } = ctx.sourcesUi;
  return (
    <div className="sh-prep">
      <div>
        <h1>{onAir ? "Yayındasın" : miss ? `Yayından önce ${miss} eksik var` : "Yayına hazırsın"}</h1>
        <p>{onAir ? "Maç ekranından yönetmeye devam et." : miss ? "Eksikleri buradan tamamla. İstersen yine de başlatabilirsin." : "Her şey bağlı. Emin olmak için önce prova yapabilirsin."}</p>
        {list.map((c) => (
          <div key={c.key} className={`sh-check ${c.ok ? "is-ok" : "is-miss"}`}>
            <i aria-label={c.ok ? "Hazır" : "Eksik"}>{c.ok ? <Icon name="check" size={17} strokeWidth={2.6} /> : "!"}</i>
            <span><b>{c.title}</b><small>{c.note}</small></span>
            {c.act && <button type="button" className={`sh-b ${c.ok ? "" : "is-pri"}`} onClick={go[c.key]}>{c.act}</button>}
          </div>
        ))}
      </div>
      <div className="sh-prep__see">
        <div className="sh-prep__mon">{monitor}</div>
        <div className="sh-prep__cams">
          {config.sources.slice(0, 4).map((s) => <button key={s.id} type="button" title={`${s.name} ayarları`} onClick={() => ctx.sourcesUi.lib.onEditSource(s)}><SourceThumb source={s} runtimeRef={runtimeRef} width={200} /><span>{s.name}</span></button>)}
        </div>
        <div className="sh-prep__go">
          {onAir ? <button type="button" className="sh-b is-big is-pri" onClick={onMatch}>Maç ekranına geç</button> : <>
            <button type="button" className="sh-b is-big" disabled={busy} onClick={() => ctx.live.rehearsal()}>Prova yap</button>
            <button type="button" className="sh-b is-big is-live" disabled={busy} onClick={onStart}>Yayını başlat</button>
          </>}
        </div>
      </div>
    </div>
  );
}
