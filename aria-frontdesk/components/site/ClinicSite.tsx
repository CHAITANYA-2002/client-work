"use client";

import { CalendarDays, MapPin, MessageCircle, Mic, Phone, Star } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { brandStyle } from "@/lib/client";
import { fmtDayLabel, clockLabel } from "@/lib/core/time";
import type { PublicClinic } from "@/lib/server/ops/public";
import type { Inject } from "../chat/ChatBody";
import { SiteChat } from "../chat/SiteChat";
import { cx } from "../ui";
import { AriaFace } from "./AriaFace";
import { BeforeAfter } from "./BeforeAfter";
import { BookOnline } from "./BookOnline";
import { ConcernIcon } from "./ConcernIcon";
import { DoctorPortrait } from "./DoctorPortrait";
import { WORDS, type SiteLang, type Words } from "./words";

type Open = "chat" | "call" | null;

export function ClinicSite({ c, start, via }: { c: PublicClinic; start: Open; via: string }) {
  const [lang, setLang] = useState<SiteLang>(c.hinglish ? "dv" : "en");
  const [open, setOpen] = useState<Open>(start);
  const [calling, setCalling] = useState(start === "call");
  const [service, setService] = useState<string | null>(null);
  const [inject, setInject] = useState<Inject | undefined>();
  const wide = useWide();
  const w = WORDS[lang];

  useEffect(() => {
    if (!c.hinglish) return;
    try {
      const had = localStorage.getItem("aria.lang");
      if (had === "en" || had === "dv") setLang(had);
    } catch {
      // private window: start in Hindi
    }
  }, [c.hinglish]);

  const speak = (l: SiteLang) => {
    setLang(l);
    try {
      localStorage.setItem("aria.lang", l);
    } catch {
      // fine without it
    }
  };
  const chat = (text?: string) => {
    setCalling(false);
    setOpen("chat");
    // give a freshly opened panel a moment to load its greeting
    if (text) setTimeout(() => setInject((x) => ({ text, n: (x?.n ?? 0) + 1, to: "site" })), 350);
  };
  const talk = () => {
    setCalling(true);
    setOpen("call");
  };
  const tel = `tel:${c.phone.replace(/[^\d+]/g, "")}`;
  const svcName = (s: PublicClinic["services"][number]) => (lang === "dv" && s.dv ? s.dv.name : s.name);
  const avg = c.reviews.length ? c.reviews.reduce((s, r) => s + r.rating, 0) / c.reviews.length : 0;

  const panel = (
    <SiteChat
      key={lang}
      slug={c.slug} agent={c.agentName} clinic={c.shortName} hinglish={c.hinglish} lang={lang} via={via} inject={inject} big
      calling={calling} onCalling={(on) => { setCalling(on); setOpen(on ? "call" : "chat"); }}
      className="flex h-full w-full flex-col overflow-hidden bg-white"
    />
  );

  return (
    <div style={brandStyle(c.brand)} className="min-h-screen bg-white pb-24 lg:pb-0" lang={lang === "dv" ? "hi" : "en"}>
      {c.demo && <p className="bg-plum-deep px-4 py-1.5 text-center text-xs text-white/85">Sample clinic for a product demo. People, prices, results and reviews are made up.</p>}

      <header className="wrap flex items-center gap-3 py-3">
        <p className="mr-auto min-w-0 truncate font-display text-xl font-medium text-brand sm:text-2xl">{c.clinicName}</p>
        {c.hinglish && (
          <div className="flex rounded-full border border-line p-0.5 text-sm font-semibold" role="group" aria-label="Language">
            {(["dv", "en"] as const).map((l) => <button key={l} aria-pressed={lang === l} onClick={() => speak(l)} className={cx("rounded-full px-3 py-1.5", lang === l ? "bg-brand text-white" : "text-pencil")}>{l === "dv" ? "हिंदी" : "English"}</button>)}
          </div>
        )}
        <a href={tel} className="hidden items-center gap-1.5 text-sm font-semibold sm:flex"><Phone className="h-4 w-4" /> {c.phone}</a>
      </header>

      {/* Aria is the front door */}
      <section className="bg-brand text-white">
        <div className="wrap grid gap-6 py-7 lg:grid-cols-[1fr_440px] lg:gap-12 lg:py-10">
          <div>
            <div className="flex items-center gap-4">
              <AriaFace className="h-20 w-20 shrink-0 sm:h-24 sm:w-24" />
              <p className="rounded-2xl rounded-bl-sm bg-white/15 px-4 py-2.5 text-[15px] leading-snug sm:text-lg">{w.hello(lang === "dv" ? "आर्या" : c.agentName)}</p>
            </div>
            <h1 className="mt-5 font-display text-[40px] font-medium leading-[1.08] sm:text-6xl">{w.ask}</h1>
            <ul className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
              {c.concerns.map((k) => (
                <li key={k.id}>
                  <button onClick={() => chat(lang === "dv" ? k.sayDv : k.sayEn)} className="flex h-full w-full flex-col items-center gap-1.5 rounded-2xl bg-white px-2 py-3 text-center text-ink transition-transform hover:-translate-y-0.5 active:scale-95">
                    <ConcernIcon name={k.icon} className="h-14 w-14 text-ink sm:h-16 sm:w-16" />
                    <span className="text-[15px] font-semibold leading-tight">{lang === "dv" ? k.dv : k.en}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <Big icon={Mic} title={w.talk} sub={w.talkSub} onClick={talk} solid />
              <Big icon={MessageCircle} title={w.type} sub={w.typeSub} onClick={() => chat()} className="lg:hidden" />
              <Big icon={CalendarDays} title={w.book} sub={w.bookSub} onClick={() => setService("")} />
              <a href={tel} className="flex items-center gap-3 rounded-2xl border-2 border-white/40 px-4 py-3 hover:bg-white/10 lg:hidden"><Phone className="h-7 w-7 shrink-0" /><span><span className="block font-semibold">{w.callClinic}</span><span className="block text-xs text-white/75">{c.phone}</span></span></a>
            </div>
            <p className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/90">
              <span className="flex items-center gap-2"><span className={cx("h-2.5 w-2.5 rounded-full", c.openNow ? "bg-[#7BE0A5]" : "bg-brass")} />{c.openNow ? w.openNow : w.closedNow}</span>
              {c.nextFree && <span>{w.nextFree}: <b>{fmtDayLabel(c.nextFree.date, c.now.date, c.locale, lang)}, {clockLabel(c.nextFree.min, lang)}</b></span>}
            </p>
          </div>
          {/* on a computer she is simply there, full size */}
          <div className="hidden h-[640px] overflow-hidden rounded-3xl shadow-2xl ring-1 ring-black/10 lg:block">{wide && panel}</div>
        </div>
      </section>

      <section className="wrap grid gap-8 py-14 md:grid-cols-[300px_1fr] md:items-center">
        <DoctorPortrait slug={c.slug} has={c.site.hasPhoto} name={c.site.doctorName} />
        <div>
          <p className="font-semibold text-brand">{w.doctor}</p>
          <h2 className="font-display text-4xl font-medium">{c.site.doctorName}</h2>
          <p className="mt-1 text-lg text-pencil">{[c.site.doctorTitle, c.site.degrees].filter(Boolean).join(", ")}</p>
          <p className="mt-4 max-w-xl text-lg leading-relaxed">{lang === "dv" ? c.site.aboutDv || c.site.about : c.site.about}</p>
          <blockquote className="mt-4 max-w-xl border-l-4 border-brand pl-4 font-display text-xl italic">{lang === "dv" ? c.site.quoteDv || c.site.quote : c.site.quote}</blockquote>
          <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <div><dd className="font-semibold">{w.yearsOf(c.site.years)}</dd></div>
            <div className="flex gap-1.5"><dt className="text-pencil">{w.speaks}</dt><dd className="font-semibold">{c.site.languages}</dd></div>
            {c.site.regNo && <div className="flex gap-1.5"><dt className="text-pencil">{w.reg}</dt><dd className="font-semibold">{c.site.regNo}</dd></div>}
          </dl>
          <button className="btn-brand mt-6 px-6 py-3 text-base" onClick={() => setService(c.services[0].id)}>{w.meet}</button>
        </div>
      </section>

      {c.cases.length > 0 && (
        <section className="bg-mist py-14">
          <div className="wrap">
            <h2 className="font-display text-4xl font-medium">{w.results}</h2>
            <p className="mt-1 max-w-2xl text-pencil">{w.resultsSub}</p>
            <ul className="mt-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {c.cases.map((k) => (
                <li key={k.id} className="overflow-hidden rounded-2xl border border-line bg-white p-3">
                  <BeforeAfter art={k.art} before={k.photos ? `/api/img/${c.slug}/${k.id}` : undefined} after={k.photos ? `/api/img/${c.slug}/${k.id}?w=after` : undefined} alt={k.title} words={w} />
                  <div className="px-1 pb-1 pt-3">
                    <p className="flex items-start justify-between gap-3 text-lg font-semibold leading-tight">{lang === "dv" && k.titleDv ? k.titleDv : k.title}{k.sample && <span className="tag bg-brass-wash text-brass-text">{w.sample}</span>}</p>
                    <p className="mt-1 text-pencil">{lang === "dv" && k.storyDv ? k.storyDv : k.story}</p>
                    <p className="mt-2 flex items-center justify-between text-sm"><span className="font-medium">{w.sittings(k.sittings)}, {w.weeks(k.weeks)}</span><button className="font-semibold text-brand underline underline-offset-4" onClick={() => setService(k.serviceId)}>{w.same}</button></p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <Treatments c={c} w={w} lang={lang} name={svcName} onBook={setService} onAsk={(s) => chat(lang === "dv" ? `${svcName(s)} का कितना लगेगा?` : `How much is ${s.name}?`)} />

      {c.reviews.length > 0 && (
        <section className="bg-brand py-14 text-white">
          <div className="wrap">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="font-display text-4xl font-medium">{w.reviews}</h2>
              <p className="flex items-center gap-2 text-lg"><Star className="h-5 w-5 fill-brass text-brass" /> <b className="tabular-nums">{avg.toFixed(1)}</b> <span className="text-white/75">({c.reviews.length}{c.reviews.every((r) => r.source === "sample") ? `, ${w.sample}` : ""})</span></p>
            </div>
            <ul className="thin-scroll mt-6 flex snap-x gap-4 overflow-x-auto pb-3">
              {c.reviews.map((r) => (
                <li key={r.id} className="w-[290px] shrink-0 snap-start rounded-2xl bg-white p-5 text-ink">
                  <p className="flex" aria-label={`${r.rating} / 5`}>{Array.from({ length: 5 }, (_, i) => <Star key={i} className={cx("h-4 w-4", i < r.rating ? "fill-brass text-brass" : "text-line")} />)}</p>
                  <p className="mt-2 text-[17px] leading-relaxed">{lang === "dv" && r.body_dv ? r.body_dv : r.body}</p>
                  <p className="mt-3 flex items-center justify-between font-semibold">{r.name}{r.source === "sample" && <span className="tag bg-brass-wash text-brass-text">{w.sample}</span>}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="wrap py-14">
        <h2 className="font-display text-4xl font-medium">{w.how}</h2>
        <ol className="mt-6 grid gap-5 sm:grid-cols-3">
          {w.steps.map(([t, x], i) => (
            <li key={t} className="flex gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand font-display text-2xl text-white">{i + 1}</span>
              <span><b className="text-lg">{t}</b><span className="block text-pencil">{x}</span></span>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-mist py-14">
        <div className="wrap grid gap-10 md:grid-cols-2">
          <div>
            <h2 className="font-display text-4xl font-medium">{w.find}</h2>
            <p className="mt-3 flex items-start gap-2 text-lg"><MapPin className="mt-1 h-5 w-5 shrink-0 text-brand" /> {c.address}, {c.city}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {c.site.mapUrl && <a className="btn-brand" href={c.site.mapUrl} target="_blank" rel="noreferrer">{w.directions}</a>}
              <a className="btn-line" href={tel}><Phone className="h-4 w-4" /> {c.phone}</a>
              <Link className="btn-line" href={`/q/${c.slug}`}>{w.queue}</Link>
            </div>
            <h3 className="mt-6 font-semibold">{w.timings}</h3>
            <dl className="mt-2 max-w-sm divide-y divide-line">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const r = c.hours[d] ?? [];
                const isToday = new Date(`${c.now.date}T00:00:00Z`).getUTCDay() === d;
                return <div key={d} className={cx("flex justify-between gap-4 py-1.5", isToday && "font-semibold text-brand")}><dt>{w.days[d]}</dt><dd className="text-right tabular-nums">{r.length ? r.map(([s, e]) => `${clockLabel(s, lang)}–${clockLabel(e, lang)}`).join(", ") : w.closed}</dd></div>;
              })}
            </dl>
            <p className="mt-4 text-sm text-pencil">{c.parking} {c.payment}</p>
          </div>
          <div>
            <h2 className="font-display text-4xl font-medium">{w.good}</h2>
            <div className="mt-4 divide-y divide-line border-y border-line">
              {c.faqs.map((f) => (
                <details key={f.question} className="py-3">
                  <summary className="cursor-pointer text-lg font-semibold">{f.question}</summary>
                  <p className="mt-1 text-pencil">{lang === "dv" && f.answerDv ? f.answerDv : f.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* thumb bar: four ways in, always there on a phone */}
      <nav aria-label="Contact" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-white lg:hidden">
        <Tab icon={Mic} label={w.talk} onClick={talk} main />
        <Tab icon={MessageCircle} label={w.type} onClick={() => chat()} />
        <Tab icon={CalendarDays} label={w.book} onClick={() => setService("")} />
        <a href={tel} className="flex flex-col items-center gap-0.5 px-1 py-2 text-[12px] font-semibold text-ink"><Phone className="h-6 w-6" />{w.callClinic}</a>
      </nav>

      {open && wide === false && <div className="fixed inset-0 z-40 bg-white">
        <SiteChat
          key={lang}
          slug={c.slug} agent={c.agentName} clinic={c.shortName} hinglish={c.hinglish} lang={lang} via={via} inject={inject} big
          calling={calling} onCalling={(on) => { setCalling(on); setOpen(on ? "call" : "chat"); }} onClose={() => setOpen(null)}
          className="flex h-[100dvh] w-full flex-col overflow-hidden bg-white"
        />
      </div>}
      {service !== null && <BookOnline c={c} via={via} lang={lang} startService={service || c.services[0].id} onClose={() => setService(null)} />}
    </div>
  );
}

/** Only one Aria is ever on the page: the open panel on a computer, the full screen on a phone. */
function useWide(): boolean | null {
  const [wide, setWide] = useState<boolean | null>(null);
  useEffect(() => {
    const m = matchMedia("(min-width: 1024px)");
    const on = () => setWide(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}

function Big({ icon: Icon, title, sub, onClick, solid, className }: { icon: typeof Mic; title: string; sub: string; onClick: () => void; solid?: boolean; className?: string }) {
  return (
    <button onClick={onClick} className={cx("flex items-center gap-3 rounded-2xl px-4 py-3 text-left", solid ? "bg-brass text-plum-deep hover:bg-[#b3925a]" : "border-2 border-white/40 hover:bg-white/10", className)}>
      <Icon className="h-8 w-8 shrink-0" />
      <span><span className="block text-[17px] font-bold leading-tight">{title}</span><span className={cx("block text-xs", solid ? "text-plum-deep/75" : "text-white/75")}>{sub}</span></span>
    </button>
  );
}

function Tab({ icon: Icon, label, onClick, main }: { icon: typeof Mic; label: string; onClick: () => void; main?: boolean }) {
  return <button onClick={onClick} className={cx("flex flex-col items-center gap-0.5 px-1 py-2 text-[12px] font-semibold leading-tight", main ? "bg-brand text-white" : "text-ink")}><Icon className="h-6 w-6" />{label}</button>;
}

function Treatments({ c, w, lang, name, onBook, onAsk }: { c: PublicClinic; w: Words; lang: SiteLang; name: (s: PublicClinic["services"][number]) => string; onBook: (id: string) => void; onAsk: (s: PublicClinic["services"][number]) => void }) {
  return (
    <section className="wrap py-14">
      <h2 className="font-display text-4xl font-medium">{w.treatments}</h2>
      <ul className="mt-6 grid gap-x-12 md:grid-cols-2">
        {c.services.map((s) => (
          <li key={s.id} className="border-b border-line py-4">
            <div className="flex items-baseline justify-between gap-4">
              <p className="text-lg font-semibold">{name(s)}</p>
              <p className="text-right font-semibold text-brand">{lang === "dv" ? s.priceDv : s.priceLabel}</p>
            </div>
            <p className="mt-0.5 text-pencil">{lang === "dv" && s.dv ? s.dv.blurb : s.blurb}</p>
            <p className="mt-2 flex gap-5 font-semibold text-brand"><button className="underline underline-offset-4" onClick={() => onBook(s.id)}>{w.bookThis}</button><button className="underline underline-offset-4" onClick={() => onAsk(s)}>{w.askAria}</button></p>
          </li>
        ))}
      </ul>
    </section>
  );
}
