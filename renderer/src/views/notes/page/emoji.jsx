// Sayfa simgesi seçimi.
import React from "react";
import { Ic } from "./kit";
import { PopButton } from "./Pop";

const GROUPS = [
  ["Lig", "⚽ 🏆 🥇 🏅 👕 🧤 🥅 🏟️ 📋 🗓️ ⏱️ 🚩 🟨 🟥 🎯 💪"],
  ["İş", "📝 📌 📎 ✅ 📊 📈 💰 🧾 🤝 📞 📧 📣 💡 🔧 📦 🗂️ 📁 🔒 🔑 ⚖️"],
  ["Medya", "📷 🎥 🎬 🎙️ 🎨 🖼️ 📺 📱 💻 🌐"],
  ["Diğer", "⭐ 🔥 🚀 ❤️ 🎉 ☕ 🍽️ 🚌 🏠 📍 🌙 ☀️ 🌧️ 🟣 🔵 🟢 🟡 🔴 ⚠️ ❓"],
];
export const EmojiButton = ({ value, onChange, disabled, className = "np-bigemoji" }) => (disabled ? (value ? <span className={className}>{value}</span> : null) : (
  <PopButton label={value ? "Simgeyi değiştir" : "Simge ekle"} className={className} button={value || <Ic n="database" />} width={300}>
    {(close) => (
      <div className="np-emojis">
        {GROUPS.map(([name, list]) => <div key={name}><h4>{name}</h4><div>{list.split(" ").map((e) => <button key={e} type="button" className={value === e ? "is-on" : ""} onClick={() => { onChange(e); close(); }} aria-label={e}>{e}</button>)}</div></div>)}
        {value && <button type="button" className="np-addline" onClick={() => { onChange(null); close(); }}><Ic n="x" /> Simgeyi kaldır</button>}
      </div>
    )}
  </PopButton>
));
