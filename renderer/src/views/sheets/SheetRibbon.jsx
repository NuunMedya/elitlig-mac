// Tablolar: Excel'in şeridine benzeyen, sıkı (tek satırlık) araç çubuğu.
// Sekmeler: Giriş (pano, yazı tipi, hizalama, sayı, biçimler, hücreler,
// düzenleme) · Ekle · Formüller · Veri · Görünüm. Yer daraldıkça yazılar
// gizlenip simgeler kalır; telefonda çubuk yana kaydırılır.
import React, { useEffect, useState } from "react";
import { keyLabel } from "./kit";
import { BORDER_STYLES, CHART_TYPES, FONT_FAMILIES, FONT_SIZES, FUNCTION_LIST, NUMBER_FORMATS } from "./lib";
import { ColorButton, ColorGrid, Drop, MenuList, SIcon } from "./sheetUi";

const TABS = [["home", "Giriş"], ["insert", "Ekle"], ["formulas", "Formüller"], ["data", "Veri"], ["view", "Görünüm"]];
const BORDER_LABELS = { thin: "İnce", medium: "Orta", thick: "Kalın", dashed: "Kesikli", dotted: "Noktalı", double: "Çift" };
export const CELL_STYLES = [
  { label: "Başlık", style: { b: true, fs: 15, c: "#1f3864" } },
  { label: "Başlık satırı", style: { b: true, bg: "#d9e1f2", bd: { b: { s: "medium", c: "#4472c4" } } } },
  { label: "Toplam", style: { b: true, bd: { t: { s: "thin", c: "#4472c4" }, b: { s: "double", c: "#4472c4" } } } },
  { label: "İyi", style: { bg: "#c6efce", c: "#006100" } },
  { label: "Kötü", style: { bg: "#ffc7ce", c: "#9c0006" } },
  { label: "Nötr", style: { bg: "#ffeb9c", c: "#9c5700" } },
  { label: "Giriş", style: { bg: "#ffcc99", c: "#3f3f76", bd: { t: { s: "thin", c: "#7f7f7f" }, r: { s: "thin", c: "#7f7f7f" }, b: { s: "thin", c: "#7f7f7f" }, l: { s: "thin", c: "#7f7f7f" } } } },
  { label: "Not", style: { bg: "#ffffcc", bd: { t: { s: "thin", c: "#b2b2b2" }, r: { s: "thin", c: "#b2b2b2" }, b: { s: "thin", c: "#b2b2b2" }, l: { s: "thin", c: "#b2b2b2" } } } },
  { label: "Vurgu", style: { bg: "#4472c4", c: "#ffffff", b: true } },
];
const KNOWN = new Set(FUNCTION_LIST.map((f) => f.tr));
// Formüller sekmesindeki kısayollar: her grupta en çok kullanılanlar; tamamı "İşlev ekle"dedir.
const FN_GROUPS = [
  ["Mantıksal", ["EĞER", "ÇOKEĞER", "VE", "YADA", "DEĞİL", "EĞERHATA", "EĞERYOKSA", "İLKEŞLEŞEN"]],
  ["Metin", ["BİRLEŞTİR", "METİNBİRLEŞTİR", "SOLDAN", "SAĞDAN", "PARÇAAL", "UZUNLUK", "KIRP", "BÜYÜKHARF", "KÜÇÜKHARF", "YAZIM.DÜZENİ", "YERİNEKOY", "BUL", "MBUL", "METNEÇEVİR", "SAYIYAÇEVİR"]],
  ["Tarih", ["BUGÜN", "ŞİMDİ", "TARİH", "ZAMAN", "YIL", "AY", "GÜN", "SAAT", "DAKİKA", "HAFTANINGÜNÜ", "SERİTARİH", "SERİAY", "GÜNSAY", "TAMİŞGÜNÜ", "İŞGÜNÜ", "ETARİHLİ"]],
  ["Arama", ["ÇAPRAZARA", "DÜŞEYARA", "YATAYARA", "İNDİS", "KAÇINCI", "FİLTRE", "SIRALA", "BENZERSİZ", "SIRALI", "ELEMAN", "KAYDIR", "DOLAYLI"]],
  ["Matematik", ["TOPLA", "ETOPLA", "ÇOKETOPLA", "ALTTOPLAM", "TOPLA.ÇARPIM", "ÇARPIM", "YUVARLA", "YUKARIYUVARLA", "AŞAĞIYUVARLA", "TAMSAYI", "MOD", "MUTLAK", "RASTGELEARADA"]],
  ["İstatistik", ["ORTALAMA", "EĞERORTALAMA", "BAĞ_DEĞ_SAY", "BAĞ_DEĞ_DOLU_SAY", "EĞERSAY", "ÇOKEĞERSAY", "MİN", "MAK", "ÇOKEĞERMAK", "ÇOKEĞERMİN", "ORTANCA", "BÜYÜK", "KÜÇÜK", "RANK", "YÜZDEBİRLİK", "STDSAPMA"]],
  ["Finans", ["DEVRESEL_ÖDEME", "BD", "GD", "NBD", "İÇ_VERİM_ORANI", "FAİZ_ORANI", "TAKSİT_SAYISI"]],
].map(([label, names]) => [label, names.filter((n) => KNOWN.has(n))]).filter(([, names]) => names.length);

