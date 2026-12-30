// Muhasebe defterlerinin masaüstü parçaları. Görünümler (books/*.jsx) siteyle aynı
// dosyadır; platforma özgü her şey (istek, pencere, simge, menü, dosya kaydetme,
// yazdırma) bu dosyada toplanır. Sitedeki eşi aynı adları verir.
import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { Empty as BaseEmpty, Field as BaseField, Icon as BaseIcon, MenuButton, Modal as BaseModal, Spinner, useConfirm, useToast } from "../../../components/ui";
import { del, get, patch, post, put, refreshAll, request, useCommand, useResource } from "../../../api";
import { formatMoney } from "../../../lib/helpers";
import { workbookToXlsx } from "../../../lib/sheets/xlsxExport";
import { xlsxToWorkbook } from "../../../lib/sheets/xlsxImport";
import { createEvaluator } from "../../../lib/sheets/sheetEngine";
import { decodeText } from "../../../lib/sheets/importFile";
import { sectionsToBook, sectionsToCsv } from "./docs";
import { bookRows, readAmount, readCsv } from "./booksUtils";
import "./books.css";

export const isDesktopApp = true;
export const useNarrow = () => {
  const [narrow, setNarrow] = useState(() => window.innerWidth <= 720);
  useEffect(() => { const on = () => setNarrow(window.innerWidth <= 720); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, []);
  return narrow;
};
export const money = (v) => formatMoney(v, 2);

/* ---------------------------------- istek ---------------------------------- */
// Para hareketleri çevrimdışı kuyruğa alınmaz: bağlantı yoksa hata gösterilir.
const BASE = "/api/finance/books";
export const books = {
  get: (path, params) => get(BASE + path, params),
  post: (path, body) => post(BASE + path, body || {}, { queue: false }),
  put: (path, body) => put(BASE + path, body || {}),
  patch: (path, body) => patch(BASE + path, body || {}),
  del: (path) => del(BASE + path),
};
/** Muhasebe defterleri dışındaki uçlar (düzenli ödeme, hesap hareketi, fiş). */
export const send = (method, path, body) => request({ method: method.toUpperCase(), path, body, queue: false });

/** Veriyi yükler; { data, loading, error, reload }. path boşsa istek yapılmaz. */
export function useBook(path, params) {
  const res = useResource(path ? BASE + path : "", params, { enabled: Boolean(path) });
  const { reload } = res;
  return { ...res, reload: useCallback(() => reload({ quiet: true }), [reload]) };
}

/* ---------------------------------- arayüz ---------------------------------- */
const ICONS = {
  edit: "pencil", in: "arrowDown", out: "chevronUp", up: "trend", down: "arrowDown", card: "receipt", party: "users", invoice: "receipt", quote: "file", cheque: "clipboard", print: "printer", excel: "grid", file: "paperclip", upload: "upload",
  whatsapp: "message", split: "layers", back: "chevronLeft", next: "chevronRight", save: "pin", settings: "sliders", project: "briefcase", merge: "swap", bolt: "zap", chart: "trend",
};
export const Icon = ({ name, size = 14 }) => <BaseIcon name={ICONS[name] || name} size={size} />;

const SIZES = { sm: 460, md: 560, lg: 720, xl: 1040 };
export const Modal = ({ title, onClose, footer, children, size = "md" }) => (
  <BaseModal title={title} onClose={onClose} width={SIZES[size]} footer={footer && <div className="ac ac-foot">{footer}</div>}><div className="ac ac-modal">{children}</div></BaseModal>
);
export const Field = ({ label, hint, wide, children }) => <BaseField label={label} hint={hint} className={wide ? "is-wide" : ""}>{children}</BaseField>;
export const inputClass = "";
export const MoneyInput = React.forwardRef(function MoneyInput({ value, className, ...rest }, ref) {
  const bad = Number.isNaN(readAmount(value));
  return <input ref={ref} inputMode="decimal" autoComplete="off" placeholder="0,00" {...rest} value={value ?? ""} className={bad ? "is-invalid" : undefined} aria-invalid={bad || undefined} title={bad ? "Tutarı 1.250,50 biçiminde yazın" : rest.title} />;
});

/** kind: primary | soft | danger | (boş) */
export const Btn = ({ kind = "", small = false, icon, children, className = "", ...rest }) => (
  <button type="button" {...rest} className={`btn ${kind === "primary" ? "btn--primary" : kind === "danger" ? "btn--danger-ghost" : kind === "soft" ? "btn--soft" : ""}${small ? " btn--sm" : ""} ${className}`.trim()}>{icon && <Icon name={icon} />}{children}</button>
);
export const Menu = ({ items, label = "Diğer işlemler", icon }) => (
  <MenuButton label={label} icon={icon || "more"} items={items.filter(Boolean).map(({ onSelect, icon: name, ...m }) => ({ ...m, icon: ICONS[name] || name, onClick: onSelect }))} />
);
export const Empty = ({ icon, title, text, action }) => <BaseEmpty icon={ICONS[icon] || icon} title={title} text={text} action={action} />;
export const Loading = () => <Spinner />;

/** notify(mesaj, "success" | "error") */
export const useNotify = () => { const toast = useToast(); return useCallback((message, tone = "success") => { toast(message, { tone, ...(tone === "error" ? { timeout: 5000 } : {}) }); if (tone !== "error") refreshAll(); }, [toast]); };
/** ask({ title, message, confirm, danger }) → Promise<boolean> */
export const useAsk = () => { const confirm = useConfirm(); return useCallback(({ confirm: confirmLabel, ...rest }) => confirm({ ...rest, confirmLabel }), [confirm]); };

const SectionContext = React.createContext(null);
export const SectionProvider = SectionContext.Provider;
/** Bölümün birincil düğmesi ve "…" işlemleri sayfa başlığında durur. */
export function useSection({ primary = null, menu = [] }) {
  const register = useContext(SectionContext);
  const latest = useRef({});
  latest.current = { primary, menu: menu.filter(Boolean) };
  const signature = JSON.stringify([primary && [primary.label, primary.icon, Boolean(primary.disabled)], latest.current.menu.map((m) => [m.label, Boolean(m.disabled)])]);
  useCommand("new", () => { if (register) latest.current.primary?.onClick?.(); });
  useEffect(() => {
    if (!register) return undefined;
    const now = latest.current;
    register({
      primary: now.primary && { ...now.primary, icon: ICONS[now.primary.icon] || now.primary.icon || "plus", onClick: () => latest.current.primary?.onClick?.() },
      menu: now.menu.map((m) => ({ label: m.label, icon: ICONS[m.icon] || m.icon, disabled: m.disabled, danger: m.danger, onClick: () => latest.current.menu.find((x) => x.label === m.label)?.onSelect?.() })),
    });
    return () => register(null);
  }, [register, signature]);
  return Boolean(register);
}

/* ---------------------------------- çıktı ---------------------------------- */
export const printDoc = (html, title) => window.elitlig.print(html, title);
export const pdfDoc = async (html, title) => { const res = await window.elitlig.pdf(html, title); if (res?.ok && res.path) window.elitlig.files.reveal(res.path); return res; };
export async function exportSections(kind, name, sections) {
  let data = null;
  if (kind === "csv") data = sectionsToCsv(sections); else { const book = sectionsToBook(sections); data = workbookToXlsx(book, createEvaluator(book), { title: name }); }
  const res = await window.elitlig.files.save(`${name}.${kind === "csv" ? "csv" : "xlsx"}`, data, [{ name: kind === "csv" ? "CSV" : "Excel", extensions: [kind === "csv" ? "csv" : "xlsx"] }]);
  if (res?.ok) window.elitlig.files.reveal(res.path);
  return Boolean(res?.ok);
}
export const openLink = (url) => window.elitlig.app.openExternal(url);
export const copyText = (text) => navigator.clipboard.writeText(text);
export const saveBytes = async (name, bytes) => { const res = await window.elitlig.files.save(name, bytes, [{ name: "Belge", extensions: [name.split(".").pop()] }]); if (res?.ok) window.elitlig.files.reveal(res.path); };

/** Excel / CSV dosyası → satırlar dizisi (ilk dolu sayfa). */
export async function readTable(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return bookRows((await xlsxToWorkbook(bytes)).book);
  if (/\.xls$/i.test(file.name)) throw new Error("Eski Excel biçimi (.xls) açılamıyor. Dosyayı Excel'de .xlsx olarak kaydedip yeniden seçin.");
  if (/\.pdf$/i.test(file.name)) throw new Error("PDF ekstre okunamıyor. Bankanızın sitesinden Excel ya da CSV olarak indirin.");
  return readCsv(decodeText(bytes));
}
