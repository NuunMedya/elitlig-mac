// Yayın Stüdyosu · YENİ DÜZEN (renderer/src/views/studio/shell) — gerçek arayüzde uçtan uca:
// ilk açılış, gol, düzenleme (sürükle-bırak, geri al, klavye), panel açma, arama, eski düzene dönüş,
// üç ekran boyunda taşma yok. Derlenmiş arayüz (renderer/dist) ve Playwright gerekir; yoksa atlanır.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const studioMock = require("./fixtures/studio-mock");
const panoData = require("./fixtures/pano-data");

const PW = (() => { for (const p of ["playwright", process.env.PLAYWRIGHT_PATH].filter(Boolean)) { try { return require(p); } catch { /* sonraki */ } } return null; })();
const DIST = path.join(__dirname, "..", "..", "renderer", "dist");
const skip = PW && fs.existsSync(path.join(DIST, "index.html")) ? false : "Playwright ya da renderer/dist yok";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };

let server, browser;
test.before(async () => {
  if (skip) return;
  server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://x").pathname;
    const f = path.join(DIST, u === "/" ? "index.html" : u);
    fs.readFile(f, (e, b) => { res.writeHead(e ? 404 : 200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); res.end(e ? "" : b); });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  browser = await PW.chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
});
test.after(async () => { await browser?.close(); server?.close(); });

const TEK = { chosen: true, preset: "tek", L: [], R: ["tekrar"], w: "m", q: ["songol", "an", "var", "mik", "sus", "spon", "alt", "bol"], pv: true, band: true };
async function open(shell, { w = 1600, h = 1000, wait = ".sh-band", scale, YT = true, pano = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  await ctx.addInitScript(studioMock, { YT, shell: "yeni", scale, PANO: panoData() });
  if (pano) await ctx.addInitScript((o) => { localStorage.setItem("studio.mode", "panorama"); if (!localStorage.getItem("studio.pano.shell.v1")) localStorage.setItem("studio.pano.shell.v1", JSON.stringify(o)); }, pano);
  if (shell) await ctx.addInitScript((s) => { if (!localStorage.getItem("studio.shell.v1")) localStorage.setItem("studio.shell.v1", JSON.stringify(s)); }, shell);
  // Yazma istekleri kaydedilir (gol / kart / ayar).
  await ctx.addInitScript(() => { const r = window.elitlig.request; window.__posts = []; window.elitlig.request = (o) => { if (o.method && o.method !== "GET") { window.__posts.push(o); if (/olay/.test(o.path)) return Promise.resolve({ ok: true, data: { id: 99 } }); } return r(o); }; });
  const page = await ctx.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForSelector(wait, { timeout: 30000 });
  await page.waitForTimeout(600);
  return page;
}
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("studio.shell.v1")));
const done = async (p) => { assert.deepEqual(p.errors, []); await p.context().close(); };
async function drag(page, from, to) {
  const a = await page.locator(from).first().boundingBox();
  const b = await page.locator(to).first().boundingBox();
  await page.mouse.move(a.x + 30, a.y + 16);
  await page.mouse.down();
  await page.mouse.move(a.x + 50, a.y + 4, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.7, { steps: 8 });
  await page.waitForSelector(".sh-ghost");
  await page.mouse.up();
}

test("ilk açılış: hazır düzen sorulur; seçim ve açık görünüm kalıcı", { skip, timeout: 90000 }, async () => {
  const p = await open(null);
  await p.click(".sh-presets button:has-text('En sade')");
  await p.click("button:has-text('Açık görünüm')");
  await p.click("button:has-text('Bu düzenle başla')");
  assert.equal(await p.locator(".sh-modal").count(), 0);
  assert.deepEqual({ ...(await saved(p)), q: 0 }, { v: 1, chosen: true, preset: "sade", L: [], R: [], w: "m", q: 0, b: ["goal", "card", "sub", "pen"], pv: false, band: true });
  await p.waitForTimeout(500);
  await p.reload();
  await p.waitForSelector(".sh-band");
  assert.equal(await p.locator(".sh-modal").count(), 0);
  assert.equal(await p.evaluate(() => document.documentElement.dataset.stTheme), "gunduz");
  assert.equal(await p.locator(".sh-next").count(), 0, "tek ekran");
  await done(p);
});

