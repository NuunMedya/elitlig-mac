// Yayın Stüdyosu · YouTube hesabı (2.37.0): giriş yap / kanal değiştir / çıkış yap.
// Yayın panelinde (kısa) ve Ayarlar › YouTube hesabı'nda (açıklamalı) aynı bileşen; üst çubukta kanal rozeti.
// Sunucu her kurulumun kanalını ayrı tutuyorsa (perInstall) işlem yalnız bu uygulamayı etkiler.
import React, { useState } from "react";
import { Icon } from "../../../components/ui";
import { accountTexts, youtubeConnectView, youtubeErrorText } from "../../../lib/studio/youtubeConnect";

/** Ayarlar bölümünün anahtarı ve menü satırı. */
export const YOUTUBE_SECTION = { key: "youtubeHesap", label: "YouTube hesabı", icon: "video" };

export function YoutubeConnect({ yt, busy, toast, ask }) {
  const c = yt.config;
  const [working, setWorking] = useState(false);
  const view = youtubeConnectView(c);
  const t = accountTexts(c);
  const connect = async (switching = false) => {
    setWorking(true);
    try {
      await yt.connect(switching ? { switching: true } : undefined);
      toast(switching ? "Tarayıcıda bağlamak istediğin Google hesabını / kanalı seç; yeni kanal burada kendiliğinden görünür." : "Tarayıcıda Google hesabınla giriş yap ve kanala izin ver; bağlantı burada kendiliğinden görünür.", { tone: "info", timeout: 7000 });
    } catch (e) { toast(youtubeErrorText(e, "YouTube bağlantısı başlatılamadı."), { tone: "error", timeout: 8000 }); } finally { setWorking(false); }
  };
  const disconnect = async () => {
    if (!(await ask({ title: "YouTube'dan çıkış yap", message: t.signOutConfirm, confirmLabel: "Çıkış yap", danger: true }))) return;
    setWorking(true);
    try {
      const r = await yt.disconnect();
      toast(r?.text || "YouTube'dan çıkış yapıldı.", { tone: r?.tone || "success", timeout: r?.tone === "info" ? 9000 : undefined });
    } catch (e) { toast(youtubeErrorText(e, "Çıkış yapılamadı."), { tone: "error", timeout: 8000 }); } finally { setWorking(false); }
  };
  const waiting = yt.connecting
    ? <div className="st-note"><span className="st-spin" /> Tarayıcıda Google girişi bekleniyor… (2 dakika) <button type="button" className="btn btn--xs" onClick={() => yt.reloadConfig()}>Denetle</button></div>
    : null;
  const signIn = <button type="button" className="btn btn--red btn--block" disabled={busy || working} onClick={() => connect(false)}><Icon name="video" size={13} /> YouTube'a giriş yap</button>;
  if (view === "connected") {
    return (
      <>
        <div className="st-yt-chan">
          {c.channel?.thumbnail ? <img src={c.channel.thumbnail} alt="" /> : <span className="st-yt-chan__ph"><Icon name="video" size={16} /></span>}
          <span className="st-yt-chan__t"><small>{t.label}</small><strong title={c.channel?.title || ""}>{c.channel?.title || "YouTube kanalı"}</strong></span>
          <span className="st-yt-chan__acts">
            <button type="button" className="btn btn--xs" disabled={busy || working || Boolean(yt.connecting)} onClick={() => connect(true)} title={t.switchTitle}>{t.switchLabel}</button>
            <button type="button" className="btn btn--xs btn--ghost" disabled={busy || working} onClick={disconnect} title={t.signOutConfirm}>Çıkış yap</button>
          </span>
        </div>
        {yt.connecting === "switch" && waiting}
      </>
    );
  }
  if (view === "env") {
    return (
      <div className="st-yt-connect">
        <div className="st-note is-warn st-note--block">
          <Icon name="info" size={14} />
          <span><strong>Uygulamadan bağlı kanal yok.</strong> {c.envNote}</span>
        </div>
        {waiting || signIn}
      </div>
    );
  }
  if (view === "setup") {
    return (
      <div className="st-note is-warn st-note--block">
        <Icon name="info" size={14} />
        <span>
          <strong>YouTube bağlantısı için sunucuda bir kez kurulum gerekiyor.</strong><br />
          Google Cloud'da bir OAuth istemcisi (YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET) ve yönlendirme adresi tanımlanmalı; sonra bu ekrandan “YouTube'a giriş yap” kullanılır.{" "}
          <button type="button" className="st-link" onClick={() => window.elitlig?.app?.openExternal?.("https://developers.google.com/youtube/v3/live/registering-an-application")}>Kurulum belgesi</button>
          <br />Şimdilik <strong>Elle RTMP</strong> ile YouTube Studio'daki yayın anahtarını kullanabilirsin.
        </span>
      </div>
    );
  }
  return (
    <div className="st-yt-connect">
      <p className="st-hint">Kanalına bir kez giriş yap: her maç için yayın <strong>maç adıyla kendiliğinden açılır</strong>, yayın anahtarı gerekmez ve canlı link maç sayfasına eklenir.{c.error ? ` (${c.error})` : ""}</p>
      {waiting || signIn}
    </div>
  );
}

/** Aynı maç başka bir kanalda yayındaysa uyarı. */
export function OtherChannelNote({ other }) {
  if (!other) return null;
  return (
    <div className="st-note is-warn st-note--block" role="status">
      <Icon name="alert" size={14} />
      <span>
        <strong>Bu maç başka bir kanalda yayında{other.channel?.title ? `: ${other.channel.title}` : ""}.</strong> O yayın buradan yönetilemez; açıldığı uygulamadan kapatılır.{" "}
        {other.watch_url && <button type="button" className="st-link" onClick={() => window.elitlig?.app?.openExternal?.(other.watch_url)}>Yayını aç</button>}
      </span>
    </div>
  );
}

/** Ayarlar › Genel › YouTube hesabı. */
export function YoutubeAccountSection({ yt, encoding, toast, ask }) {
  const t = accountTexts(yt.config);
  return (
    <section className="st-set__card">
      <header><h3>YouTube hesabı</h3><p>{t.scopeText}</p></header>
      <div className="st-set__card-body">
        {yt.config.loading ? <p className="st-hint">Kanal bağlantısı denetleniyor…</p> : <YoutubeConnect yt={yt} busy={encoding} toast={toast} ask={ask} />}
        {encoding && <p className="st-hint">Yayın ya da kayıt sürerken hesap değiştirilemez.</p>}
        <OtherChannelNote other={yt.otherStream} />
      </div>
    </section>
  );
}

/** Üst çubuktaki kanal rozeti: tıklayınca Ayarlar › YouTube hesabı. */
export function YoutubeChip({ config, onOpen }) {
  if (!config || config.loading) return null;
  const on = youtubeConnectView(config) === "connected";
  const name = config.channel?.title || "YouTube kanalı";
  return (
    <button type="button" className={`st-ytchip ${on ? "is-on" : ""}`} onClick={onOpen} title={on ? `YouTube: ${name} — ${accountTexts(config).label}` : "YouTube'a giriş yapılmadı"}>
      {on && config.channel?.thumbnail ? <img src={config.channel.thumbnail} alt="" /> : <Icon name="video" size={13} />}
      <span>{on ? name : "YouTube'a giriş yap"}</span>
    </button>
  );
}
