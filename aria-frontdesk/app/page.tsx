import Link from "next/link";
import {
  ArrowRight,
  Clock,
  CalendarX,
  RefreshCw,
  UserX,
  MessageSquare,
  Instagram,
  Phone,
  Globe,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import { RoiCalculator } from "@/components/RoiCalculator";
import { TESTIMONIAL } from "@/lib/data/dashboard";

export default function Home() {
  return (
    <div className="bg-cream">
      {/* ---------------- Hero ---------------- */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -left-32 top-0 h-96 w-96 rounded-full bg-rose/30 blur-3xl" />
        <div className="pointer-events-none absolute -right-24 top-24 h-80 w-80 rounded-full bg-champagne/20 blur-3xl" />
        <div className="container-x relative grid items-center gap-12 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-champagne/40 bg-ivory px-4 py-1.5 text-xs font-semibold text-champagne-dark">
              <Sparkles className="h-3.5 w-3.5" /> AI front desk for med spas, dental & aesthetics
            </span>
            <h1 className="mt-5 font-display text-5xl font-semibold leading-[1.05] text-plum-deep text-balance sm:text-6xl">
              The AI front desk that fills your calendar.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
              Meet <span className="font-semibold text-plum">Aria</span> — she books patients 24/7,
              fills last-minute cancellations, revives leads you'd written off, and cuts no-shows.
              Your front desk never loses another booking.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/demo" className="btn-primary">
                Chat with Aria <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/dashboard" className="btn-ghost">
                See the owner dashboard
              </Link>
            </div>
            <div className="mt-8 flex items-center gap-6 text-sm text-muted">
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-sage" /> HIPAA-aware
              </span>
              <span className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-sage" /> Live in ~7 days
              </span>
              <span className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-sage" /> Web · SMS · IG · Phone
              </span>
            </div>
          </div>

          {/* hero visual */}
          <div className="relative animate-fade-up [animation-delay:0.15s]">
            <img
              src="/hero.svg"
              alt="Aria filling a med spa's weekly calendar — cancellations filled, dead leads revived, after-hours bookings captured"
              className="w-full rounded-xl3 border border-line shadow-lift"
            />
            <div className="absolute right-4 top-4 flex items-center gap-2 rounded-full bg-ivory/90 px-3 py-1.5 text-xs font-medium text-sage shadow-soft backdrop-blur">
              <span className="h-2 w-2 animate-pulse-dot rounded-full bg-sage" /> Aria is live
            </div>
          </div>
        </div>

        {/* stat band */}
        <div className="border-y border-line bg-ivory/70">
          <div className="container-x grid grid-cols-2 gap-6 py-6 text-center md:grid-cols-4">
            <Stat value="$38,450" label="recovered last month" />
            <Stat value="19" label="cancellations filled" />
            <Stat value="27" label="no-shows prevented" />
            <Stat value="11 sec" label="avg. response time" />
          </div>
        </div>
      </section>

      {/* ---------------- The 3 leaks ---------------- */}
      <section className="container-x py-20">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow">Where the money leaks out</p>
          <h2 className="mt-2 font-display text-4xl text-plum-deep">
            A busy front desk is quietly losing you thousands
          </h2>
          <p className="mt-4 text-muted">
            High-value clients ($2k–20k lifetime), big ad spend — and three leaks no human team can
            fully plug.
          </p>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          <Leak
            icon={Clock}
            title="Slow replies = lost leads"
            stat="78% book with whoever answers first"
            body="A lead fills out your form at 9pm. By the time someone calls back tomorrow, they've booked elsewhere. Every minute of delay is money walking out the door."
          />
          <Leak
            icon={CalendarX}
            title="Empty cancellation slots"
            stat="$600 slot opens at 2pm — stays empty"
            body="Someone reschedules last-minute and the slot just… sits there. Your staff is too busy to call down a waitlist. That's pure profit, gone."
          />
          <Leak
            icon={UserX}
            title="No-shows & dead leads"
            stat="20% no-show rate, 0% follow-up"
            body="Inquiries from three months ago go cold. Booked patients forget to show. Without relentless, polite follow-up, both quietly bleed revenue."
          />
        </div>
      </section>

      {/* ---------------- How Aria works ---------------- */}
      <section className="bg-plum-deep py-20 text-cream">
        <div className="container-x">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-champagne-light">
              Three money levers
            </p>
            <h2 className="mt-2 font-display text-4xl">How Aria turns leaks into bookings</h2>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            <Lever
              n="01"
              icon={MessageSquare}
              title="Books 24/7, instantly"
              body="Aria answers every web chat, text and DM in seconds — day or night — answering questions, handling objections, and locking in the booking before the lead cools."
            />
            <Lever
              n="02"
              icon={CalendarX}
              title="Fills every cancellation"
              body="The moment a slot opens, Aria offers it to the waitlist and recent inquiries automatically — turning dead air into a paid appointment."
            />
            <Lever
              n="03"
              icon={RefreshCw}
              title="Revives leads, cuts no-shows"
              body="Automated win-back campaigns re-book dormant leads, while smart confirm-and-reschedule sequences keep your chairs full and no-shows rare."
            />
          </div>
          <div className="mt-12 text-center">
            <Link href="/demo" className="btn-gold">
              Watch Aria do all three <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ---------------- Channels ---------------- */}
      <section className="container-x py-20">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <p className="eyebrow">One agent, every channel</p>
            <h2 className="mt-2 font-display text-4xl text-plum-deep">
              Wherever your patients reach out, Aria is already there
            </h2>
            <p className="mt-4 text-muted">
              Aria plugs into the channels you already use and your booking system — so leads get an
              instant, on-brand reply and a confirmed appointment without your team lifting a finger.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <Channel icon={Globe} label="Website chat" />
              <Channel icon={MessageSquare} label="SMS / text" />
              <Channel icon={Instagram} label="Instagram & Facebook DM" />
              <Channel icon={Phone} label="Missed-call text-back" />
            </div>
          </div>
          <div className="card bg-gradient-to-br from-rose/30 to-champagne/10 p-8">
            <p className="font-display text-2xl text-plum-deep">Sounds polished. Stays on brand.</p>
            <p className="mt-3 text-muted">
              Aria is tuned to your clinic's voice — warm, professional, never pushy. Brand-conscious
              practices trust her with first impressions.
            </p>
            <div className="mt-6 rounded-xl2 border border-line bg-ivory/80 p-5">
              <div className="flex gap-0.5 text-champagne">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-champagne" />
                ))}
              </div>
              <p className="mt-3 text-lg italic leading-relaxed text-ink">“{TESTIMONIAL.quote}”</p>
              <div className="mt-4 flex items-center gap-3">
                <img src={TESTIMONIAL.avatar} alt={TESTIMONIAL.author} className="h-11 w-11 rounded-full shadow-soft" />
                <p className="text-sm font-semibold text-plum">
                  {TESTIMONIAL.author}
                  <span className="block font-normal text-muted">{TESTIMONIAL.role}</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- ROI ---------------- */}
      <section id="roi" className="container-x scroll-mt-20 py-20">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow">The math</p>
          <h2 className="mt-2 font-display text-4xl text-plum-deep">
            See what Aria recovers for your clinic
          </h2>
          <p className="mt-4 text-muted">
            Filled cancellations + revived leads + fewer no-shows = pure recovered revenue. Move the
            sliders to your numbers.
          </p>
        </div>
        <div className="mt-12">
          <RoiCalculator />
        </div>
      </section>

      {/* ---------------- CTA ---------------- */}
      <section className="container-x pb-8">
        <div className="relative overflow-hidden rounded-xl3 bg-plum px-8 py-14 text-center text-cream">
          <div className="pointer-events-none absolute inset-0 bg-grain opacity-30" />
          <div className="relative">
            <h2 className="font-display text-4xl">Ready to stop losing bookings?</h2>
            <p className="mx-auto mt-3 max-w-xl text-cream/75">
              Try the live agent, then explore the owner dashboard to see exactly how Aria pays for
              herself in the first week.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/demo" className="btn-gold">
                Try the live agent <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/dashboard" className="btn-ghost border-cream/30 bg-transparent text-cream hover:bg-cream/10">
                Explore the dashboard
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ---------- small presentational helpers ---------- */

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="font-display text-3xl font-semibold text-plum-deep">{value}</p>
      <p className="mt-1 text-xs uppercase tracking-wide text-muted">{label}</p>
    </div>
  );
}