test("gol: oyuncu seçilir, tek kayıt gider; Esc vazgeçer; golcü sonra seçilebilir", { skip, timeout: 90000 }, async () => {
  const p = await open(TEK);
  await p.click(".is-home .is-goal");
  assert.equal(await p.locator(".sh-pop button:has-text('Golü kaydet')").isDisabled(), true);
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".sh-pop").count(), 0);
  assert.equal(await p.evaluate(() => window.__posts.filter((o) => /olay/.test(o.path)).length), 0);
  await p.click(".is-home .is-goal");
  await p.click(".sh-players button:has-text('Mert')");
  await p.click(".sh-pop button:has-text('Golü kaydet')");
  await p.waitForSelector(".sh-pop", { state: "detached" });
  const posts = await p.evaluate(() => window.__posts.filter((o) => /olay/.test(o.path)));
  assert.equal(posts.length, 1);
  assert.match(JSON.stringify(posts[0].body), /GOAL_RIGHT_FOOT.*102|102.*GOAL_RIGHT_FOOT/);
  // Klavye: G sonra A → deplasman penceresi
  await p.keyboard.press("g"); await p.keyboard.press("a");
  await p.waitForSelector(".sh-pop.is-away");
  await p.click("button:has-text('Golcüyü sonra seç')");
  await p.waitForSelector(".is-away .sh-wait");
  await p.click(".is-away .sh-wait");
  await p.click(".sh-players button:has-text('Selim')");
  await p.waitForSelector(".sh-wait", { state: "detached" });
  // Kart: tek dokunuş
  await p.click(".is-away .sh-acts button:has-text('Kart')");
  await p.click(".sh-players button:has-text('Hakan')");
  await p.waitForSelector(".sh-pop", { state: "detached" });
  assert.match(JSON.stringify((await p.evaluate(() => window.__posts.filter((o) => /olay/.test(o.path)))).at(-1).body), /YELLOW_CARD/);
  await done(p);
});

test("düzenleme: sürükle, sırala, geri al, klavye; Bitti sonrası kalıcı (ölçek %100 ve %85)", { skip, timeout: 120000 }, async () => {
  for (const scale of [100, 85]) {
    const p = await open(TEK, { scale });
    await p.click(".sh-top button[title='Ekranı düzenle']");
    await drag(p, ".sh-card2:has-text('Ses')", ".sh-zone[data-drop='zone:L']");
    assert.deepEqual((await saved(p)).L, ["ses"]);
    await drag(p, ".sh-card2:has-text('Kamera')", ".sh-zone[data-drop='zone:R']");
    assert.deepEqual((await saved(p)).R, ["tekrar", "kaynak"]);
    await drag(p, ".sh-q:has-text('Bölüm')", ".sh-q:has-text('Son golü')");
    assert.equal((await saved(p)).q[0], "bol");
    await p.click("button:has-text('Geri al')");
    assert.equal((await saved(p)).q[0], "songol");
    await p.focus(".sh-q:has-text('VAR')");
    await p.keyboard.press("ArrowLeft");
    assert.equal((await saved(p)).q[1], "var");
    await p.keyboard.press("Delete");
    assert.equal((await saved(p)).q.includes("var"), false);
    await p.click("button:has-text('Düğme ekle')");
    await p.click(".sh-picker button:has-text('Siyah ekran')");
    await p.keyboard.press("Escape");
    assert.equal(await p.locator(".sh.is-editing").count(), 1, "Esc yalnız pencereyi kapatır");
    await p.click("button:has-text('Skor bandı')");
    await p.click("button:has-text('Bitti')");
    const s = await saved(p);
    assert.equal(s.band, false); assert.equal(s.q.at(-1), "siy"); assert.equal(s.preset, null);
    assert.equal(await p.locator(".sh-band").count(), 0);
    assert.equal(await p.locator(".sh-col").count(), 2);
    await done(p);
  }
});

