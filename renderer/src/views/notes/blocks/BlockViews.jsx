// Tek tek blokların görünümü. Satırlar bellekte tutulur (memo): yazarken yalnız değişen blok çizilir.
// "ed" sabit nesnedir (BlockEditor kurar): işlemler ondan çağrılır.
import React, { memo, useLayoutEffect, useRef, useState } from "react";
import Glyph from "./icons";
import { renderMd } from "./blockDom";
import { isHead, toneOf, todoInfo } from "./blockCore";

/** Biçimli yazı alanı. İçeriği React değil renderMd çizer. */
export const Editable = memo(({ md, id, cell, ed, ro, className = "", placeholder = "", label = "Metin" }) => {
  const ref = useRef(null);
  useLayoutEffect(() => { if (ref.current.bkMd !== md) renderMd(ref.current, md, ed.look); }, [md, ed]);
  return (
    <div
      ref={ref}
      className={`bk-edit ${className}${md ? "" : " is-empty"}`}
      contentEditable={!ro}
      suppressContentEditableWarning
      data-edit={id}
      data-cell={cell}
      data-ph={placeholder}
      role={ro ? undefined : "textbox"}
      aria-multiline={ro ? undefined : "true"}
      aria-label={ro ? undefined : label}
      spellCheck
      tabIndex={ro ? undefined : 0}
    />
  );
});
Editable.displayName = "Editable";

const Btn = ({ icon, label, onClick, className = "", disabled, children }) => (
  <button type="button" className={`bk-btn ${className}`} onMouseDown={(e) => e.preventDefault()} onClick={onClick} title={label} aria-label={label} disabled={disabled}>{icon && <Glyph name={icon} size={15} />}{children}</button>
);

const LANGS = ["", "js", "ts", "json", "html", "css", "python", "sql", "bash", "php", "java", "csharp"];
const LANG_NAMES = { "": "Düz metin", js: "JavaScript", ts: "TypeScript", json: "JSON", html: "HTML", css: "CSS", python: "Python", sql: "SQL", bash: "Komut satırı", php: "PHP", java: "Java", csharp: "C#" };

const Code = ({ b, ed, ro }) => {
  const ref = useRef(null);
  const [copied, setCopied] = useState(false);
  useLayoutEffect(() => { const t = ref.current; t.style.height = "auto"; t.style.height = `${t.scrollHeight + 2}px`; }, [b.text]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(b.text); } catch { const t = ref.current; t.focus(); t.select(); try { document.execCommand("copy"); } catch { return; } }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="bk-code">
      <div className="bk-code__bar">
        {ro ? <span>{LANG_NAMES[b.lang] || b.lang}</span> : (
          <select value={b.lang} onChange={(e) => ed.patch(b.id, { lang: e.target.value })} aria-label="Kod dili">
            {!LANGS.includes(b.lang) && <option value={b.lang}>{b.lang}</option>}
            {LANGS.map((l) => <option key={l} value={l}>{LANG_NAMES[l]}</option>)}
          </select>
        )}
        <Btn icon={copied ? "check" : "copy"} label={copied ? "Kopyalandı" : "Kodu kopyala"} onClick={copy} />
      </div>
      <textarea ref={ref} data-code={b.id} value={b.text} readOnly={ro} rows={1} wrap="off" spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-label="Kod" placeholder="Kodu buraya yazın" onChange={(e) => ed.codeInput(b.id, e.target.value)} />
    </div>
  );
};

const ImageBlock = ({ b, ed, ro }) => {
  const [broken, setBroken] = useState(false);
  if (b.pending) return <div className="bk-image is-loading" role="status"><Glyph name="image" size={20} /> Görsel yükleniyor…</div>;
  if (!b.url) return <button type="button" className="bk-image is-empty" onClick={() => ed.pickImage(b.id)}><Glyph name="image" size={20} /> Görsel seçin ya da yapıştırın</button>;
  return (
    <figure className="bk-image">
      {broken ? <div className="bk-image is-loading"><Glyph name="image" size={20} /> Görsel açılamadı</div>
        : <img src={b.url} alt={b.alt || "Not görseli"} loading="lazy" draggable={false} onError={() => setBroken(true)} onClick={() => (ro ? window.open(b.url, "_blank", "noopener") : ed.select(b.id))} />}
      <div className="bk-image__bar"><Btn icon="open" label="Görseli tam boy aç" onClick={() => window.open(b.url, "_blank", "noopener")} />{!ro && <Btn icon="trash" label="Görseli sil" onClick={() => ed.remove([b.id])} />}</div>
      {(!ro || b.alt) && <input className="bk-cap" data-cap={b.id} value={b.alt} readOnly={ro} placeholder="Altyazı ekle" aria-label="Altyazı" onChange={(e) => ed.patch(b.id, { alt: e.target.value.replace(/[[\]]/g, "") }, `cap:${b.id}`)} />}
    </figure>
  );
};

