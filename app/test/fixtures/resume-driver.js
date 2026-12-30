// studio-resume-electron.test.js: Elitlig Stüdyo'yu ana süreçten sürer (electron -r). Yalnız testler.
"use strict";
const { app, BrowserWindow } = require("electron");

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const page = () => BrowserWindow.getAllWindows().map((w) => w.webContents).find((c) => /studio\.html/.test(c.getURL()));
const js = (code) => Promise.race([Promise.resolve(page()?.executeJavaScript(code)), wait(3000)]).catch(() => null);
async function until(code, ms = 45000) {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(250)) if (await js(code)) return;
  throw new Error(`bekleme doldu: ${code}`);
}
const click = (sel) => `(() => { const e = ${sel}; if (!e || e.disabled) return false; e.click(); return true; })()`;
const fill = (sel, v) => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, ${JSON.stringify(v)}); e.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`;

app.whenReady().then(async () => {
  await until("Boolean(document.querySelector('#root')?.children.length)");
  await js("localStorage.setItem('studio.mode', 'match'); localStorage.setItem('studio.shell.v1', JSON.stringify({ chosen: true, preset: 'tek' })); location.reload(); true");
  await wait(2500);
  await until(click("[...document.querySelectorAll('.sh-rail button')].find((b) => /Yayın/.test(b.textContent))"));
  await until(click("[...document.querySelectorAll('.sh-panel button')].find((b) => /Başka yere yayın/.test(b.textContent))"));
  await until(click("document.querySelector('.sh-sheet [data-fold=rtmp]:not([open]) > summary')"));
  await until(fill('.sh-sheet input[placeholder^="rtmp"]', process.env.ELITLIG_TEST_RTMP));
  await until(fill('.sh-sheet input[placeholder^="xxxx"]', "anahtar"));
  await until(click("[...document.querySelectorAll('.sh-sheet button')].find((b) => /Bu anahtarla yayına başla/.test(b.textContent))"));
  process.send({ step: "başlatıldı" });
}).catch((e) => process.send({ step: "hata", message: e.message }));

process.on("message", async (m) => {
  try {
    if (m === "crash") {
      const pid = page().getOSProcessId();
      page().forcefullyCrashRenderer();
      for (let i = 0; i < 80 && (!page() || page().isCrashed() || page().getOSProcessId() === pid); i += 1) await wait(250);
      await until("Boolean(document.querySelector('.sh-top'))");
      process.send({ step: "geri geldi" });
    }
    if (m === "durum") process.send({ step: "durum", text: await js("document.querySelector('.sh-top').innerText") });
  } catch (e) { process.send({ step: "hata", message: e.message }); }
});