test("paneller: simge açar / kapatır, Sabitle kalıcı; tüm geniş paneller hatasız çizilir", { skip, timeout: 120000 }, async () => {
  const p = await open(TEK);
  await p.click(".sh-rail button:has-text('Ses')");
  await p.waitForSelector(".sh-panel[aria-label='Ses']");
  await p.click(".sh-rail button:has-text('Ses')");
  await p.waitForSelector(".sh-panel[aria-label='Tekrar']");
  await p.click(".sh-rail button:has-text('Grafik')");
  await p.click("button:has-text('Sabitle')");
  assert.deepEqual((await saved(p)).R, ["tekrar", "grafik"]);
  for (const [rail, btn] of [["Maç", "Kadro"], ["Ses", "Tüm ses ayarları"], ["Tekrar", "Kesme"], ["Kamera", "Sahneleri düzenle"], ["Röportaj", "Fotoğraf, sponsor"], ["LED", "Kayan yazı"], ["Yayın", "Başka yere"]]) {
    await p.click(`.sh-rail button:has-text('${rail}')`);
    await p.click(`.sh-panel button:has-text('${btn}')`);
    await p.waitForSelector(".sh-sheet__bd > *");
    const n = await p.locator(".sh-sheet > nav button").count();
    for (let i = 0; i < n; i += 1) { await p.locator(".sh-sheet > nav button").nth(i).click(); await p.waitForTimeout(120); assert.deepEqual(p.errors, [], `${rail} ${i}`); }
    assert.ok(await p.locator(".sh .st-monitor.is-program").isVisible(), "yayın ekranı örtülmez");
    await p.click(".sh-sheet > header button");
  }
  await done(p);
});

test("arama, sahne ve yayına al; hazırlık listesi; eski düzene dönüş ve geri", { skip, timeout: 120000 }, async () => {
  const p = await open(TEK);
  await p.click(".sh-scenes .st-tile:nth-child(3) .st-tile__hit");
  await p.waitForSelector(".st-tile:nth-child(3).is-preview");
  await p.keyboard.press("Space");
  await p.waitForSelector(".st-tile:nth-child(3).is-program", { timeout: 5000 });
  await p.keyboard.press("Control+f");
  await p.keyboard.type("klavye");
  await p.keyboard.press("Enter");
  await p.waitForSelector(".st-set h2:has-text('Klavye')");
  await p.click(".st-set button:has-text('Kapat')");
  await p.click(".sh-phases button:has-text('Hazırlık')");
  assert.equal(await p.locator(".sh-check").count(), 5);
  await p.click(".sh-phases button:has-text('Maç sonu')");
  await p.waitForSelector(".sh-stageacts button:has-text('Maçın oyuncusu')");
  await p.click(".sh-top button[title='Ayarlar']");
  await p.click(".st-set__nav button:has-text('Ekran düzeni')");
  await p.click("button:has-text('Eski düzene dön')");
  await p.waitForSelector(".dv-groupview", { timeout: 20000 });
  assert.equal(await p.locator(".sh").count(), 0);
  await p.click(".st-gear");
  await p.click(".st-set__nav button:has-text('Ekran yerleşimi')");
  await p.click("button:has-text('Yeni düzene geç')");
  await p.waitForSelector(".sh-stage");
  assert.deepEqual((await saved(p)).R, ["tekrar"]);
  await done(p);
});