const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };
const pathOf = (url) => { try { const u = new URL(url); return decodeURIComponent(`${u.pathname}${u.search}`).replace(/^\/$/, ""); } catch { return ""; } };
const Bookmark = ({ b, ed, ro }) => {
  const [draft, setDraft] = useState("");
  if (!b.url) {
    return (
      <form className="bk-link is-new" onSubmit={(e) => { e.preventDefault(); const v = draft.trim(); if (v) ed.setBookmark(b.id, v); }}>
        <Glyph name="link" size={18} />
        <input data-cap={b.id} autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="https://… adresini yapıştırıp Enter'a basın" aria-label="Web adresi" inputMode="url" />
        <button type="submit" className="bk-btn bk-btn--text" disabled={!draft.trim()}>Ekle</button>
      </form>
    );
  }
  return (
    <div className="bk-link">
      <a href={b.url} target="_blank" rel="noopener noreferrer"><span className="bk-link__ic" aria-hidden="true">{hostOf(b.url)[0]?.toLocaleUpperCase("tr-TR")}</span><span><strong>{hostOf(b.url)}</strong><small>{pathOf(b.url) || b.url}</small></span></a>
      {!ro && <Btn icon="edit" label="Kartı yazıya çevir" onClick={() => ed.bookmarkToText(b.id)} />}
    </div>
  );
};

