// "Arama" görünümü: arama masası ile arama listeleri arasında geçiş; seçili
// sıra (bütün işler / bana atananlar / liste) hatırlanır. Site ve masaüstünde
// aynıdır.
import React, { useState } from "react";
import CallDesk from "./CallDesk";
import CallLists from "./CallLists";
import { store } from "./kit";

export default function CallView({ start = null, compact = false, ...rest }) {
  const [source, setSourceState] = useState(() => start?.listId || store.get("queue-source", ""));
  const [lists, setLists] = useState(false);
  const [seen, setSeen] = useState(start?.at || 0);
  const setSource = (value) => { setSourceState(value); store.set("queue-source", value); setLists(false); };
  // Başka ekrandan "aramaya başla": istenen liste açılır.
  if (start?.at && start.at !== seen) { setSeen(start.at); setSourceState(start.listId || ""); setLists(false); }
  if (lists) return <CallLists {...rest} onBack={() => setLists(false)} onStart={setSource} />;
  return <CallDesk {...rest} focus={start?.teamId ? start : null} compact={compact} source={source} onSource={setSource} onManageLists={compact ? undefined : () => setLists(true)} />;
}
