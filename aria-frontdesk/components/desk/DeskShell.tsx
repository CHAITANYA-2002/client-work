"use client";

import { BarChart3, CalendarDays, ChevronDown, Clock3, Globe, Hourglass, Inbox, ListOrdered, Menu, LogOut, Megaphone, Package, Phone, Receipt, RotateCcw, Settings, Sun, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { call, desk, usePoll } from "@/lib/client";
import { fmtDate, fmtMin, fmtMoney } from "@/lib/core/time";
import type { ClinicConfig, Provider, Role, Service, Wall } from "@/lib/core/types";
import { cx, Loading, LoadError, Mark, ToastHost, useAct } from "../ui";

export interface Boot {
  slug: string;
  cfg: ClinicConfig;
  services: Service[];
  providers: Provider[];
  session: { name: string; role: Role; providerId: string | null };
  now: Wall;
  nowMs: number;
  afterHours: boolean;
  demo: boolean;
  needsHuman: number;
  urgent: number;
}

interface DeskValue extends Boot {
  refreshBoot: () => Promise<void>;
  money: (n: number) => string;
  svc: (id: string) => Service | undefined;
  prov: (id: string) => Provider | undefined;
}

const Ctx = createContext<DeskValue | null>(null);

export function useDesk(): DeskValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDesk outside the desk");
  return v;
}

const NAV: { href: string; label: string; icon: typeof Sun; roles: Role[] }[] = [
  { href: "/desk", label: "Today", icon: Sun, roles: ["owner", "frontdesk", "provider"] },
  { href: "/desk/queue", label: "Queue", icon: ListOrdered, roles: ["owner", "frontdesk", "provider"] },
  { href: "/desk/inbox", label: "Inbox", icon: Inbox, roles: ["owner", "frontdesk"] },
  { href: "/desk/calendar", label: "Calendar", icon: CalendarDays, roles: ["owner", "frontdesk", "provider"] },
  { href: "/desk/calls", label: "Calls", icon: Phone, roles: ["owner", "frontdesk"] },
  { href: "/desk/patients", label: "Patients", icon: Users, roles: ["owner", "frontdesk", "provider"] },
  { href: "/desk/billing", label: "Billing", icon: Receipt, roles: ["owner", "frontdesk"] },
  { href: "/desk/stock", label: "Stock", icon: Package, roles: ["owner", "frontdesk", "provider"] },
  { href: "/desk/website", label: "Website", icon: Globe, roles: ["owner", "frontdesk"] },
  { href: "/desk/waitlist", label: "Waitlist", icon: Hourglass, roles: ["owner", "frontdesk"] },
  { href: "/desk/automations", label: "Automations", icon: Megaphone, roles: ["owner", "frontdesk"] },
  { href: "/desk/reports", label: "Reports", icon: BarChart3, roles: ["owner"] },
  { href: "/desk/settings", label: "Settings", icon: Settings, roles: ["owner", "frontdesk"] },
];

const ROLE: Record<Role, string> = { owner: "Owner", frontdesk: "Front desk", provider: "Clinician" };

export function DeskShell({ children }: { children: React.ReactNode }) {
  return (
    <ToastHost>
      <Inner>{children}</Inner>
    </ToastHost>
  );
}

function Inner({ children }: { children: React.ReactNode }) {
  const { data, error, refresh } = usePoll<Boot>(() => desk<Boot>("boot"), 5000);
  const path = usePathname().replace(/\/$/, "") || "/desk";
  const router = useRouter();

  if (!data) return error ? <LoadError error={error} retry={refresh} /> : <Loading label="Opening the desk" />;

  const nav = NAV.filter((n) => n.roles.includes(data.session.role));
  const active = NAV.find((n) => n.href === path);
  const blocked = active && !active.roles.includes(data.session.role);
  const value: DeskValue = {
    ...data,
    refreshBoot: refresh,
    money: (n) => fmtMoney(n, data.cfg.currency, data.cfg.locale),
    svc: (id) => data.services.find((s) => s.id === id),
    prov: (id) => data.providers.find((p) => p.id === id),
  };

  const logout = async () => {
    await call("/api/demo/logout").catch(() => undefined);
    router.push(`/login?clinic=${data.slug}`);
  };

  return (
    <Ctx.Provider value={value}>
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col bg-plum-deep text-white md:flex">
          <div className="flex items-center gap-2.5 px-5 pb-4 pt-5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brass text-plum-deep"><Mark className="h-5 w-5" /></span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-semibold">{data.cfg.shortName}</p>
              <p className="text-xs text-white/60">Front desk</p>
            </div>
          </div>
          <nav className="thin-scroll flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Desk">
            {nav.map((n) => (
              <NavLink key={n.href} {...n} on={path === n.href} badge={n.href === "/desk/inbox" ? data.needsHuman : 0} urgent={data.urgent > 0} />
            ))}
          </nav>
          <div className="border-t border-white/10 px-5 py-4">
            <p className="truncate text-sm font-medium">{data.session.name}</p>
            <p className="text-xs text-white/60">{ROLE[data.session.role]}</p>
            <button onClick={logout} className="mt-2 inline-flex items-center gap-1.5 text-xs text-white/70 hover:text-white">
              <LogOut className="h-3.5 w-3.5" /> Switch person
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0">
          <TopBar />
          <main className="flex-1 px-4 py-5 sm:px-6">
            {blocked ? <p className="py-16 text-center text-pencil">Your role doesn&apos;t include this page.</p> : children}
          </main>
        </div>

        <MobileNav nav={nav} path={path} badge={data.needsHuman} />
      </div>
    </Ctx.Provider>
  );
}

