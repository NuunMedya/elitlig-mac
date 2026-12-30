// Özeti YouTube'a yükleme döngüsü: sunucu her çağrıda bir parça aktarır; bağlantı
// koparsa kaldığı yerden sürer. api: { startHighlightYoutube, pushHighlightYoutube }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const MAX_FAILS = 8;

export async function uploadToYoutube(api, matchId, { title = "", description = "", privacy = "public" } = {}, onState = () => {}, sleep = wait) {
  const begin = () => api.startHighlightYoutube(matchId, { title, description, privacy });
  const text = (r) => (r.offline ? "İnternet bağlantısı koptu." : r.error?.message || "YouTube yanıt vermedi.");
  const passing = (r) => r.offline || Number(r.error?.status) >= 500 || r.error?.code === "YOUTUBE_UNREACHABLE";
  let r = await begin();
  let fails = 0;
  let at = -1;
  for (;;) {
    if (!r.ok) {
      if (!passing(r) || (fails += 1) > MAX_FAILS) return { ok: false, error: text(r), code: r.error?.code || null };
      await sleep(Math.min(20000, 1500 * fails));
      r = await begin(); // süren oturumu bulur, kaç baytın ulaştığını YouTube'a sorar
      continue;
    }
    const cur = r.data || {};
    onState(cur);
    if (cur.state !== "uploading") return cur.state === "failed" || !cur.state ? { ok: false, error: "YouTube videoyu kabul etmedi." } : { ok: true, state: cur.state };
    // İlerliyorsa sayaç sıfırlanır; yerinde sayıyorsa sonsuza dek denenmez.
    if (cur.offset > at) { at = cur.offset; if (!cur.retry) fails = 0; } else if ((fails += 1) > MAX_FAILS) return { ok: false, error: "YouTube yüklemesi ilerlemiyor. Biraz sonra yeniden dene." };
    if (cur.retry) await sleep(1500);
    r = await api.pushHighlightYoutube(matchId);
  }
}
