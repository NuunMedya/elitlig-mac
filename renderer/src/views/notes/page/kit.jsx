// Sayfa bileşenlerinin masaüstü yapı taşları: simge, menü, pencere ve sunucu
// istekleri. page/ klasöründeki öteki dosyalar yalnız buradan beslenir ve site
// (elitlig-client notes/page) ile aynıdır; değişiklik iki yerde birlikte yapılır.
import React from "react";
import { Icon, MenuButton, Modal, useConfirm } from "../../../components/ui";
import { del, get, patch, post } from "../../../api";

const PATHS = {
  database: "M3 4h18v16H3zM3 9.5h18M3 15h18M9 9.5V20", home: "M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z", table: "M3 4h18v16H3zM3 10h18M3 15h18M11 4v16", gallery: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  type: "M4 7V4h16v3M9 20h6M12 4v16", text: "M17 10H3M21 6H3M21 14H3M17 18H3", number: "M4 9h16M4 15h16M10 3 8 21M16 3l-2 18", select: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM8 11l4 4 4-4", status: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 2v20M12 7h7M12 12h10M12 17h7",
  folderPlus: "M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2zM12 11v6M9 14h6", eyeOff: "M9.9 4.2A10 10 0 0 1 12 4c7 0 11 8 11 8a18 18 0 0 1-2.2 3.2M6.6 6.6A18 18 0 0 0 1 12s4 8 11 8a10 10 0 0 0 5.4-1.6M1 1l22 22",
  up: "M12 19V5M5 12l7-7 7 7", downArrow: "M12 5v14M5 12l7 7 7-7", leftArrow: "M19 12H5M12 5l-7 7 7 7", rightArrow: "M5 12h14M12 5l7 7-7 7", sort: "M3 6h12M3 12h8M3 18h5M18 6v13M15 16l3 3 3-3", width: "M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4",
  expand: "M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5", spin: "M21 12a9 9 0 1 1-6.2-8.6", history: "M1 4v6h6M3.5 15a9 9 0 1 0 2.1-9.4L1 10M12 7v5l3 2", menu: "M3 6h18M3 12h18M3 18h18", backlink: "M10 9 5 4 0 9M5 4v11a4 4 0 0 0 4 4h12", template: "M3 3h18v6H3zM3 13h8v8H3zM15 13h6v8h-6z",
};
const NAMES = {
  page: "file", search: "search", star: "star", starOff: "star", clock: "clock", users: "users", trash: "trash", folder: "folder", folderOpen: "folder", plus: "plus", more: "more", right: "chevronRight", left: "chevronLeft", down: "chevronDown",
  check: "check", archive: "archive", tag: "tag", calendar: "calendar", comment: "message", x: "x", eye: "eye", filter: "filter", board: "board", list: "list", image: "image", copy: "copy", link: "link", external: "external",
  upload: "upload", download: "download", pencil: "pencil", grip: "grip", undo: "undo", multi: "tag", person: "user", team: "shirt", checkbox: "checkSquare", phone: "phone", email: "mail", task: "checkSquare", bell: "bell",
  share: "userPlus", leave: "logout", sum: "calculator", sliders: "sliders", sun: "sun", title: "type",
};
export const Ic = ({ n, className = "" }) => (PATHS[n] || NAMES[n] === "type"
  ? <svg className={`np-ic${n === "spin" ? " np-spin" : ""} ${className}`} viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[n] || PATHS.type} /></svg>
  : <span className={`np-ic np-ic--ui ${className}`} aria-hidden="true"><Icon name={NAMES[n] || "file"} size={14} /></span>);

