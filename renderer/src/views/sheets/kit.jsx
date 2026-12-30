// Tablolar arayüzünün masaüstüne özgü parçaları: pencere, bildirim, sunucu
// istekleri, dosya aç / kaydet, yazdırma, dışa aktarma menüsü. Düzenleyicinin
// kalanı web sitesiyle aynıdır; orada bu dosyanın karşılığı ayrıdır.
import React, { useEffect, useState } from "react";
import ExportButton from "../../components/ExportButton";
import { Field, Modal, keyLabel, useConfirm, useToast } from "../../components/ui";
import { get, post, request } from "../../api";
import { sheetReport } from "../../lib/export/reports";
import { markPrintHandled } from "../../lib/export/exportRegistry";
import { relativeTime } from "../../lib/helpers";
import { useCommandGate } from "../../workspace/gate";
import ShareDialog from "./ShareDialog";
import { addr, formatValue, styleAt, usedBounds } from "./lib";
import "./kit.css";

export { Field, Modal, ShareDialog, keyLabel, relativeTime, useConfirm, useToast };
export const isDesktop = true;
const path = (id, rest = "") => `/api/tools/sheets/${id}${rest}`;

/** Her çağrı { ok, data, error, offline } döner. */
export const sheetApi = {
  load: (id) => request({ path: path(id), cache: true }),
  save: (id, body) => request({ method: "PATCH", path: path(id), body, queue: false }),
  version: (id) => get(path(id, "/version")),
  history: (id) => get(path(id, "/history")),
  historyItem: (id, vid) => get(path(id, `/history/${vid}`)),
  restore: (id, vid) => post(path(id, `/history/${vid}/restore`), {}, { queue: false }),
};
export const openUrl = (url) => window.elitlig.app.openExternal(url);
export const onSharedOpened = () => {};

const TYPES = { xlsx: ["Excel", ["xlsx"]], csv: ["CSV", ["csv"]] };
export async function pickSheetFile() {
  const file = await window.elitlig.files.open([{ name: "Excel / CSV", extensions: ["xlsx", "xlsm", "csv", "tsv", "txt"] }]);
  return file?.ok ? { name: file.name, data: file.data } : null;
}
export async function saveFile(name, data, kind) {
  const [label, extensions] = TYPES[kind];
  const res = await window.elitlig.files.save(name, data, [{ name: label, extensions }]);
  if (res?.ok) window.elitlig.files.reveal(res.path);
}
/** Baskı: pdf true ise doğrudan PDF dosyası. */
export function printHtml(html, title, { landscape = false, pdf = false } = {}) {
  if (pdf) window.elitlig.pdf(html, title, { landscape });
  else window.elitlig.print(html, title);
}
export const canPdf = true;

export function useDark() {
  const query = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  const [dark, setDark] = useState(Boolean(query?.matches));
  useEffect(() => {
    if (!query) return undefined;
    const on = () => setDark(query.matches);
    query.addEventListener?.("change", on);
    return () => query.removeEventListener?.("change", on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return dark;
}

/** Uygulama menüsündeki komutlar (Dışa aktar, Yazdır, Bul). */
export function useHostCommands({ exportXlsx, print, find }) {
  const gate = useCommandGate();
  useEffect(() => window.elitlig.onCommand((cmd) => {
    if (!gate()) return;
    if (cmd === "export") exportXlsx();
    if (cmd === "print") { markPrintHandled(); print(); }
    if (cmd === "find") find();
  }));
}

export function ExportControl({ title, book, si, evaluator, items }) {
  const sheet = book.sheets[si];
  return (
    <ExportButton id="sheet" title={title} formats={["pdf", "docx", "md", "json"]} print={false}
      scopes={[{ value: "view", label: `Bu sayfa (${sheet.name})` }, ...(book.sheets.length > 1 ? [{ value: "all", label: `Tüm sayfalar (${book.sheets.length})` }] : [])]}
      report={({ scope }) => sheetReport(title, (scope === "all" ? book.sheets.map((sh, i) => [sh, i]) : [[sheet, si]]).map(([sh, i]) => {
        const u = usedBounds(sh);
        const s = evaluator.spillBounds(i);
        const rows = Array.from({ length: Math.max(u.rows, s.rows) }, (_, r) => Array.from({ length: Math.max(u.cols, s.cols) }, (_x, c) => String(formatValue(evaluator.value(i, addr(c, r)), styleAt(sh, r, c)))));
        return { name: sh.name, rows };
      }))}
      extraItems={items.map((it) => ({ label: it.label, icon: { excel: "grid", csv: "download", pdf: "printer", print: "printer" }[it.key], onClick: it.onClick }))} />
  );
}
