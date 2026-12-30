// Tablolar: grafiklerin .xlsx dosyasına yazılması ve dosyadan okunması.
// Grafik XML'i (DrawingML) değerleri de içerir; Excel açılışta aralıktan tazeler.
import { addr, colName } from "./sheetEngine";
import { parseRange, parseSource, rowHeight, colWidth } from "./sheetModel";
import { chartData } from "./sheetCharts";

const EMU = 9525; // 1 px
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
const NS = 'xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const fill = (hex) => `<a:solidFill><a:srgbClr val="${hex.slice(1).toUpperCase()}"/></a:solidFill>`;

const strRef = (ref, list) => `<c:strRef><c:f>${esc(ref)}</c:f><c:strCache><c:ptCount val="${list.length}"/>${list.map((t, i) => `<c:pt idx="${i}"><c:v>${esc(t)}</c:v></c:pt>`).join("")}</c:strCache></c:strRef>`;
const numRef = (ref, list) => `<c:numRef><c:f>${esc(ref)}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${list.length}"/>${list.map((v, i) => (v == null ? "" : `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`)).join("")}</c:numCache></c:numRef>`;

/** Grafik parçası (xl/charts/chartN.xml) ya da null (veri yoksa). rangeOf({si,r1,c1,r2,c2}) → "Sayfa!$A$1:$A$5". */
export function chartXml(book, ev, chart, si, rangeOf) {
  const data = chartData(book, ev, chart, si);
  if (data.error || data.empty) return null;
  const pie = chart.type === "pie" || chart.type === "doughnut";
  const list = pie ? data.series.slice(0, 1) : data.series;
  const line = chart.type === "line";
  const ser = list.map((s, i) => {
    const tx = s.nameAt ? `<c:tx>${strRef(rangeOf(s.nameAt), [s.name])}</c:tx>` : `<c:tx><c:v>${esc(s.name)}</c:v></c:tx>`;
    const sp = pie ? "" : line ? `<c:spPr><a:ln w="28575" cap="rnd">${fill(s.color)}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="5"/><c:spPr>${fill(s.color)}</c:spPr></c:marker>` : `<c:spPr>${fill(s.color)}</c:spPr>${chart.type === "column" || chart.type === "bar" ? '<c:invertIfNegative val="0"/>' : ""}`;
    const pts = pie ? s.values.map((_, k) => `<c:dPt><c:idx val="${k}"/><c:bubble3D val="0"/><c:spPr>${fill(data.slices[k % data.slices.length]?.color || "#94a3b8")}</c:spPr></c:dPt>`).join("") : "";
    const labels = chart.labels ? `<c:dLbls><c:showLegendKey val="0"/><c:showVal val="${pie ? 0 : 1}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="${pie ? 1 : 0}"/><c:showBubbleSize val="0"/></c:dLbls>` : "";
    const cat = data.catAt ? `<c:cat>${strRef(rangeOf(data.catAt), data.cats)}</c:cat>` : "";
    return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>${tx}${sp}${pts}${labels}${cat}<c:val>${numRef(rangeOf(s.at), s.values)}</c:val>${line ? '<c:smooth val="0"/>' : ""}</c:ser>`;
  }).join("");
  const stacked = Boolean(chart.stacked);
  const axes = '<c:axId val="111111111"/><c:axId val="222222222"/>';
  const grouping = `<c:grouping val="${stacked ? "stacked" : chart.type === "column" || chart.type === "bar" ? "clustered" : "standard"}"/>`;
  const plot = {
    column: () => `<c:barChart><c:barDir val="col"/>${grouping}<c:varyColors val="0"/>${ser}<c:gapWidth val="60"/>${stacked ? '<c:overlap val="100"/>' : ""}${axes}</c:barChart>`,
    bar: () => `<c:barChart><c:barDir val="bar"/>${grouping}<c:varyColors val="0"/>${ser}<c:gapWidth val="60"/>${stacked ? '<c:overlap val="100"/>' : ""}${axes}</c:barChart>`,
    line: () => `<c:lineChart>${grouping}<c:varyColors val="0"/>${ser}<c:marker val="1"/>${axes}</c:lineChart>`,
    area: () => `<c:areaChart>${grouping}<c:varyColors val="0"/>${ser}${axes}</c:areaChart>`,
    pie: () => `<c:pieChart><c:varyColors val="1"/>${ser}<c:firstSliceAng val="0"/></c:pieChart>`,
    doughnut: () => `<c:doughnutChart><c:varyColors val="1"/>${ser}<c:firstSliceAng val="0"/><c:holeSize val="58"/></c:doughnutChart>`,
  }[chart.type] || (() => "");
  const horizontal = chart.type === "bar";
  const axis = pie ? "" : `<c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="${horizontal ? "maxMin" : "minMax"}"/></c:scaling><c:delete val="0"/><c:axPos val="${horizontal ? "l" : "b"}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:crossAx val="222222222"/><c:crosses val="autoZero"/></c:catAx><c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${horizontal ? "b" : "l"}"/><c:majorGridlines><c:spPr><a:ln w="6350">${fill("#e2e8f0")}</a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="111111111"/><c:crosses val="${horizontal ? "max" : "autoZero"}"/></c:valAx>`;
  const title = chart.title ? `<c:title><c:tx><c:rich><a:bodyPr/><a:p><a:pPr><a:defRPr sz="1300" b="1"/></a:pPr><a:r><a:rPr lang="tr-TR" sz="1300" b="1"/><a:t>${esc(chart.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>` : "";
  const legend = !chart.noLegend && (pie || list.length > 1) ? `<c:legend><c:legendPos val="${pie ? "r" : "b"}"/><c:overlay val="0"/></c:legend>` : "";
  return `${HEAD}<c:chartSpace ${NS}><c:roundedCorners val="0"/><c:chart>${title}<c:autoTitleDeleted val="${title ? 0 : 1}"/><c:plotArea><c:layout/>${plot()}${axis}</c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`;
}

/** Sayfanın çizim parçası: her grafiği hücresine bağlar. charts: [{ chart, rid }]. */
export function drawingXml(charts) {
  const body = charts.map(({ chart, rid }, i) => `<xdr:oneCellAnchor><xdr:from><xdr:col>${chart.c}</xdr:col><xdr:colOff>${Math.max(0, Math.round((chart.dx || 0) * EMU))}</xdr:colOff><xdr:row>${chart.r}</xdr:row><xdr:rowOff>${Math.max(0, Math.round((chart.dy || 0) * EMU))}</xdr:rowOff></xdr:from><xdr:ext cx="${Math.round((chart.w || 480) * EMU)}" cy="${Math.round((chart.h || 280) * EMU)}"/><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Grafik ${i + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="${rid}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>`).join("");
  return `${HEAD}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${body}</xdr:wsDr>`;
}

/* ---------------------------------- okuma ---------------------------------- */

const all = (n, tag) => (n ? [...n.getElementsByTagNameNS("*", tag)] : []);
const kids = (n, tag) => (n ? [...n.childNodes].filter((x) => x.nodeType === 1 && x.localName === tag) : []);
const kid = (n, tag) => kids(n, tag)[0] || null;
const num = (n) => Number(n?.textContent) || 0;

/** Çizim bağlantıları: [{ rid, r, c, dx, dy, w, h }]; pictures: resim ve şekil sayısı. */
export function readDrawing(doc, sheet) {
  const out = [];
  let others = 0;
  for (const tag of ["twoCellAnchor", "oneCellAnchor", "absoluteAnchor"]) {
    for (const a of all(doc, tag)) {
      const ref = all(a, "chart").find((x) => /chart$/.test(x.namespaceURI || ""));
      if (!ref) { others += 1; continue; }
      const rid = ref.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") || ref.getAttribute("r:id");
      const from = kid(a, "from");
      const to = kid(a, "to");
      const ext = kid(a, "ext");
      const p = { rid, c: num(kid(from, "col")), r: num(kid(from, "row")), dx: Math.round(num(kid(from, "colOff")) / EMU), dy: Math.round(num(kid(from, "rowOff")) / EMU), w: 480, h: 280 };
      if (ext) { p.w = Math.round(Number(ext.getAttribute("cx")) / EMU); p.h = Math.round(Number(ext.getAttribute("cy")) / EMU); } else if (to) {
        let w = num(kid(to, "colOff")) / EMU - p.dx;
        for (let c = p.c; c < num(kid(to, "col")) && c < p.c + 100; c += 1) w += colWidth(sheet, c);
        let h = num(kid(to, "rowOff")) / EMU - p.dy;
        for (let r = p.r; r < num(kid(to, "row")) && r < p.r + 300; r += 1) h += rowHeight(sheet, r);
        p.w = Math.round(w); p.h = Math.round(h);
      }
      p.w = Math.min(2000, Math.max(220, p.w || 480));
      p.h = Math.min(1500, Math.max(150, p.h || 280));
      out.push(p);
    }
  }
  return { anchors: out, others };
}

const TYPES = { barChart: "column", bar3DChart: "column", lineChart: "line", line3DChart: "line", areaChart: "area", area3DChart: "area", pieChart: "pie", pie3DChart: "pie", doughnutChart: "doughnut" };

/** Grafik parçasını uygulamanın grafiğine çevirir; desteklenmiyorsa null. */
export function readChart(doc, prefixOf) {
  const plot = all(doc, "plotArea")[0];
  const nodes = plot ? [...plot.childNodes].filter((n) => n.nodeType === 1 && /Chart$/.test(n.localName)) : [];
  if (nodes.length !== 1 || !TYPES[nodes[0].localName]) return null;
  const node = nodes[0];
  let type = TYPES[node.localName];
  if (type === "column" && kid(node, "barDir")?.getAttribute("val") === "bar") type = "bar";
  const refOf = (n) => parseSource(all(n, "f")[0]?.textContent || "");
  const sers = kids(node, "ser").map((s) => ({ name: refOf(kid(s, "tx")), cat: refOf(kid(s, "cat")), val: refOf(kid(s, "val")) }));
  if (!sers.length || sers.some((s) => !s.val?.rect)) return null;
  const sheet = sers[0].val.sheet;
  if (sers.some((s) => s.val.sheet !== sheet)) return null;
  const vertical = sers.every((s) => s.val.rect.c1 === s.val.rect.c2) && !(sers.length > 1 && sers.every((s) => s.val.rect.r1 === s.val.rect.r2));
  const T = (r) => (vertical ? r : { r1: r.c1, r2: r.c2, c1: r.r1, c2: r.r2 });
  const U = T; // çevirme kendi tersidir
  const base = T(sers[0].val.rect);
  if (sers.some((s) => { const r = T(s.val.rect); return r.c1 !== r.c2 || r.r1 !== base.r1 || r.r2 !== base.r2; })) return null;
  const heads = sers.every((s) => s.name?.rect && T(s.name.rect).r1 < base.r1);
  const r1 = heads ? T(sers[0].name.rect).r1 : base.r1;
  if (heads && r1 !== base.r1 - 1) return null;
  const cols = [];
  const cat = sers[0].cat?.rect ? T(sers[0].cat.rect) : null;
  if (cat) for (let c = cat.c1; c <= cat.c1; c += 1) cols.push(c);
  for (const s of sers) cols.push(T(s.val.rect).c1);
  const blocks = [];
  for (const c of cols) { const last = blocks[blocks.length - 1]; if (last && last.c2 === c - 1) last.c2 = c; else blocks.push({ r1, r2: base.r2, c1: c, c2: c }); }
  if (!vertical && blocks.length > 1) return null; // satır yönünde yalnız bitişik aralık
  const text = (r) => `${addr(r.c1, r.r1)}:${addr(r.c2, r.r2)}`;
  const title = all(kid(all(doc, "chart")[0], "title"), "t").map((t) => t.textContent).join("").slice(0, 120);
  const grouping = kid(node, "grouping")?.getAttribute("val") || "";
  return {
    type,
    ref: blocks.map((b) => `${prefixOf(sheet)}${text(U(b))}`).join(";"),
    title,
    ...(vertical ? {} : { byRow: true }),
    ...(/stacked/i.test(grouping) ? { stacked: true } : {}),
    ...(all(doc, "legend").length ? {} : { noLegend: true }),
  };
}

export const absText = ({ r1, c1, r2, c2 }) => { const one = (c, r) => `$${colName(c)}$${r + 1}`; return r1 === r2 && c1 === c2 ? one(c1, r1) : `${one(c1, r1)}:${one(c2, r2)}`; };
export const isRangeText = (t) => Boolean(parseRange(t));
