// Yayın Stüdyosu · YouTube kanal bağlantısı (saf; useYoutube ve BroadcastPanel).
//
// Sunucu (GET /config): configured, connected, channel, token_source ("db" | "env"), env_note.
// Kanal sunucunun YOUTUBE_REFRESH_TOKEN ortam değişkeninden geliyorsa (token_source "env")
// uygulamadan kesilemez; yeni kanal bağlanırsa o kullanılır (env_note bunu açıklar).

/** Sunucu yapılandırması → arayüz durumu. */
export function normalizeYoutubeConfig(c = {}, { ok = true, error = null } = {}) {
  const configured = Boolean(c.configured);
  const tokenSource = c.token_source || null;
  return {
    loading: false,
    configured,
    connected: c.connected != null ? Boolean(c.connected) : configured,
    channel: c.channel || null,
    oauthReady: c.oauth_ready !== false,
    oauthKnown: c.oauth_ready != null,
    privacy: c.privacy || "public",
    tokenSource,
    envNote: c.env_note || (tokenSource === "env" ? ENV_NOTE : null),
    error: ok ? null : error || null,
    // 2.37.0: sunucu her kurulumun kanalını ayrı tutuyor mu; bu kurulumun durumu
    // ("install" kendi kanalı · "shared" ortak kanal · "signed_out" çıkış yapıldı).
    perInstall: Boolean(c.features?.install_accounts && c.account),
    scope: c.account?.scope || null,
    connectedAt: c.account?.connected_at || null,
  };
}

/** Hesap metinleri: işlemin yalnız bu uygulamayı mı herkesi mi etkilediği açıkça yazılır. */
export function accountTexts(cfg) {
  if (!cfg?.perInstall) {
    return {
      label: "Bağlı kanal", switchLabel: "Kanalı değiştir",
      switchTitle: "Başka bir Google hesabı / kanal bağla (bağlı kanalın yerine geçer)",
      scopeText: "Bu kanal bütün Elitlig uygulamalarında ortaktır.",
      signOutConfirm: "Kanal bağlantısı sunucudan kaldırılır; bütün uygulamalarda çıkış yapılır.",
    };
  }
  const shared = cfg.scope === "shared";
  return {
    label: shared ? "Ortak kanal" : "Bu uygulamanın kanalı",
    switchLabel: shared ? "Kendi kanalına giriş yap" : "Kanalı değiştir",
    switchTitle: "Başka bir Google hesabı / kanal seç; yalnız bu uygulamada geçerli olur",
    scopeText: shared
      ? "Şu an ortak kanal kullanılıyor. Bu uygulamada kendi kanalına giriş yaparsan diğer uygulamalar etkilenmez."
      : "Giriş ve çıkış yalnız bu bilgisayardaki bu uygulamayı etkiler; diğer uygulamalar kendi kanalında kalır.",
    signOutConfirm: "Yalnız bu uygulamada çıkış yapılır. Diğer uygulamalar ve bilgisayarlar kendi kanallarında kalır.",
  };
}

const ENV_NOTE = "Yayınlar sunucu ayarındaki (YOUTUBE_REFRESH_TOKEN) YouTube kanalına açılıyor. Bu bağlantı uygulamadan kesilemez; başka kanal bağlarsanız yeni kanal kullanılır.";

/**
 * Bağlantı görünümü: "connected" (uygulamadan bağlı kanal) · "env" (yalnız sunucu ayarındaki
 * jeton: açıklama + bağla düğmesi) · "setup" (sunucuda OAuth kurulmamış) · "connect".
 */
export function youtubeConnectView(cfg) {
  if (!cfg) return "connect";
  if (cfg.configured && cfg.connected !== false) return "connected";
  if (cfg.configured && cfg.tokenSource === "env") return "env";
  if (cfg.oauthKnown && !cfg.oauthReady) return "setup";
  return "connect";
}

/** Bağlantı tamamlandı mı. switching: önceki kanal (kanal değiştirme) → kanal kimliği / adı değişmeli. */
export function connectDone(next, { switching = false, prevChannel = null, prevAccount = null } = {}) {
  if (!next?.configured || next.connected === false) return false;
  if (!switching) return true;
  // Aynı kanala yeniden giriş (ör. ortak kanalı bu uygulamanın kendi kanalı yapmak) da tamamlanmıştır.
  if (next.perInstall && prevAccount && (next.scope !== prevAccount.scope || next.connectedAt !== prevAccount.connectedAt)) return true;
  const a = prevChannel || {};
  const b = next.channel || {};
  return (b.id || null) !== (a.id || null) || (b.title || null) !== (a.title || null);
}

/** Bağlantıyı kesme yanıtının kullanıcı iletisi. */
export function disconnectResult(data, envNote = null) {
  if (data?.env_fallback) {
    return { tone: "info", text: `Uygulamadan bağlanan kanal kaldırıldı; yayınlar artık sunucu ayarındaki kanala açılıyor. ${envNote || "Bu kanal (YOUTUBE_REFRESH_TOKEN) uygulamadan kesilemez; tamamen kaldırmak için sunucu ayarından silinmelidir."}` };
  }
  if (data && data.disconnected === false) return { tone: "info", text: "Kaldırılacak bağlı kanal bulunamadı." };
  return { tone: "success", text: "YouTube'dan çıkış yapıldı." };
}

/** Sunucu hatası → okunur ileti (yetki hatasında hangi izin gerektiği). */
export function youtubeErrorText(err, fallback) {
  const code = err?.code || null;
  const msg = err?.message || "";
  if (code === "PERMISSION_DENIED" || code === "FORBIDDEN" || /yetki/i.test(msg)) {
    const base = msg && msg !== fallback ? msg : "Bu işlem için yetkiniz yok.";
    return /YouTube kanalını bağlama/i.test(base) ? base : `${base} Gerekli izin: “YouTube kanalını bağlama ve bağlantıyı kesme” (integrations.manage).`;
  }
  return msg || fallback;
}
