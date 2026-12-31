// Blok düzenleyicinin çizgi simgeleri (24×24). İki istemcide aynı; dış simge yazı tipine bağlı değil.
import React from "react";

const P = {
  text: "M5 6h14M12 6v13M9 19h6", h1: "M4 6v12M12 6v12M4 12h8M17 10l3-2v10", h2: "M3 6v12M11 6v12M3 12h8M15.5 10.5a2.6 2.6 0 1 1 4.6 1.7L15.5 18H21", h3: "M3 6v12M11 6v12M3 12h8M15.5 8H20l-2.6 3.8a3 3 0 1 1-2.3 5",
  todo: "M4 5h7v7H4zM5.5 8.4l1.6 1.6L10 7M15 8h5M15 17h5M4 14.5h7v5H4z", ul: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01", ol: "M10 6h10M10 12h10M10 18h10M4 4.5 5.5 4v4M4 15.5c0-1.6 2.5-1.6 2.5 0 0 1-2.5 2-2.5 3h2.6",
  toggle: "M8 5l8 7-8 7z", quote: "M10 7H5v5h4c0 2.5-1 4-3 5M19 7h-5v5h4c0 2.5-1 4-3 5", callout: "M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3zM10 20h4",
  hr: "M4 12h16", image: "M4 5h16v14H4zM8.5 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM20 15l-5-5L6 19", link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1", code: "M8 7l-5 5 5 5M16 7l5 5-5 5",
  draw: "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3", table: "M4 5h16v14H4zM4 10h16M4 14.5h16M12 5v14", toc: "M4 6h12M7 12h12M7 18h9", page: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6", plus: "M12 5v14M5 12h14", person: "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  date: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2", grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01", copy: "M9 9h11v11H9zM5 15H4V4h11v1", trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5", dup: "M8 8h12v12H8zM4 16V4h12M14 11v6M11 14h6",
  up: "M12 19V5M6 11l6-6 6 6", down: "M12 5v14M6 13l6 6 6-6", left: "M19 12H5M11 6l-6 6 6 6", right: "M5 12h14M13 6l6 6-6 6", bold: "M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z", italic: "M10 5h8M6 19h8M14 5l-4 14", strike: "M5 12h14M16 7.5C15.5 6 14 5 12 5c-2.500 0-4 1.200-4 3s1.500 2.600 4 4 4 2.200 4 4-1.700 3-4 3c-2.300 0-4-1-4.500-3", mark: "M4 20h16M7 15l9-10 4 4-9 9H7z",
  check: "M5 12l5 5L20 7", x: "M6 6l12 12M18 6L6 18", send: "M4 12l16-8-6 16-3-7z", chevron: "M7 10l5 5 5-5", more: "M6 12h.01M12 12h.01M18 12h.01", undo: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3", redo: "M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3", indent: "M4 6h16M11 12h9M4 18h16M4 9.500l3 2.500-3 2.500", outdent: "M4 6h16M11 12h9M4 18h16M7 9.500L4 12l3 2.500", open: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6", edit: "M4 20l1-4L16 5l3 3L8 19z", unlink: "M10 14a4 4 0 0 0 5.700 0l3-3M14 10a4 4 0 0 0-5.700 0l-3 3M4 4l16 16", upload: "M12 16V4M7 9l5-5 5 5M4 20h16",
};
const HEAVY = new Set(["grip", "more", "ul"]);

const Glyph = ({ name, size = 16 }) => (
  <svg className="bk-ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={HEAVY.has(name) ? 2.4 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[name] || P.text} /></svg>
);
export default Glyph;
