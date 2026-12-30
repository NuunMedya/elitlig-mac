// Stüdyonun renk teması (Ayarlar › Görünüm): <html data-st-theme / data-st-tone>.
// Gövdeye taşınan menüler ve pencereler de aynı belirteçleri alır.
import { useEffect } from "react";
import { themeTone } from "./settings/settings";

export function useUiTheme(theme) {
  useEffect(() => {
    const el = document.documentElement;
    el.dataset.stTheme = theme;
    el.dataset.stTone = themeTone(theme);
    return () => { delete el.dataset.stTheme; delete el.dataset.stTone; };
  }, [theme]);
}
