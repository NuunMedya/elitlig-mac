// Arama masası bileşenlerinin MASAÜSTÜ uyarlaması: istek, simge, pencere,
// menü ve dosya kaydetme. Aynı adlı dosya sitede
// (elitlig-client/src/editor_pages/venues/calldesk/kit.jsx) aynı arayüzü site
// bileşenleriyle verir; diğer dosyalar iki tarafta aynıdır.
import React from "react";
import { Icon as UiIcon, MenuButton, Modal, useConfirm } from "../../../components/ui";
import { request } from "../../../api";
import { contactOf } from "../../../lib/planningUtils";
import { saveRowsCsv, saveRowsXlsx } from "../../projects/common";
import { TeamNotesPanel, openExternal } from "../shared";

const BASE = "/api/match-requests/admin";

async function call(options) {
  const res = await request(options);
  if (res.ok) return res.data || {};
  throw Object.assign(new Error(res.offline ? "Çevrimdışısınız. Çağrı merkezi için internet bağlantısı gerekir." : /^Endpoint not found/.test(res.error?.message || "") ? "Bu bölüm sunucu güncellenince açılacak. Birkaç dakika sonra yeniden deneyin." : res.error?.message || "İşlem tamamlanamadı. Yeniden deneyin."), { status: res.error?.status, code: res.error?.code });
}
/** GET; hata okunur mesajla fırlatılır (bağlantı yoksa son görülen veri gelir). */
export const load = (path, params = {}) => call({ path: `${BASE}${path}`, query: params });
/** Yazmalar kuyruğa alınmaz: kart, saat ve liste durumu sunucuda birbirine bağlıdır. */
export const send = (method, path, body) => call({ method: method.toUpperCase(), path: `${BASE}${path}`, body, queue: false });

const ICONS = { missed: "x", script: "message", filter: "star", edit: "pencil", chart: "trend", card: "user" };
export const Icon = ({ name, size = 14 }) => <UiIcon name={ICONS[name] || name} size={size} />;

export const cls = {
  btn: "btn btn--sm", primary: "btn btn--sm btn--primary", danger: "btn btn--sm btn--danger", icon: "icon-btn", input: "cd-input",
  seg: "seg seg--sm", segBtn: (on) => (on ? "is-active" : ""),
};

export const Dialog = ({ title, onClose, footer, wide = false, children }) => <Modal title={title} onClose={onClose} footer={footer} width={wide ? 760 : 560}><div className="cd-scope">{children}</div></Modal>;
/** items: [{ label, icon, onClick, danger, disabled }]. */
export const Menu = ({ label, items, text }) => <MenuButton label={label} text={text} {...(text ? { icon: null } : {})} items={items.filter(Boolean).map((item) => ({ ...item, icon: ICONS[item.icon] || item.icon }))} />;
export const useAsk = () => useConfirm();

export const openUrl = (url) => openExternal(url);
export const contact = (teams, teamId) => contactOf(teams, teamId);
export const copyText = (text) => navigator.clipboard.writeText(text);
export async function saveTable(name, columns, rows, kind) {
  const table = [columns.map((column) => column[0]), ...rows.map((row) => columns.map((column) => column[1](row) ?? ""))];
  if (kind === "csv") await saveRowsCsv(name, table);
  else await saveRowsXlsx(name, table, name.slice(0, 31), Object.fromEntries(columns.map((column, index) => [String.fromCharCode(65 + index), column[2] || 140])));
}
export const NotesPanel = ({ teamId, teamName, manager }) => <TeamNotesPanel teamId={teamId} teamName={teamName} manager={manager} />;
export const store = {
  get: (key, fallback) => { try { return JSON.parse(window.localStorage.getItem(`planning:${key}`)) ?? fallback; } catch { return fallback; } },
  set: (key, value) => { try { window.localStorage.setItem(`planning:${key}`, JSON.stringify(value)); } catch { /* yalnız bu oturum */ } },
};
