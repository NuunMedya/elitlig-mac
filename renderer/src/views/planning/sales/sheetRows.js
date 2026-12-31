// Çalışma kitabının ilk dolu sayfasını düz satırlara çevirir. Site ve masaüstünde aynıdır.
const column = (letters) => [...letters].reduce((sum, char) => sum * 26 + char.charCodeAt(0) - 64, 0) - 1;

export function sheetRows(book, limit = 5001) {
  const sheet = (book?.sheets || []).find((item) => Object.keys(item.cells || {}).length);
  if (!sheet) return [];
  const rows = [];
  Object.entries(sheet.cells).forEach(([key, cell]) => {
    const [, letters, number] = key.match(/^([A-Z]+)(\d+)$/) || [];
    const row = Number(number) - 1;
    if (!letters || row >= limit) return;
    (rows[row] ||= [])[column(letters)] = String(cell?.v ?? "").replace(/^'/, "");
  });
  return Array.from(rows, (row) => Array.from(row || [], (cell) => cell ?? "")).filter((row) => row.some((cell) => cell.trim()));
}
