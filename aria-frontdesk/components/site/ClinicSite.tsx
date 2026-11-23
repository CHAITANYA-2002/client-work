"use client";

import { MapPin, MessageCircle, Phone, X } from "lucide-react";
import { useState } from "react";
import { brandStyle } from "@/lib/client";
import type { PublicClinic } from "@/lib/server/ops/public";
import { SiteChat } from "../chat/SiteChat";
import { BookOnline } from "./BookOnline";

export function ClinicSite({ c, startOpen }: { c: PublicClinic; startOpen: boolean }) {
  const [chat, setChat] = useState(startOpen);
  const [service, setService] = useState<string | null>(null);
  const groups = Array.from(new Set(c.services.map((s) => s.category)));

  return (
    <div style={brandStyle(c.brand)} className="min-h-screen bg-white pb-24">
      {c.demo && <p className="bg-plum-deep px-4 py-1.5 text-center text-xs text-white/85">Sample clinic site for a product demo. People, prices and bookings are made up.</p>}
      <header className="wrap flex flex-wrap items-center gap-x-6 gap-y-2 py-4">
        <p className="mr-auto font-display text-2xl font-medium text-brand">{c.clinicName}</p>
        <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} className="flex items-center gap-1.5 text-sm font-medium"><Phone className="h-4 w-4" /> {c.phone}</a>
        <button className="btn-brand" onClick={() => setService("")}>Book online</button>
      </header>

      <section className="bg-brand text-white">
        <div className="wrap grid gap-8 py-14 md:grid-cols-[1.3fr_1fr] md:items-end md:py-20">
          <div>
            <h1 className="max-w-xl font-display text-4xl font-medium leading-[1.1] sm:text-5xl">{c.tagline} in {c.city}</h1>
            <p className="mt-4 max-w-md text-white/85">Ask a question or book a visit any time. {c.agentName}, our assistant, replies straight away, even when we&apos;re closed.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button className="btn bg-white text-brand hover:bg-white/90" onClick={() => setChat(true)}><MessageCircle className="h-4 w-4" /> Chat with {c.agentName}</button>
              <button className="btn border border-white/50 text-white hover:bg-white/10" onClick={() => setService("")}>Pick a time yourself</button>
            </div>
          </div>
          <dl className="space-y-3 text-sm text-white/90">
            <div><dt className="font-semibold text-white">Open</dt><dd>{c.hoursText}</dd></div>
            <div><dt className="font-semibold text-white">Find us</dt><dd className="flex items-start gap-1.5"><MapPin className="mt-0.5 h-4 w-4 shrink-0" /> {c.address}, {c.city}</dd></div>
            <div><dt className="font-semibold text-white">New here?</dt><dd>{c.offer}</dd></div>
          </dl>
        </div>
      </section>

      <section className="wrap py-14">
        <h2 className="font-display text-3xl font-medium">Treatments</h2>
        <div className="mt-6 grid gap-x-12 gap-y-8 md:grid-cols-2">
          {groups.map((g) => (
            <div key={g}>
              <h3 className="border-b-2 border-brand pb-1 font-semibold text-brand">{g}</h3>
              <ul className="divide-y divide-line">
                {c.services.filter((s) => s.category === g).map((s) => (
                  <li key={s.id} className="py-3">
                    <div className="flex items-baseline justify-between gap-4">
                      <p className="font-semibold">{s.name}</p>
                      <p className="text-right text-sm">{s.priceLabel}</p>
                    </div>
                    <p className="mt-0.5 text-sm text-pencil">{s.blurb}</p>
                    <button className="mt-1.5 text-sm font-semibold text-brand underline underline-offset-4" onClick={() => setService(s.id)}>Book {s.name}</button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-mist">
        <div className="wrap grid gap-10 py-14 md:grid-cols-2">
          <div>
            <h2 className="font-display text-3xl font-medium">Your team</h2>
            <ul className="mt-5 space-y-3">
              {c.providers.map((p) => (
                <li key={p.id} className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full text-sm font-semibold text-white" style={{ background: p.color }}>{p.short.replace("Dr. ", "").charAt(0)}</span>
                  <span><span className="block font-semibold">{p.name}</span><span className="text-sm text-pencil">{p.title}</span></span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="font-display text-3xl font-medium">Good to know</h2>
            <div className="mt-4 divide-y divide-line border-y border-line">
              {c.faqs.map((f) => (
                <details key={f.question} className="py-3">
                  <summary className="cursor-pointer font-semibold">{f.question}</summary>
                  <p className="mt-1 text-sm text-pencil">{f.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      {service !== null && <BookOnline c={c} startService={service || c.services[0].id} onClose={() => setService(null)} />}

      {chat ? (
        <div className="fixed inset-0 z-40 sm:inset-auto sm:bottom-5 sm:right-5">
          <SiteChat slug={c.slug} agent={c.agentName} clinic={c.shortName} hinglish={c.hinglish} className="flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl sm:h-[600px] sm:max-h-[85vh] sm:w-[380px] sm:rounded-2xl sm:border sm:border-line" />
          <button onClick={() => setChat(false)} aria-label="Close chat" className="absolute right-12 top-3.5 rounded-lg p-2 text-white hover:bg-white/10"><X className="h-4 w-4" /></button>
        </div>
      ) : (
        <button onClick={() => setChat(true)} className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-brand px-5 py-3.5 font-semibold text-white shadow-xl"><MessageCircle className="h-5 w-5" /> Chat with {c.agentName}</button>
      )}
    </div>
  );
}
