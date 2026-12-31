// Not Defteri sayfa altı: alt sayfalar, bu sayfadan söz eden sayfalar ve yorumlar.
import React, { useState } from "react";
import { Ic } from "./kit";
import { usePageInfo, usePages } from "./store";
import Comments from "./Comments";

const PageFooter = ({ note, readOnly }) => {
  const pages = usePages();
  const info = usePageInfo(note?.id, pages?.tick);
  const [all, setAll] = useState(false);
  if (!pages || !info) return null;
  const kids = info.children || [];
  const links = info.backlinks || [];
  const item = (p) => <button key={p.id} type="button" className="np-pagelink" onClick={() => pages.open(p.id)}><span className="np-emoji">{p.emoji || <Ic n={p.page_type === "database" ? "database" : "page"} />}</span><span><strong>{p.title || "Başlıksız"}</strong>{p.line && <small>{p.line}</small>}</span></button>;
  const canAdd = info.can_add_child && !readOnly && note.page_type !== "database";
  return (
    <div className="np np-foot">
      {(kids.length > 0 || canAdd) && (
        <section aria-label="Alt sayfalar">
          {kids.length > 0 && <h3>Alt sayfalar</h3>}
          {kids.map(item)}
          {canAdd && <div className="np-foot__add"><button type="button" className="np-addline" onClick={() => pages.create({ parent_id: note.id })}><Ic n="plus" /> Alt sayfa</button><button type="button" className="np-addline" onClick={() => pages.create({ parent_id: note.id, page_type: "database" })}><Ic n="database" /> Veri tabanı</button></div>}
        </section>
      )}
      {links.length > 0 && <section aria-label="Geri bağlantılar"><h3><Ic n="backlink" /> Bu sayfadan söz edenler <small>{links.length}</small></h3>{(all ? links : links.slice(0, 6)).map(item)}{links.length > 6 && !all && <button type="button" className="np-addline" onClick={() => setAll(true)}>{links.length - 6} sayfa daha</button>}</section>}
      <Comments note={note} count={info.comment_count} />
    </div>
  );
};
export default PageFooter;
