// Muhasebe: bütün bölümler tek yerde (site ile aynı düzen).
//   Özet             — nakit, bu ay, alacak / borç, sıradaki ödemeler, 90 günlük tahmin (açılış)
//   Ön Muhasebe      — kişisel gelir-gider defteri
//   Cariler          — müşteri / tedarikçi kartları, ekstre, yaşlandırma
//   Faturalar        — satış / alış faturaları ve teklifler
//   Hesaplar         — kasa/banka hesapları, bakiyeler, virman
//   Planlama         — düzenli ödemeler, çek ve senet, bütçe
//   Raporlar         — gelir tablosu, KDV, nakit akışı, yaşlandırma, mutabakat
//   Lig ve proje     — maç muhasebesi (il defteri), Türkiye geneli, proje maliyetleri
// books/ altındaki görünümler siteyle aynı dosyalardır.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Icon, MenuButton, OfflineNote, ViewHeader } from "../../components/ui";
import { useResource } from "../../api";
import Accounts from "./Accounts";
import Personal from "./Personal";
import MatchBook from "./MatchBook";
import National from "./National";
import Recurring from "./Recurring";
import Budget from "./Budget";
import ProjectCosts from "./ProjectCosts";
import { TransferDialog } from "./common";
import "./accounting.css";
import { SectionProvider } from "./books/kit";
import { Segment } from "./books/parts";
import Overview from "./books/Overview";
import Parties from "./books/Parties";
import Invoices from "./books/Invoices";
import Cheques from "./books/Cheques";
import Reports from "./books/Reports";

const SECTIONS = [
  { key: "ozet", label: "Özet", icon: "trend" },
  { key: "on-muhasebe", label: "Ön Muhasebe", icon: "receipt" },
  { key: "cariler", label: "Cariler", icon: "users" },
  { key: "faturalar", label: "Faturalar", icon: "file" },
  { key: "hesaplar", label: "Hesaplar", icon: "bank" },
  { key: "duzenli", group: "planlama", label: "Düzenli Ödemeler", icon: "repeat" },
  { key: "cekler", group: "planlama", label: "Çek ve senet", icon: "clipboard" },
  { key: "butce", group: "planlama", label: "Bütçe", icon: "target" },
  { key: "raporlar", label: "Raporlar", icon: "layers" },
  { key: "mac", group: "lig", label: "Maç Muhasebesi", icon: "ball" },
  { key: "turkiye", group: "lig", label: "Türkiye Geneli", icon: "globe" },
  { key: "projeler", group: "lig", label: "Proje maliyetleri", icon: "briefcase" },
];
const GROUPS = { planlama: { label: "Planlama", icon: "calendar" }, lig: { label: "Lig ve proje", icon: "ball" } };
const KEYS = new Set(SECTIONS.map((s) => s.key));