type NavItem = (typeof NAV)[number];

/** On a phone: the four pages used all day, and everything else one tap away. */
function MobileNav({ nav, path, badge }: { nav: NavItem[]; path: string; badge: number }) {
  const [more, setMore] = useState(false);
  const main = nav.slice(0, 4);
  const rest = nav.slice(4);
  const item = (n: NavItem, onClick?: () => void) => (
    <Link key={n.href} href={n.href} onClick={onClick} aria-current={path === n.href ? "page" : undefined} className={cx("relative flex flex-1 flex-col items-center gap-0.5 px-1 py-2 text-[11px] font-medium", path === n.href ? "text-plum" : "text-pencil")}>
      <n.icon className="h-5 w-5" />
      {n.label}
      {n.href === "/desk/inbox" && badge > 0 && <span className="absolute right-2 top-1 rounded-full bg-lost px-1.5 text-[10px] font-bold text-white">{badge}</span>}
    </Link>
  );
  return (
    <>
      {more && (
        <div className="fixed inset-0 z-40 bg-plum-deep/30 md:hidden" onClick={() => setMore(false)}>
          <div className="absolute inset-x-0 bottom-[58px] grid grid-cols-3 gap-1 rounded-t-2xl bg-white p-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            {rest.map((n) => item(n, () => setMore(false)))}
          </div>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-white md:hidden" aria-label="Desk">
        {main.map((n) => item(n))}
        {rest.length > 0 && (
          <button onClick={() => setMore((m) => !m)} aria-expanded={more} className={cx("flex flex-1 flex-col items-center gap-0.5 px-1 py-2 text-[11px] font-medium", more || rest.some((n) => n.href === path) ? "text-plum" : "text-pencil")}>
            <Menu className="h-5 w-5" />
            More
          </button>
        )}
      </nav>
    </>
  );
}

function NavLink({ href, label, icon: Icon, on, badge, urgent }: { href: string; label: string; icon: typeof Sun; on: boolean; badge: number; urgent: boolean }) {
  return (
    <Link href={href} aria-current={on ? "page" : undefined} className={cx("flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors", on ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/5 hover:text-white")}>
      <Icon className="h-[18px] w-[18px]" />
      {label}
      {badge > 0 && <span className={cx("ml-auto rounded-full px-2 text-xs font-bold", urgent ? "bg-lost text-white" : "bg-brass text-plum-deep")}>{badge}</span>}
    </Link>
  );
}

function TopBar() {
  const d = useDesk();
  return (
    <header className="sticky top-0 z-30 flex min-h-[56px] flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line bg-white/95 px-4 py-2 backdrop-blur sm:px-6">
      <div className="flex items-center gap-2 text-sm">
        <span className={cx("h-2 w-2 rounded-full", d.cfg.aiEnabled ? "animate-dot bg-kept" : "bg-lost")} />
        <span className="font-medium">{d.cfg.aiEnabled ? "Aria is answering" : "Aria is paused"}</span>
        {d.afterHours && <span className="tag bg-plum-wash text-plum">Clinic closed now</span>}
      </div>
      {d.demo ? <DemoClock /> : <span className="text-sm text-pencil">{fmtDate(d.now.date, d.cfg.locale)}, {fmtMin(d.now.min)}</span>}
    </header>
  );
}

function DemoClock() {
  const d = useDesk();
  const { run, busy } = useAct();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [open]);
  const skip = (minutes: number, label: string) =>
    run(async () => {
      await desk("clock", { minutes });
      await d.refreshBoot();
      setOpen(false);
    }, `Clock moved ${label}`);
  const tomorrow9 = 1440 - d.now.min + 10 * 60;
  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm font-medium hover:bg-mist">
        <Clock3 className="h-4 w-4 text-brass-text" />
        <span className="tabular-nums">{fmtDate(d.now.date, d.cfg.locale)}, {fmtMin(d.now.min)}</span>
        <ChevronDown className="h-4 w-4 text-pencil" />
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-40 w-64 rounded-xl border border-line bg-white p-2 shadow-xl">
          <p className="px-2 pb-2 pt-1 text-xs text-pencil">Demo clock. Skip ahead to see reminders and offers happen.</p>
          {([[15, "15 minutes"], [60, "1 hour"], [180, "3 hours"], [tomorrow9, "to tomorrow 10 AM"]] as [number, string][]).map(([m, l]) => (
            <button key={l} disabled={busy} onClick={() => skip(m, l.startsWith("to") ? l : `ahead ${l}`)} className="block w-full rounded-lg px-2 py-2 text-left text-sm font-medium hover:bg-mist disabled:opacity-50">
              Skip {l}
            </button>
          ))}
          <hr className="my-1 border-line" />
          <button
            disabled={busy}
            onClick={() => run(async () => { await desk("reset"); await d.refreshBoot(); setOpen(false); }, "Demo data is fresh again")}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm font-medium text-lost hover:bg-lost-wash disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4" /> Start the demo fresh
          </button>
        </div>
      )}
    </div>
  );
}
