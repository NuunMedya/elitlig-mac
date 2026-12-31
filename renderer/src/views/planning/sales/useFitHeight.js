// Masa, altında kalan pencere yüksekliğini doldurur (--sd-h); sütunlar kendi
// içinde kayar, sayfa kaymaz. Dar ekranda (adım görünümü) CSS bunu kullanmaz.
import { useLayoutEffect } from "react";

const MIN = 440;
const GAP = 12;

function scrollTopOf(node) {
  let top = window.scrollY || 0;
  for (let parent = node.parentElement; parent && parent !== document.body && parent !== document.documentElement; parent = parent.parentElement) top += parent.scrollTop;
  return top;
}

export default function useFitHeight(ref) {
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const fit = () => {
      const top = node.getBoundingClientRect().top + scrollTopOf(node);
      const next = `${Math.max(MIN, Math.floor(window.innerHeight - top - GAP))}px`;
      if (node.style.getPropertyValue("--sd-h") !== next) node.style.setProperty("--sd-h", next);
    };
    fit();
    window.addEventListener("resize", fit);
    // Üstte uyarı ya da bildirim açılınca da yeniden ölçülür.
    const watch = window.ResizeObserver ? new window.ResizeObserver(fit) : null;
    for (let parent = node.parentElement; watch && parent && parent !== document.body; parent = parent.parentElement) watch.observe(parent);
    return () => { window.removeEventListener("resize", fit); watch?.disconnect(); };
  });
}
