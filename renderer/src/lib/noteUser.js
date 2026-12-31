// Not kayıtlarının sahibi: App oturum değişince bildirir; not düzenleyicisi başka hesabın yazısını göndermez.
let user = null;
const listeners = new Set();
export const currentUser = () => user;
export const onUserChange = (fn) => { listeners.add(fn); };
export function setNoteUser(id) {
  const next = id == null ? null : String(id);
  if (next === user) return;
  user = next;
  listeners.forEach((fn) => fn());
}