function Btn({ icon, label, title, on, onClick, disabled }) {
  return (
    <button type="button" className={`sx-btn ${icon ? "has-icon" : ""} ${on ? "is-on" : ""}`} title={title} aria-label={title} aria-pressed={on || undefined} onClick={onClick} disabled={disabled}>
      {icon && <SIcon name={icon} />}{label && <span>{label}</span>}
    </button>
  );
}
const Group = ({ label, children }) => <div className="sx-group" role="group" aria-label={label} title={label}>{children}</div>;

export default function SheetRibbon({ api }) {
  const [tab, setTab] = useState(() => { try { return localStorage.getItem("sheets.ribbonTab") || "home"; } catch { return "home"; } });
  useEffect(() => { try { localStorage.setItem("sheets.ribbonTab", tab); } catch { /* yoksay */ } }, [tab]);
  const [folded, setFolded] = useState(() => { try { return localStorage.getItem("sheets.ribbonFolded") === "1"; } catch { return false; } });
  useEffect(() => { try { localStorage.setItem("sheets.ribbonFolded", folded ? "1" : "0"); } catch { /* yoksay */ } }, [folded]);
  const s = api.style;
  const ro = api.readOnly;
  const [borderSpec, setBorderSpec] = useState({ s: "thin", c: "#000000" });
  const [fontSize, setFontSize] = useState(String(s.fs || 10));
  useEffect(() => setFontSize(String(s.fs || 10)), [s.fs]);
  const applySize = () => { const n = Number(String(fontSize).replace(",", ".")); if (n >= 1 && n <= 409) api.setStyle({ fs: n === 10 ? null : n }); else setFontSize(String(s.fs || 10)); };

  const borders = [
    ["all", "borderAll", "Tüm kenarlıklar"], ["outer", "borderOuter", "Dış kenarlıklar"], ["inner", "borderInner", "İç kenarlıklar"],
    ["bottom", "borderBottom", "Alt kenarlık"], ["top", "borderTop", "Üst kenarlık"], ["left", "borderLeft", "Sol kenarlık"], ["right", "borderRight", "Sağ kenarlık"],
    ["thickOuter", "borderOuter", "Kalın dış kenarlık"], ["bottomDouble", "borderBottom", "Çift alt kenarlık"], ["bottomThick", "borderBottom", "Kalın alt kenarlık"],
    ["none", "borderNone", "Kenarlık yok"],
  ];

  return (
    <div className="sx-ribbon" onClick={(e) => { const b = e.target.closest?.("button"); if (b && !b.hasAttribute("aria-haspopup")) api.refocus?.(); }}>
      <div className="sx-tabs" role="tablist">
        {TABS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={`sx-tab ${tab === k ? "is-active" : ""}`} onClick={() => { setTab(k); setFolded(false); }}>{label}</button>)}
        <span className="sx-tabs__spacer" />
        <Btn icon="undo" title={keyLabel("Geri al (⌘Z)")} onClick={api.undo} disabled={ro || !api.canUndo} />
        <Btn icon="redo" title={keyLabel("Yinele (⌘Y)")} onClick={api.redo} disabled={ro || !api.canRedo} />
        <Btn icon={folded ? "chevronDown" : "collapse"} title={folded ? "Şeridi aç" : "Şeridi daralt"} onClick={() => setFolded((v) => !v)} />
      </div>
      {!folded && <div className={`sx-bar sx-bar--${tab}`} role="toolbar" aria-label="Araç çubuğu">
        {tab === "home" && (<>
          <Group label="Pano">
            <Drop split icon="paste" title={keyLabel("Yapıştır (⌘V)")} onMain={() => api.paste("all")} disabled={ro} menu={[
              { label: "Yapıştır", icon: "paste", hint: keyLabel("⌘V"), onClick: () => api.paste("all") },
              { label: "Değerleri yapıştır", hint: keyLabel("⇧⌘V"), onClick: () => api.paste("values") },
              { label: "Formülleri yapıştır", onClick: () => api.paste("formulas") },
              { label: "Biçimleri yapıştır", onClick: () => api.paste("formats") },
              { label: "Satır ve sütunları çevirerek", onClick: () => api.paste("transpose") },
              "-",
              { label: "Özel yapıştır…", icon: "paste2", hint: keyLabel("⌥⌘V"), onClick: api.openPasteSpecial },
            ]} />
            <Btn icon="cut" title={keyLabel("Kes (⌘X)")} onClick={api.cut} disabled={ro} />
            <Btn icon="copy" title={keyLabel("Kopyala (⌘C)")} onClick={api.copy} />
            <Btn icon="painter" title="Biçim boyacısı (çift tık: kilitli)" on={api.painterOn} onClick={() => api.painter(false)} disabled={ro} />
          </Group>
          <Group label="Yazı tipi">
            <select className="sx-select sx-select--font" value={s.ff || ""} onChange={(e) => api.setStyle({ ff: e.target.value || null })} disabled={ro} title="Yazı tipi" aria-label="Yazı tipi">
              {FONT_FAMILIES.map((f) => <option key={f || "def"} value={f} style={f ? { fontFamily: f } : undefined}>{f || "Varsayılan"}</option>)}
            </select>
            <input className="sx-input sx-input--size" list="sx-font-sizes" value={fontSize} disabled={ro} title="Yazı boyutu" aria-label="Yazı boyutu"
              onChange={(e) => setFontSize(e.target.value)} onBlur={applySize} onKeyDown={(e) => { if (e.key === "Enter") { applySize(); api.focusGrid(); } }} />
            <datalist id="sx-font-sizes">{FONT_SIZES.map((n) => <option key={n} value={n} />)}</datalist>
            <Btn icon="bold" title={keyLabel("Kalın (⌘B)")} on={s.b} onClick={() => api.toggle("b")} disabled={ro} />
            <Btn icon="italic" title={keyLabel("İtalik (⌘I)")} on={s.i} onClick={() => api.toggle("i")} disabled={ro} />
            <Btn icon="underline" title={keyLabel("Altı çizili (⌘U)")} on={s.u} onClick={() => api.toggle("u")} disabled={ro} />
            <Drop split icon={borders.find((b) => b[0] === api.lastBorder)?.[1] || "borderBottom"} title="Kenarlıklar" onMain={() => api.borders(api.lastBorder || "bottom", borderSpec)} disabled={ro} wide>
              {(close) => (
                <div className="sx-borders">
                  <MenuList onClose={close} items={borders.map(([mode, icon, label]) => ({ label, icon, onClick: () => api.borders(mode, borderSpec) }))} />
                  <div className="sx-borders__opts">
                    <div className="sx-colors__label">Çizgi stili</div>
                    <div className="sx-borders__styles">
                      {BORDER_STYLES.map((st) => <button key={st} type="button" className={`sx-line sx-line--${st} ${borderSpec.s === st ? "is-on" : ""}`} title={BORDER_LABELS[st]} onClick={() => setBorderSpec({ ...borderSpec, s: st })}><i /></button>)}
                    </div>
                    <div className="sx-colors__label">Çizgi rengi</div>
                    <ColorGrid value={borderSpec.c} noneLabel="Otomatik (siyah)" onPick={(c) => setBorderSpec({ ...borderSpec, c: c || "#000000" })} />
                  </div>
                </div>
              )}
            </Drop>
            <ColorButton icon="fillColor" title="Dolgu rengi" color={s.bg} lastColor={api.lastFill} noneLabel="Dolgu yok" onApply={(c) => api.fillColor(c)} disabled={ro} />
            <ColorButton icon="textColor" title="Yazı rengi" color={s.c} lastColor={api.lastText} noneLabel="Otomatik" onApply={(c) => api.textColor(c)} disabled={ro} />
          </Group>
          <Group label="Hizalama">
            <Drop icon={s.al === "center" ? "alignCenter" : s.al === "right" ? "alignRight" : "alignLeft"} title="Yatay hizalama" disabled={ro} menu={[
              { label: "Sola hizala", icon: "alignLeft", onClick: () => api.setStyle({ al: "left" }) },
              { label: "Ortala", icon: "alignCenter", onClick: () => api.setStyle({ al: "center" }) },
              { label: "Sağa hizala", icon: "alignRight", onClick: () => api.setStyle({ al: "right" }) },
              "-",
              { label: "Kendiliğinden", onClick: () => api.setStyle({ al: null }), checked: !s.al },
            ]} />
            <Drop icon={s.va === "top" ? "alignTop" : s.va === "middle" ? "alignMiddle" : "alignBottom"} title="Dikey hizalama, girinti ve yön" disabled={ro} menu={[
              { label: "Üste hizala", icon: "alignTop", onClick: () => api.setStyle({ va: "top" }) },
              { label: "Dikey ortala", icon: "alignMiddle", onClick: () => api.setStyle({ va: "middle" }) },
              { label: "Alta hizala", icon: "alignBottom", onClick: () => api.setStyle({ va: null }) },
              "-",
              { label: "Girintiyi artır", icon: "indentMore", onClick: () => api.indent(1) },
              { label: "Girintiyi azalt", icon: "indentLess", onClick: () => api.indent(-1) },
              "-",
              { label: "Yukarı eğik yazı", icon: "rotate", onClick: () => api.setStyle({ rot: 45 }), checked: s.rot === 45 },
              { label: "Aşağı eğik yazı", onClick: () => api.setStyle({ rot: -45 }), checked: s.rot === -45 },
              { label: "Dik yazı", onClick: () => api.setStyle({ rot: 90 }), checked: s.rot === 90 },
              { label: "Düz yazı", onClick: () => api.setStyle({ rot: null }), checked: !s.rot },
            ]} />
            <Btn icon="wrap" label="Kaydır" title="Metni kaydır" on={s.wr} onClick={() => api.toggle("wr")} disabled={ro} />
            <Drop split icon="merge" label="Birleştir" title="Birleştir ve ortala" active={api.merged} onMain={() => (api.merged ? api.unmerge() : api.merge("center"))} disabled={ro} menu={[
              { label: "Birleştir ve ortala", icon: "merge", onClick: () => api.merge("center") },
              { label: "Yatay birleştir", onClick: () => api.merge("across") },
              { label: "Hücreleri birleştir", onClick: () => api.merge("merge") },
              { label: "Hücreleri ayır", onClick: api.unmerge },
            ]} />
          </Group>
          <Group label="Sayı">
            <select className="sx-select sx-select--fmt" value={s.f || "general"} onChange={(e) => { if (e.target.value === "more") api.formatDialog("number"); else api.setStyle({ f: e.target.value === "general" ? null : e.target.value, nf: null }); }} disabled={ro} title="Sayı biçimi" aria-label="Sayı biçimi">
              {NUMBER_FORMATS.filter(([k]) => k !== "custom" || s.f === "custom").map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              <option value="more">Diğer biçimler…</option>
            </select>
            <Btn label="₺" title="Para birimi (₺)" on={s.f === "money"} onClick={() => api.setStyle({ f: s.f === "money" ? null : "money" })} disabled={ro} />
            <Btn icon="percent" title="Yüzde stili" on={s.f === "percent"} onClick={() => api.setStyle({ f: s.f === "percent" ? null : "percent" })} disabled={ro} />
            <Btn icon="decInc" title="Ondalık artır" onClick={() => api.decimals(1)} disabled={ro} />
            <Btn icon="decDec" title="Ondalık azalt" onClick={() => api.decimals(-1)} disabled={ro} />
          </Group>
          <Group label="Stiller">
            <Drop icon="cond" label="Koşullu" title="Koşullu biçimlendirme" disabled={ro} menu={[
              { heading: "Hücre kurallarını vurgula" },
              { label: "Büyüktür…", onClick: () => api.openCf("gt") },
              { label: "Küçüktür…", onClick: () => api.openCf("lt") },
              { label: "Arasında…", onClick: () => api.openCf("between") },
              { label: "Eşittir…", onClick: () => api.openCf("eq") },
              { label: "Metin içerir…", onClick: () => api.openCf("contains") },
              { label: "Yinelenen değerler…", onClick: () => api.openCf("dup") },
              { heading: "İlk / son kurallar" },
              { label: "İlk 10 öğe…", onClick: () => api.openCf("top") },
              { label: "Ortalamanın üstü…", onClick: () => api.openCf("aboveAvg") },
              { heading: "Ölçekler" },
              { label: "Renk ölçeği (kırmızı-sarı-yeşil)", icon: "scale", onClick: () => api.addCf({ type: "scale", colors: ["#f8696b", "#ffeb84", "#63be7b"] }) },
              { label: "Renk ölçeği (beyaz-yeşil)", onClick: () => api.addCf({ type: "scale", colors: ["#ffffff", "#63be7b"] }) },
              { label: "Veri çubukları", icon: "bar", onClick: () => api.addCf({ type: "bar", colors: ["#638ec6"] }) },
              { label: "Simgeler (oklar)", icon: "sortAsc", onClick: () => api.addCf({ type: "icons", a: "arrows" }) },
              "-",
              { label: "Formüle göre…", icon: "fx", onClick: () => api.openCf("formula") },
              "-",
              { label: "Kuralları yönet…", onClick: () => api.openCf(null) },
              { label: "Seçili hücrelerden kuralları temizle", onClick: () => api.clearCf("selection") },
              { label: "Tüm sayfadan kuralları temizle", onClick: () => api.clearCf("sheet") },
            ]} />
            <Drop icon="styles" label="Stiller" title="Hücre stilleri" disabled={ro}>
              {(close) => (
                <div className="sx-styles">
                  {CELL_STYLES.map((cs) => (
                    <button key={cs.label} type="button" className="sx-styles__item" onClick={() => { api.applyCellStyle(cs.style); close(); }}
                      style={{ background: cs.style.bg, color: cs.style.c, fontWeight: cs.style.b ? 700 : 400, borderBottom: cs.style.bd?.b ? `2px solid ${cs.style.bd.b.c}` : undefined }}>{cs.label}</button>
                  ))}
                  <button type="button" className="sx-styles__item sx-styles__item--plain" onClick={() => { api.clear("formats"); close(); }}>Normal</button>
                </div>
              )}
            </Drop>
          </Group>
          <Group label="Hücreler">
            <Drop icon="insertRow" label="Hücreler" title="Satır, sütun ve sayfa" disabled={ro} menu={[
              { label: "Üste satır ekle", icon: "insertRow", hint: keyLabel("⇧⌘+"), onClick: () => api.insert("row", false) },
              { label: "Alta satır ekle", onClick: () => api.insert("row", true) },
              { label: "Sola sütun ekle", icon: "insertCol", onClick: () => api.insert("col", false) },
              { label: "Sağa sütun ekle", onClick: () => api.insert("col", true) },
              { label: "Satırları sil", icon: "deleteRow", hint: keyLabel("⌘-"), onClick: () => api.remove("row") },
              { label: "Sütunları sil", icon: "deleteCol", onClick: () => api.remove("col") },
              "-",
              { label: "Satır yüksekliği…", icon: "rowHeight", onClick: () => api.sizeDialog("row") },
              { label: "Sütun genişliği…", icon: "colWidth", onClick: () => api.sizeDialog("col") },
              { label: "Satırı içeriğe sığdır", onClick: () => api.autofit("row") },
              { label: "Sütunu içeriğe sığdır", onClick: () => api.autofit("col") },
              "-",
              { label: "Satırları gizle", hint: keyLabel("⌘9"), onClick: () => api.hide("row", true) },
              { label: "Satırları göster", hint: keyLabel("⇧⌘9"), onClick: () => api.hide("row", false) },
              { label: "Sütunları gizle", hint: keyLabel("⌘0"), onClick: () => api.hide("col", true) },
              { label: "Sütunları göster", hint: keyLabel("⇧⌘0"), onClick: () => api.hide("col", false) },
              "-",
              { label: "Hücreleri biçimlendir…", icon: "pencil", hint: keyLabel("⌘1"), onClick: () => api.formatDialog() },
            ]} />
          </Group>
          <Group label="Düzenleme">
            <Drop split icon="sum" label="Toplam" title={keyLabel("Otomatik toplam (⌥=)")} onMain={() => api.autoSum("TOPLA")} disabled={ro} menu={[
              { label: "Topla", icon: "sum", onClick: () => api.autoSum("TOPLA") },
              { label: "Ortalama", onClick: () => api.autoSum("ORTALAMA") },
              { label: "Say", onClick: () => api.autoSum("BAĞ_DEĞ_SAY") },
              { label: "En büyük", onClick: () => api.autoSum("MAK") },
              { label: "En küçük", onClick: () => api.autoSum("MİN") },
              "-",
              { label: "Diğer işlevler…", icon: "fx", onClick: api.openFunctions },
            ]} />
            <Drop icon="fillDown" label="Doldur" title="Doldur" disabled={ro} menu={[
              { label: "Aşağı", hint: keyLabel("⌘D"), onClick: () => api.fill("down") },
              { label: "Sağa", onClick: () => api.fill("right") },
              { label: "Seri (1, 2, 3…)", onClick: () => api.fill("series") },
            ]} />
            <Drop icon="eraser" title="Temizle" disabled={ro} menu={[
              { label: "Tümünü temizle", onClick: () => api.clear("all") },
              { label: "Biçimleri temizle", onClick: () => api.clear("formats") },
              { label: "İçeriği temizle", hint: "Del", onClick: () => api.clear("contents") },
              { label: "Notları temizle", onClick: () => api.clear("notes") },
              { label: "Bağlantıları temizle", onClick: () => api.clear("links") },
            ]} />
            <Drop icon="sortAsc" label="Sırala ve filtre" title="Sırala ve filtre uygula" menu={[
              { label: "A'dan Z'ye sırala", icon: "sortAsc", onClick: () => api.sort(true), disabled: ro },
              { label: "Z'den A'ya sırala", icon: "sortDesc", onClick: () => api.sort(false), disabled: ro },
              { label: "Özel sıralama…", onClick: api.openSort, disabled: ro },
              "-",
              { label: api.filterOn ? "Filtreyi kaldır" : "Filtre", icon: "filter", hint: keyLabel("⌘⇧L"), onClick: api.toggleFilter, disabled: ro },
              { label: "Filtreleri temizle", onClick: api.clearFilter, disabled: ro || !api.filterActive },
            ]} />
            <Drop icon="find" label="Bul" title="Bul ve seç" menu={[
              { label: "Bul…", icon: "find", hint: keyLabel("⌘F"), onClick: () => api.find("find") },
              { label: "Değiştir…", hint: keyLabel("⌘H"), onClick: () => api.find("replace"), disabled: ro },
              { label: "Git…", hint: "F5", onClick: api.goTo },
            ]} />
          </Group>
        </>)}

        {tab === "insert" && (<>
          <Group label="Grafik ve özet">
            <Drop split icon="column" label="Grafik" title="Seçili verilerden grafik ekle" onMain={() => api.insertChart("column")} disabled={ro} menu={CHART_TYPES.map(([k, l]) => ({ label: `${l} grafik`, icon: k, onClick: () => api.insertChart(k) }))} />
            <Btn icon="pivot" label="Özet tablo" title="Verileri satır ve sütunlara göre özetle" onClick={api.openPivot} disabled={ro} />
          </Group>
          <Group label="Hücreye ekle">
            <Btn icon="checkbox" label="Onay kutusu" title="Seçili hücrelere onay kutusu ekle ya da kaldır" on={api.hasCheckbox} onClick={api.toggleCheckbox} disabled={ro} />
            <Btn icon="validate" label="Açılır liste" title="Seçili hücrelere açılır liste ekle" onClick={() => api.openValidation("list")} disabled={ro} />
            <Btn icon="link" label="Bağlantı" title={keyLabel("Bağlantı (⌘K)")} onClick={api.openLink} disabled={ro} />
            <Btn icon="note" label="Not" title="Not (⇧F2)" onClick={api.openNote} disabled={ro} />
            <Drop icon="calendar" label="Tarih" title="Tarih ve saat" disabled={ro} menu={[
              { label: "Bugünün tarihi", hint: keyLabel("⌘;"), onClick: () => api.stamp("date") },
              { label: "Şu anki saat", hint: keyLabel("⌘⇧;"), onClick: () => api.stamp("time") },
              { label: "Her gün güncellenen tarih", icon: "fx", onClick: () => api.stamp("today") },
            ]} />
          </Group>
          <Group label="Tablo">
            <Btn icon="insertRow" label="Satır" title="Üste satır ekle" onClick={() => api.insert("row", false)} disabled={ro} />
            <Btn icon="insertCol" label="Sütun" title="Sola sütun ekle" onClick={() => api.insert("col", false)} disabled={ro} />
            <Btn icon="sheet" label="Sayfa" title="Yeni sayfa ekle" onClick={api.addSheet} disabled={ro} />
          </Group>
        </>)}

        {tab === "formulas" && (<>
          <Group label="İşlev kitaplığı">
            <Btn icon="fx" label="İşlev ekle" title="İşlev ekle" onClick={api.openFunctions} disabled={ro} />
            <Drop split icon="sum" label="Otomatik toplam" title="Otomatik toplam" onMain={() => api.autoSum("TOPLA")} disabled={ro} menu={[
              { label: "Topla", onClick: () => api.autoSum("TOPLA") }, { label: "Ortalama", onClick: () => api.autoSum("ORTALAMA") },
              { label: "Say", onClick: () => api.autoSum("BAĞ_DEĞ_SAY") }, { label: "En büyük", onClick: () => api.autoSum("MAK") }, { label: "En küçük", onClick: () => api.autoSum("MİN") },
            ]} />
            {FN_GROUPS.map(([label, names]) => (
              <Drop key={label} label={label} title={label} disabled={ro} menu={names.map((n) => ({ label: n, onClick: () => api.insertFunction(n) }))} />
            ))}
          </Group>
          <Group label="Adlar ve denetim">
            <Btn icon="name" label="Adlar" title="Aralıklara ad ver, adları yönet" onClick={api.openNames} />
            <Btn icon="alert" label="Hataları bul" title="Sonraki hatalı hücreye git" onClick={api.nextError} />
            <Btn icon="eye" label="Formülleri göster" title={keyLabel("Formülleri göster (⌘`)")} on={api.showFormulas} onClick={api.toggleFormulas} />
          </Group>
        </>)}

        {tab === "data" && (<>
          <Group label="Sırala ve filtre uygula">
            <Btn icon="sortAsc" label="A→Z" title="Artan sırala" onClick={() => api.sort(true)} disabled={ro} />
            <Btn icon="sortDesc" label="Z→A" title="Azalan sırala" onClick={() => api.sort(false)} disabled={ro} />
            <Btn label="Özel sıralama…" title="Özel sıralama" onClick={api.openSort} disabled={ro} />
            <Btn icon="filter" label="Filtre" title={keyLabel("Filtre (⌘⇧L)")} on={api.filterOn} onClick={api.toggleFilter} disabled={ro} />
            <Btn label="Temizle" title="Filtreleri temizle" onClick={api.clearFilter} disabled={ro || !api.filterActive} />
          </Group>
          <Group label="Veri araçları">
            <Btn icon="validate" label="Doğrulama" title="Hücrelere girilebilecek değerleri sınırla" onClick={() => api.openValidation()} disabled={ro} />
            <Btn icon="duplicate" label="Yinelenenleri kaldır" title="Yinelenen satırları kaldır" onClick={api.removeDuplicates} disabled={ro} />
            <Btn icon="split" label="Sütunlara böl" title="Metni ayraca göre sütunlara böl" onClick={api.openSplit} disabled={ro} />
          </Group>
          <Group label="Özet tablo">
            <Btn icon="pivot" label="Özet tablo" title="Verileri satır ve sütunlara göre özetle" onClick={api.openPivot} disabled={ro} />
            {api.hasPivots && <Btn icon="refresh" label="Yenile" title="Özet tabloları kaynaktan yenile" onClick={api.refreshPivots} disabled={ro} />}
          </Group>
          <Group label="Veri al">
            <Btn icon="upload" label="Excel / CSV'den sayfa" title="Excel ya da CSV dosyasının sayfalarını ekle" onClick={api.importSheets} disabled={ro} />
          </Group>
        </>)}

        {tab === "view" && (<>
          <Group label="Bölmeler">
            <Drop icon="freeze" label="Bölmeleri dondur" title="Bölmeleri dondur" menu={[
              { label: "Bölmeleri dondur", hint: "seçili hücreye göre", onClick: api.freezeAtCell, disabled: ro },
              { label: "Üst satırı dondur", onClick: () => api.freeze(1, 0), disabled: ro },
              { label: "İlk sütunu dondur", onClick: () => api.freeze(0, 1), disabled: ro },
              { label: "Bölmeleri çöz", onClick: () => api.freeze(0, 0), disabled: ro || (!api.frozen.r && !api.frozen.c) },
            ]} />
          </Group>
          <Group label="Göster">
            <Btn icon="grid" label="Kılavuz çizgileri" title="Kılavuz çizgilerini göster/gizle" on={!api.noGrid} onClick={api.toggleGrid} disabled={ro} />
            <Btn icon="eye" label="Formüller" title="Formülleri göster" on={api.showFormulas} onClick={api.toggleFormulas} />
          </Group>
          <Group label="Yakınlaştır">
            <Btn icon="zoomOut" title="Uzaklaştır" onClick={() => api.zoomStep(-1)} />
            <Drop label={`%${Math.round(api.zoom * 100)}`} title="Yakınlaştırma" menu={[200, 150, 125, 100, 90, 75, 50, 25].map((z) => ({ label: `%${z}`, checked: Math.round(api.zoom * 100) === z, onClick: () => api.setZoom(z / 100) })).concat(["-", { label: "Seçime sığdır", onClick: api.zoomToSelection }])} />
            <Btn icon="zoomIn" title="Yakınlaştır" onClick={() => api.zoomStep(1)} />
            <Btn label="%100" title="%100" onClick={() => api.setZoom(1)} />
          </Group>
          {api.toggleFull && <Group label="Pencere"><Btn icon={api.full ? "exitFull" : "full"} label={api.full ? "Tam ekrandan çık" : "Tam ekran"} title="Tam ekran" on={api.full} onClick={api.toggleFull} /></Group>}
        </>)}
      </div>}
    </div>
  );
}