function Leak({
  icon: Icon,
  title,
  stat,
  body,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  stat: string;
  body: string;
}) {
  return (
    <div className="card p-6 transition-shadow hover:shadow-lift">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl2 bg-rose/40 text-plum">
        <Icon className="h-5 w-5" />
      </span>
      <h3 className="mt-4 font-display text-xl text-plum-deep">{title}</h3>
      <p className="mt-1 text-sm font-semibold text-champagne-dark">{stat}</p>
      <p className="mt-3 text-sm leading-relaxed text-muted">{body}</p>
    </div>
  );
}

function Lever({
  n,
  icon: Icon,
  title,
  body,
}: {
  n: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  body: string;
}) {
  return (
    <div className="rounded-xl2 border border-cream/15 bg-plum p-6">
      <div className="flex items-center justify-between">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl2 bg-champagne text-plum-deep">
          <Icon className="h-5 w-5" />
        </span>
        <span className="font-display text-3xl text-cream/20">{n}</span>
      </div>
      <h3 className="mt-4 font-display text-xl">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-cream/70">{body}</p>
    </div>
  );
}

function Channel({ icon: Icon, label }: { icon: React.ComponentType<{ className?: string }>; label: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl2 border border-line bg-ivory px-4 py-3">
      <Icon className="h-5 w-5 text-champagne-dark" />
      <span className="text-sm font-medium text-ink">{label}</span>
    </div>
  );
}
