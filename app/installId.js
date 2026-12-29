// Kurulum kimliği (2.37.0): her kurulu uygulamanın (Elitlig Araçlar, Elitlig Stüdyo; her bilgisayar)
// kendi YouTube bağlantısı olsun. Sunucu, isteklerdeki X-Elitlig-Install başlığına göre kanalı ayırır
// (elitlig-server services/youtubeLive/installs.js). Kimlik rastgeledir; kişi / bilgisayar bilgisi içermez.
//
// Kendi dosyasında (userData/install-id.json) durur: studio-settings.json ve localStorage "studio.*"
// Araçlar'dan Stüdyo'ya AKTARILIR (studioLink.js), kimlik aktarılırsa iki uygulama aynı kanala düşerdi.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const FILE = "install-id.json";
const PRODUCTS = Object.freeze(["studio", "araclar"]);
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** "studio:<uuid>" | "araclar:<uuid>"; ilk çağrıda üretilir ve saklanır. */
function getInstallId({ dir, product }) {
  if (!PRODUCTS.includes(product)) throw new Error(`Bilinmeyen uygulama: ${product}`);
  const file = path.join(dir, FILE);
  try {
    const id = JSON.parse(fs.readFileSync(file, "utf8"))?.id;
    if (UUID.test(String(id))) return `${product}:${id}`;
  } catch { /* ilk açılış ya da bozuk dosya */ }
  const id = crypto.randomUUID();
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify({ id }));
    fs.renameSync(`${file}.tmp`, file);
  } catch { /* yazılamadı: bu açılışta geçerli */ }
  return `${product}:${id}`;
}

module.exports = { getInstallId, FILE };