test("açılır düğme: skorbord türü, kapama, Esc, dışarı basma; Müzik ve kart penceresi", { skip, timeout: 90000 }, async () => {
  const p = await open({ ...TEK, q: ["songol", "an", "var", "mik", "muzik", "sko", "kart", "spon", "alt", "bol"] });
  const q = p.locator(".sh-q.is-menu:has-text('Skorbord')");
  await q.click();
  await p.click(".sh-qm__tiles button:has-text('Alt orta')");
  await p.waitForSelector(".sh-q:has-text('Skorbord'):has-text('Alt orta')");
  await p.click(".sh-qm__sw");
  await p.waitForSelector(".sh-q:has-text('Skorbord'):has-text('Kapalı')");
  const box = await p.locator(".sh-qm").boundingBox();
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= await p.evaluate(() => innerWidth));
  await p.keyboard.press("Escape");
  await p.waitForSelector(".sh-qm", { state: "detached" });
  await p.click(".sh-q.is-menu:has-text('Ekrana kart')");
  await p.click(".sh-qm__list button:has-text('Puan durumu')");
  await p.waitForSelector(".sh-q.is-on:has-text('Ekrana kart')");
  await p.mouse.click(700, 300);
  await p.waitForSelector(".sh-qm", { state: "detached" });
  assert.equal(await p.evaluate(() => document.scrollingElement.scrollHeight <= innerHeight), true);
  await done(p);
});

test("prova: üst çubuk süreyi gösterir, önemli an açılır, bitirilir", { skip, timeout: 90000 }, async () => {
  const p = await open(TEK);
  await p.click(".sh-phases button:has-text('Hazırlık')");
  await p.click("button:has-text('Prova yap')");
  await p.waitForSelector(".sh-go:has-text('Provadasın')", { timeout: 15000 });
  await p.click(".sh-phases button:text-is('Maç')");
  assert.equal(await p.locator(".sh-q:has-text('Önemli an')").isEnabled(), true);
  await p.click(".sh-go");
  await p.waitForSelector(".sh-go:has-text('Yayını başlat')", { timeout: 15000 });
  await done(p);
});

test("taşma yok: 1280×800, 1600×1000, 1920×1080; tüm hazır düzenler", { skip, timeout: 120000 }, async () => {
  const P = [TEK, { ...TEK, L: ["maclar"], R: ["tekrar", "ses"] }, { ...TEK, R: ["ses"], w: "s", band: false }, { ...TEK, R: [], pv: false }];
  for (const [w, h] of [[1280, 800], [1600, 1000], [1920, 1080]]) {
    for (const s of P) {
      const p = await open(s, { w, h, wait: ".sh-stage" });
      const bad = await p.evaluate(() => {
        const c = document.querySelector(".sh-center");
        const last = c.lastElementChild.getBoundingClientRect();
        const pgm = document.querySelector(".is-program .st-screen-box").getBoundingClientRect();
        return { over: c.scrollHeight - c.clientHeight, x: document.documentElement.scrollWidth - innerWidth, last: Math.round(last.bottom) <= innerHeight, pgm: pgm.width > 300 };
      });
      assert.deepEqual(bad, { over: 0, x: 0, last: true, pgm: true }, `${w}×${h} ${JSON.stringify(s.L)} ${JSON.stringify(s.R)}`);
      await done(p);
    }
  }
});