export default function Accounting({ arg, argSeq, go }) {
  const [section, setSection] = useState(() => (KEYS.has(arg) ? arg : "ozet"));
  const [target, setTarget] = useState({ section: "", arg: null, seq: 0 });
  const open = useCallback((key, value = null) => { setTarget((t) => ({ section: key, arg: value, seq: t.seq + 1 })); setSection(key); }, []);
  // Palet / bildirim: ledger:duzenli, ledger:butce, ledger:cariler… bölüm açar;
  // ledger:new ve ledger:<kayıt> Ön Muhasebe'de kaydı açar.
  useEffect(() => {
    if (KEYS.has(arg)) open(arg);
    else if (arg && typeof arg !== "object") open("on-muhasebe", arg);
  }, [arg, argSeq, open]);
  const [transfer, setTransfer] = useState(false);
  const [chrome, setChrome] = useState(null);
  const accountsRes = useResource("/api/finance/accounts");
  const matchMeta = useResource("/api/admin/accounting/meta");
  const d = accountsRes.data;
  const accounts = useMemo(() => (d?.items || []).filter((a) => !a.archived), [d]);

  const hidden = { mac: matchMeta.error?.status === 403, turkiye: !d?.access?.national?.view };
  const sections = SECTIONS.filter((s) => !hidden[s.key]);
  const groups = [];
  for (const s of sections) {
    const same = s.group ? sections.filter((x) => x.group === s.group) : [s];
    if (same.length < 2) groups.push({ ...s, items: [s] });
    else if (same[0] === s) groups.push({ ...GROUPS[s.group], key: s.group, items: same });
  }
  const current = sections.some((s) => s.key === section) ? section : "ozet";
  const group = groups.find((g) => g.items.some((s) => s.key === current));
  const reloadAccounts = () => accountsRes.reload({ quiet: true });
  const reloadAll = () => { reloadAccounts(); window.dispatchEvent(new Event("elitlig:refresh")); };
  const shared = { accounts, onTransfer: () => setTransfer(true), onManageAccounts: () => open("hesaplar") };
  const book = { accounts, go: open, onChanged: reloadAccounts, arg: target.section === current ? target.arg : null, argSeq: target.seq };
  const personalBalance = d ? accounts.filter((a) => a.scope === "personal").reduce((n, a) => n + (Number(a.balance) || 0), 0) : null;
  const canTransfer = accounts.filter((a) => a.can_manage).length >= 2;
  const primary = chrome?.primary || (current === "hesaplar" ? { label: "Virman", icon: "swap", disabled: !canTransfer, onClick: () => setTransfer(true) } : null);
  const menu = [...(chrome?.menu || []), current !== "hesaplar" && { label: "Virman yap", icon: "swap", disabled: !canTransfer, onClick: () => setTransfer(true) }].filter(Boolean);

  return (
    <div className="view view--accounting">
      <ViewHeader icon="wallet" title="Muhasebe" subtitle="Gelir, gider, fatura, cari ve hesaplarınız tek yerde.">
        {menu.length > 0 && <MenuButton label="Muhasebe işlemleri" items={menu} />}
        {primary && <button type="button" className="btn btn--primary" disabled={primary.disabled} onClick={primary.onClick} title={primary.disabled && current === "hesaplar" ? "Virman için en az iki hesap açın" : undefined}><Icon name={primary.icon} /> {primary.label}</button>}
      </ViewHeader>
      <nav className="acc-nav" aria-label="Muhasebe bölümleri">
        {groups.map((g) => (
          <button key={g.key} type="button" aria-current={g === group ? "page" : undefined} className={g === group ? "is-active" : ""} onClick={() => open(g.items[0].key)}><Icon name={g.icon} size={15} /> {g.label}</button>
        ))}
      </nav>
      {group.items.length > 1 && <div className="ac"><Segment label={`${group.label} bölümleri`} value={current} onChange={(key) => open(key)} options={group.items.map((s) => [s.key, s.label])} /></div>}
      {/* Ön Muhasebe, Düzenli Ödemeler ve Bütçe kendi çevrimdışı notunu gösterir. */}
      {!["on-muhasebe", "duzenli", "butce"].includes(current) && <OfflineNote offline={accountsRes.offline} savedAt={accountsRes.savedAt} />}
      <SectionProvider value={setChrome}>
        {current === "ozet" && <Overview {...book} />}
        {current === "on-muhasebe" && <Personal {...book} {...shared} />}
        {current === "cariler" && <Parties {...book} />}
        {current === "faturalar" && <Invoices {...book} />}
        {current === "hesaplar" && <Accounts accountsRes={accountsRes} />}
        {current === "duzenli" && <Recurring {...shared} startBalance={personalBalance} onBalanceChange={reloadAccounts} />}
        {current === "cekler" && <Cheques {...book} />}
        {current === "butce" && <Budget />}
        {current === "raporlar" && <Reports />}
        {current === "mac" && <MatchBook {...shared} cities={d?.cities || []} nationwide={Boolean(d?.access?.city?.nationwide)} />}
        {current === "turkiye" && <National {...shared} />}
        {current === "projeler" && <ProjectCosts go={go} />}
      </SectionProvider>
      {transfer && <TransferDialog accounts={accounts} onClose={() => setTransfer(false)} onSaved={() => { setTransfer(false); reloadAll(); }} />}
    </div>
  );
}