// ui.jsx simge kümesinde olmayanlar menüde en yakın karşılığıyla çizilir.
const MENU_ICONS = { database: "grid", home: "overview", table: "grid", gallery: "overview", type: "alignLeft", text: "alignLeft", number: "list", select: "circle", status: "circle", folderPlus: "folder", eyeOff: "ban", up: "chevronUp", downArrow: "chevronDown", leftArrow: "chevronLeft", rightArrow: "chevronRight", sort: "arrows", width: "swap", expand: "external", history: "rotate", backlink: "reply", template: "layers", menu: "list" };
const menuIcon = (n) => MENU_ICONS[n] || NAMES[n] || "file";
/** items: { label, icon, checked, onSelect, danger, disabled, hint } | "-" | { heading } */
export const Menu = ({ label, icon = "more", text, items, className = "np-ib", align = "end" }) => (
  <MenuButton
    label={label}
    icon={menuIcon(icon || "down")}
    text={text}
    align={align}
    size={14}
    className={`np-menu ${className === "np-ib" ? "" : className}`.trim()}
    items={items.filter(Boolean).filter((i) => !i.heading).map((i) => (i === "-" ? "-" : { label: i.label, icon: i.checked ? "check" : i.icon ? menuIcon(i.icon) : undefined, onClick: i.onSelect, danger: i.danger, disabled: i.disabled, hint: i.hint }))}
  />
);
export const Dialog = ({ title, onClose, footer, wide = false, children }) => <Modal title={title} onClose={onClose} footer={footer} width={wide ? 760 : 540}>{children}</Modal>;
export const Btn = ({ primary, small, danger, className = "", ...rest }) => <button type="button" className={`btn${primary ? " btn--primary" : ""}${small ? " btn--sm" : ""}${danger ? " btn--danger" : ""} ${className}`.trim()} {...rest} />;
export const LAYER = "np np-layer";
export const useAsk = () => { const confirm = useConfirm(); return (message, options = {}) => confirm({ title: options.title || "Emin misiniz?", message, danger: options.danger ?? true, confirmLabel: options.confirmLabel || "Sil" }); };
export const read = (key, fallback) => { try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; } };
export const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* yoksay */ } };
export const saveText = async (name, text) => {
  const ext = String(name).split(".").pop();
  const res = await window.elitlig.files.save(name, text, [{ name: ext.toUpperCase(), extensions: [ext] }]);
  if (res?.ok) window.elitlig.files.reveal(res.path);
};

const run = async (promise, { queue = false } = {}) => {
  const r = await promise;
  if (r.ok && (!r.queued || queue)) return r.data || {};
  const text = typeof r.error === "string" ? r.error : r.error?.message;
  throw Object.assign(new Error(text || "İşlem yapılamadı. Bağlantınızı denetleyin."), { status: r.error?.status, code: r.error?.code });
};
const N = "/api/tools/notes";
export const api = {
  page: (id) => run(get(`${N}/${id}/page`)),
  note: (id) => run(get(`${N}/${id}`, { pages: 1 })),
  updateNote: (id, values) => run(patch(`${N}/${id}`, values), { queue: true }),
  move: (id, to) => run(post(`${N}/${id}/move`, to)),
  relink: (id, from) => run(post(`${N}/${id}/relink`, { from }), { queue: true }),
  duplicate: (id) => run(post(`${N}/${id}/duplicate`)),
  find: (q) => run(get(`${N}/find`, { q })),
  trashMany: (ids) => run(post(`${N}/bulk`, { ids, action: "trash" }), { queue: true }),
  restoreMany: (ids) => run(post(`${N}/bulk`, { ids, action: "restore" }), { queue: true }),
  database: (id) => run(get(`${N}/${id}/database`)),
  updateDatabase: (id, body) => run(patch(`${N}/${id}/database`, body)),
  addRows: (id, body) => run(post(`${N}/${id}/rows`, body)),
  updateRows: (id, rows) => run(patch(`${N}/${id}/rows`, { rows })),
  updateProps: (id, props) => run(patch(`${N}/${id}/props`, { props }), { queue: true }),
  candidates: (id, params) => run(get(`${N}/${id}/candidates`, params)),
  comments: (id) => run(get(`${N}/${id}/comments`)),
  addComment: (id, body) => run(post(`${N}/${id}/comments`, body)),
  updateComment: (id, cid, body) => run(patch(`${N}/${id}/comments/${cid}`, body)),
  removeComment: (id, cid) => run(del(`${N}/${id}/comments/${cid}`)),
  templates: () => run(get(`${N}/templates`)),
  saveTemplate: (body) => run(post(`${N}/templates`, body)),
  removeTemplate: (id) => run(del(`${N}/templates/${id}`)),
  uploadImage: async (file) => {
    const r = await window.elitlig.notes.uploadImage({ name: file.name, mime: file.type, data: new Uint8Array(await file.arrayBuffer()) });
    const url = r?.data?.url || r?.url;
    if (!r?.ok || !url) throw new Error((typeof r?.error === "string" ? r.error : r?.error?.message) || "Görsel yüklenemedi.");
    return url;
  },
};