test("okunurluk: yeni düzen, tüm temalar (simge ≥ 3:1, yazı ≥ 4,5:1)", { skip, timeout: 150000 }, async () => {
  const audit = require("./fixtures/contrast-audit");
  const fails = [];
  for (const theme of ["notr", "gunduz", "gece", "grafit", "okyanus", "kirmizi", "acik", "kagit", "buz"]) {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    await ctx.addInitScript((t) => { localStorage.setItem("studio.settings.v1", JSON.stringify({ view: { theme: t, shell: "yeni" } })); localStorage.setItem("studio.shell.v1", JSON.stringify({ chosen: true, L: ["maclar"], R: ["tekrar", "ses"], q: ["songol", "var", "mik", "sus", "spon", "alt"] })); }, theme);
    await ctx.addInitScript(studioMock, { YT: true, shell: "yeni" });
    const p = await ctx.newPage();
    await p.goto(`http://127.0.0.1:${server.address().port}/`);
    await p.waitForSelector(".sh-band");
    await p.waitForTimeout(700);
    const run = async (name) => { const r = await p.evaluate(audit, {}); assert.ok(r.checked > 40, `${theme} ${name}: ${r.checked}`); for (const f of r.fails) fails.push(`${theme} ${name}: ${f.kind} ${f.ratio}:1 ${f.fg} / ${f.bg} ${f.path} “${f.text}”`); };
    await run("maç");
    await p.click(".is-home .is-goal"); await p.click(".sh-players button >> nth=0"); await run("gol"); await p.keyboard.press("Escape");
    for (const n of ["Grafik", "Kamera", "Röportaj", "LED", "Yayın"]) { await p.click(`.sh-rail button:has-text('${n}')`); await p.waitForTimeout(120); await run(n); }
    for (const n of ["Hazırlık", "Devre arası", "Maç sonu"]) { await p.click(`.sh-phases button:has-text('${n}')`); await p.waitForTimeout(200); await run(n); }
    await p.click(".sh-top button[title='Ekranı düzenle']"); await p.waitForTimeout(200); await run("düzenle");
    await ctx.close();
  }
  assert.deepEqual([...new Set(fails)].slice(0, 40), [], `düşük kontrast: ${fails.length}`);
});

test("Panorama: üst menüden geçilir, maç yayınına dönülür; eski düzen açılıp kapanır", { skip, timeout: 90000 }, async () => {
  const p = await open(TEK);
  const menu = async (t) => { await p.click(".sh-top button[aria-haspopup='menu'] >> nth=0"); await p.click(`.menu__list button:has-text('${t}')`); };
  await menu("Panorama");
  await p.waitForSelector(".sh.is-pano .sh-flow", { timeout: 15000 });
  assert.ok(await p.evaluate(() => document.documentElement.dataset.stTheme), "renk teması Panorama'da da uygulanır");
  await menu("Eski düzen");
  await p.waitForSelector("button[role='tab']:has-text('Maç rejisi')");
  await p.click("[data-act='new-shell']");
  await p.waitForSelector(".sh.is-pano");
  await menu("Maç yayınına geç");
  await p.waitForSelector(".sh:not(.is-pano) .sh-band", { timeout: 15000 });
  await done(p);
});

test("Panorama: içerik seçilir, yayına verilir, akışa eklenir; kayan bant ve düzen kalıcı", { skip, timeout: 90000 }, async () => {
  const p = await open(TEK, { pano: { R: ["p_icerik"] } });
  const now = () => p.locator(".sh-flow__now b").textContent();
  await p.click(".sh-tabs button:has-text('Takımlar')");
  await p.click(".sh-lib button:has-text('Formda takımlar')");
  await p.click("button:has-text('Yayına ver')");
  assert.equal(await now(), "Formda takımlar");
  await p.click(".sh-flow button[aria-label='Sonraki içerik']");
  assert.notEqual(await now(), "Formda takımlar");
  await p.click(".sh-draft button[aria-label='Tüm içerikler']");
  await p.fill(".sh-find", "rakam");
  await p.click(".sh-lib button >> nth=0");
  await p.click("button:has-text('Akışa ekle')");
  assert.equal(await p.locator(".sh-flow__next button:has-text('Rakamlarla lig')").count(), 1);
  const t = p.locator(".sh-q:has-text('Kayan bant')");
  const was = await t.getAttribute("aria-pressed");
  await t.click();
  assert.notEqual(await t.getAttribute("aria-pressed"), was);
  await p.click(".sh-top button[title='Ekranı düzenle']");
  await p.click(".sh-quick [aria-label='Hoparlör: kaldır']");
  await p.click(".sh-top button:has-text('Bitti')");
  assert.equal(await p.locator(".sh-q:has-text('Hoparlör')").count(), 0);
  await p.click(".sh-scenes [data-angle] >> nth=2 >> .st-tile__hit");
  await p.click(".sh-take");
  await p.waitForSelector(".sh-scenes [data-angle] >> nth=2");
  await p.waitForFunction(() => document.querySelectorAll(".sh-scenes [data-angle]")[2].classList.contains("is-program"));
  await done(p);
});