const Table = ({ b, ed, ro }) => (
  <div className="bk-tablebox">
    <div className="bk-tablescroll">
      <table className="bk-table">
        <tbody>
          {b.cells.map((row, r) => (
            <tr key={r}>
              {row.map((c, i) => {
                const Tag = r ? "td" : "th";
                return <Tag key={i} style={b.aligns[i] ? { textAlign: b.aligns[i] } : undefined}><Editable md={c} id={b.id} cell={`${r},${i}`} ed={ed} ro={ro} label={`${r ? `${r}. satır` : "Başlık"}, ${i + 1}. sütun`} /></Tag>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {!ro && <button type="button" className="bk-addcol" onClick={() => ed.table(b.id, "addCol", b.cells[0].length)} aria-label="Sütun ekle" title="Sütun ekle"><Glyph name="plus" size={13} /></button>}
    </div>
    {!ro && <button type="button" className="bk-addrow" onClick={() => ed.table(b.id, "addRow", b.cells.length)} aria-label="Satır ekle" title="Satır ekle"><Glyph name="plus" size={13} /></button>}
    {!ro && <Btn icon="more" label="Satır ve sütun işlemleri" className="bk-tablemenu" onClick={(e) => ed.tableMenu(b.id, e.currentTarget)} />}
  </div>
);

const Toc = ({ toc, ed }) => {
  const list = toc ? JSON.parse(toc) : [];
  return (
    <nav className="bk-toc" aria-label="İçindekiler">
      {list.length ? list.map((h) => <button key={h.id} type="button" style={{ paddingLeft: 8 + (h.level - 1) * 18 }} onClick={() => ed.goTo(h.id)}>{h.text}</button>) : <span className="bk-muted">Başlık ekledikçe burada görünür.</span>}
    </nav>
  );
};

const TodoTools = ({ b, ed, sent }) => {
  const info = todoInfo(b);
  if (!info?.text || b.checked) return null;
  return (
    <span className="bk-todo__tools" contentEditable={false}>
      <Btn icon="date" label={info.due ? "Son tarihi değiştir" : "Son tarih ekle"} onClick={(e) => ed.dueMenu(b.id, e.currentTarget)} />
      {ed.canSend() && <Btn icon={sent ? "check" : "send"} label={sent ? "Yapılacaklar'a eklendi" : "Yapılacaklar'a gönder"} className={sent ? "is-done" : ""} disabled={sent} onClick={() => ed.sendTask(b.id)} />}
    </span>
  );
};

const PLACE = { h: (b) => `Başlık ${b.level}`, ul: () => "Madde", ol: () => "Madde", todo: () => "Yapılacak", quote: () => "Alıntı", callout: () => "Kutuya yazın", toggle: () => "Açılır bölüm başlığı", p: () => "Yazın ya da \"/\" ile ekleyin" };
const LABELS = { h: "Başlık", ul: "Madde", ol: "Numaralı madde", todo: "Yapılacak maddesi", quote: "Alıntı", callout: "Çağrı kutusu", toggle: "Açılır bölüm başlığı", p: "Paragraf" };

function Body({ b, n, open, ro, ed, toc, sent, only }) {
  if (b.type === "code") return <Code b={b} ed={ed} ro={ro} />;
  if (b.type === "image") return <ImageBlock b={b} ed={ed} ro={ro} />;
  if (b.type === "bookmark") return <Bookmark b={b} ed={ed} ro={ro} />;
  if (b.type === "table") return <Table b={b} ed={ed} ro={ro} />;
  if (b.type === "toc") return <Toc toc={toc} ed={ed} />;
  if (b.type === "draw") return <div className="bk-draw">{ed.drawing(b.did)}</div>;
  if (b.type === "hr") return <div className="bk-hr" role="separator"><hr /></div>;
  const field = <Editable md={b.text} id={b.id} ed={ed} ro={ro} className={b.type === "h" ? `is-h${Math.min(4, b.level)}` : ""} placeholder={only ? "Yazmaya başlayın, \"/\" ile blok ekleyin" : PLACE[b.type]?.(b)} label={LABELS[b.type]} />;
  if (b.type === "ul") return <><span className="bk-mark" aria-hidden="true">{["•", "◦", "▪"][(b.depth || 0) % 3]}</span>{field}</>;
  if (b.type === "ol") return <><span className="bk-mark bk-mark--n" aria-hidden="true">{n}.</span>{field}</>;
  if (b.type === "todo") {
    return (
      <>
        <button type="button" role="checkbox" aria-checked={b.checked} className={`bk-box${b.checked ? " is-on" : ""}`} disabled={ro} onMouseDown={(e) => e.preventDefault()} onClick={() => ed.toggle(b.id)} aria-label={b.checked ? "İşareti kaldır" : "Tamamlandı olarak işaretle"}>{b.checked && <Glyph name="check" size={12} />}</button>
        {field}
        {!ro && <TodoTools b={b} ed={ed} sent={sent} />}
      </>
    );
  }
  if (b.type === "callout") return <><button type="button" className="bk-callout__ic" disabled={ro} onMouseDown={(e) => e.preventDefault()} onClick={(e) => ed.calloutMenu(b.id, e.currentTarget)} aria-label="Kutu simgesi ve rengi">{b.icon || toneOf(b.tone).icon}</button>{field}</>;
  if (b.type === "toggle") return <><button type="button" className={`bk-tri${open ? " is-open" : ""}`} onMouseDown={(e) => e.preventDefault()} onClick={() => ed.fold(b.id)} aria-expanded={open} aria-label={open ? "Bölümü kapat" : "Bölümü aç"}><Glyph name="toggle" size={13} /></button>{field}</>;
  return field;
}

export const Row = memo((props) => {
  const { b, picked, last, tone, open, hasKids } = props;
  const inside = b.wrap && !isHead(b);
  const cls = ["bk", `bk--${b.type}`];
  if (b.wrap) cls.push(`in-${b.wk}`);
  if (b.wrap && isHead(b)) cls.push("is-head");
  if (inside) cls.push("is-inside");
  if (b.wrap && last) cls.push("is-last");
  if (tone) cls.push(`tone-${tone}`);
  if (picked) cls.push("is-picked");
  if (b.type === "todo" && b.checked) cls.push("is-done");
  if (b.type === "toggle" && !open && hasKids) cls.push("has-more");
  return <div className={cls.join(" ")} data-b={b.id} style={b.depth ? { "--d": b.depth } : undefined}><Body {...props} /></div>;
});
Row.displayName = "Row";
export { Btn };
