// Özet · YAYINLAMA: "Özeti oluştur" bitince maç sayfasına ve YouTube'a kendiliğinden yükleme
// (başlık, gizlilik) ve bugünkü durum. Yükleme yolu: ./shortcuts/hlStore publishHighlight.
import React from "react";
import { HL_PUBLISH, hlTitleKey, publishHighlight, useHlPublish } from "./shortcuts/hlStore";
import { useLocal } from "./shortcuts/localStore";

const STATE = {
  processing: "YouTube videoyu işliyor. Hazır olunca maç sayfasında YouTube videosu oynar, o zamana dek sitedeki video.",
  ready: "Maç sayfasında YouTube videosu oynuyor.",
  private: "YouTube bu videoyu gizli tutuyor, o yüzden maç sayfasında sitedeki video oynuyor. YouTube Studio'dan görünürlüğünü değiştirip yeniden bak.",
  failed: "YouTube videoyu kabul etmedi. Maç sayfasında sitedeki video oynuyor.",
};

export default function HighlightPublish({ hl, matchId, ask, toast, busy }) {
  const [p, set] = useHlPublish();
  const [title, setTitle] = useLocal(hlTitleKey(matchId), "", false);
  const y = hl.yt || {};
  const up = y.phase === "uploading";
  const onSite = Boolean(hl.server.item);
  const local = hl.job.file && hl.job.phase !== "uploaded";
  const say = (r, ok) => toast(r.ok ? ok || r.text : r.error, { tone: r.ok ? "success" : "error", timeout: 8000 });
  const sendAll = async () => {
    if (onSite && !(await ask({ title: "Özeti değiştir", message: "Maç sayfasındaki özet bununla değiştirilsin mi?", confirmLabel: "Değiştir" }))) return;
    say(await publishHighlight({ hl, matchId, to: p }));
  };
  const sendYt = async () => say(await hl.publishYoutube({ title, privacy: p.privacy }), "Özet YouTube'a yüklendi.");
  const detach = async () => {
    if (!(await ask({ title: "YouTube videosu sayfadan kalksın mı?", message: "Maç sayfasında sitedeki video oynar. YouTube'daki video silinmez.", confirmLabel: "Kaldır" }))) return;
    say(await hl.detachYoutube(), "Maç sayfasında artık sitedeki video oynuyor.");
  };
  return (
    <div className="sh-pub">
      <strong>Özet bitince</strong>
      <label className="is-row"><input type="checkbox" checked={p.site} disabled={busy} onChange={(e) => set({ site: e.target.checked })} />Maç sayfasına yükle</label>
      <label className="is-row"><input type="checkbox" checked={p.site && p.youtube} disabled={busy || !p.site || y.unavailable} onChange={(e) => set({ youtube: e.target.checked })} />YouTube'a da yükle ve maç sayfasında onu göster</label>
      {y.unavailable && <p>YouTube'a yükleme için sunucunun güncellenmesi gerekiyor.</p>}
      {p.site && p.youtube && !y.unavailable && (y.connected === false
        ? <p className="is-bad">YouTube hesabı bağlı değil. Ayarlar, YouTube hesabı bölümünden giriş yap.</p>
        : (
          <>
            <label>YouTube başlığı{y.channel?.title ? ` (${y.channel.title} kanalı)` : ""}<input type="text" value={title || ""} maxLength={100} disabled={up} placeholder={y.draft?.title || "Takımlar, skor ve lig kendiliğinden yazılır"} onChange={(e) => setTitle(e.target.value)} /></label>
            <label>Kimler izleyebilir<select value={p.privacy || HL_PUBLISH.privacy} disabled={up} onChange={(e) => set({ privacy: e.target.value })}><option value="public">Herkes</option><option value="unlisted">Yalnız bağlantıyı bilenler</option></select></label>
          </>
        ))}
      {up && <><div className="st-progress"><i style={{ width: `${Math.round((y.progress || 0) * 100)}%` }} /></div><p>YouTube'a yükleniyor, %{Math.round((y.progress || 0) * 100)}. Stüdyoyu kapatma.</p></>}
      {STATE[y.phase] && <p>{STATE[y.phase]}</p>}
      {y.error && <p className="is-bad">{y.error}</p>}
      <div className="sh-pub__acts">
        {local && !busy && !up && <button type="button" className="btn btn--xs btn--primary" onClick={sendAll}>Şimdi yayınla</button>}
        {onSite && !local && !busy && y.connected && !up && !["processing", "ready", "private"].includes(y.phase) && <button type="button" className="btn btn--xs btn--primary" onClick={sendYt}>Maç sayfasındaki özeti YouTube'a yükle</button>}
        {y.watchUrl && <button type="button" className="btn btn--xs" onClick={() => window.elitlig?.app?.openExternal?.(y.watchUrl)}>YouTube'da aç</button>}
        {y.phase === "private" && <button type="button" className="btn btn--xs" onClick={() => hl.loadYt()}>Yeniden bak</button>}
        {["processing", "ready", "private"].includes(y.phase) && <button type="button" className="btn btn--xs" onClick={detach}>Sayfadan kaldır</button>}
      </div>
    </div>
  );
}