test("Panorama: bütün paneller ve geniş ekranlar hatasız; iki temada yazılar okunur", { skip, timeout: 180000 }, async () => {
  const audit = require("./fixtures/contrast-audit");
  const fails = [];
  await Promise.all(["notr", "gunduz"].map(async (theme) => {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    await ctx.addInitScript(studioMock, { YT: true, shell: "yeni", PANO: panoData() });
    await ctx.addInitScript((t) => { localStorage.setItem("studio.mode", "panorama"); localStorage.setItem("studio.settings.v1", JSON.stringify({ all: { view: { theme: t } } })); localStorage.setItem("studio.pano.shell.v1", JSON.stringify({ R: [] })); }, theme);
    const p = await ctx.newPage();
    const errors = []; p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(`http://127.0.0.1:${server.address().port}/`); await p.waitForSelector(".sh-flow", { timeout: 30000 }); await p.waitForTimeout(600);
    const run = async (name) => { const r = await p.evaluate(audit, {}); assert.ok(r.checked > 25, `${theme} ${name}: ${r.checked}`); for (const f of r.fails) fails.push(`${theme} ${name}: ${f.kind} ${f.ratio}:1 ${f.fg} / ${f.bg} ${f.path} “${f.text}”`); };
    for (const n of ["İçerik", "Yazılar", "Görünüm", "Medya", "Kamera", "Ses", "LED", "Yayın"]) { await p.click(`.sh-rail button:has-text('${n}')`); await p.waitForSelector(`.sh-panel[aria-label='${n}']`); await p.waitForTimeout(150); await run(n); }
    await p.click(".sh-flow button:has-text('Akışı düzenle')"); await p.waitForSelector(".sh-sheet"); await run("akış");
    await p.click(".sh-sheet button:has-text('Kapat') >> nth=0");
    await p.click(".sh-top button[title='Ekranı düzenle']"); await p.waitForTimeout(200); await run("düzenle");
    assert.deepEqual(errors, []);
    await ctx.close();
  }));
  assert.deepEqual([...new Set(fails)].slice(0, 40), [], `düşük kontrast: ${fails.length}`);
});

test("Skor bandı: düzenlemede penaltı çıkar, asist eklenir", { skip, timeout: 90000 }, async () => {
  const p = await open(TEK);
  await p.click(".sh-top button[title='Ekranı düzenle']");
  await p.click(".is-home [aria-label^='Penaltı'] .sh-x");
  await p.click(".is-home [aria-label='Skor bandına düğme ekle']");
  await p.click(".sh-modal button:has-text('Asist')");
  await p.keyboard.press("Escape");
  if (await p.locator(".sh-top button:has-text('Bitti')").count()) await p.click(".sh-top button:has-text('Bitti')");
  assert.equal(await p.locator(".is-home .sh-act:has-text('Penaltı')").count(), 0);
  assert.equal(await p.locator(".sh-act:has-text('Asist')").count(), 2, "iki takımda da");
  await done(p);
});

test("Hazırlık: Yayın paneli sabitken de YouTube girişi istenince panel görünür", { skip, timeout: 90000 }, async () => {
  const p = await open({ ...TEK, R: ["yayin"] }, { YT: false });
  await p.click(".sh-phases button:has-text('Hazırlık')");
  assert.equal(await p.locator(".sh-panel").count(), 0);
  await p.click(".sh-top .sh-go");
  await p.waitForSelector(".sh-panel[aria-label='Yayın']", { timeout: 5000 });
  await p.click(".sh-phases button:text-is('Maç')");
  assert.equal(await p.locator(".sh-panel[aria-label='Yayın']").count(), 1, "maçta tek kopya");
  await done(p);
});
