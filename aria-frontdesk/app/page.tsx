import Link from "next/link";
import { AppointmentBook } from "@/components/landing/AppointmentBook";
import { RoiCalculator } from "@/components/landing/RoiCalculator";
import { Mark } from "@/components/ui";

const DAY: { time: string; title: string; text: string }[] = [
  { time: "7:40 AM", title: "Reminders answered before you open", text: "Everyone due today was asked to confirm or move. The two who can't make it already have new times." },
  { time: "8:52 AM", title: "A cancellation, refilled in three minutes", text: "Aria offers the slot to the waitlist one person at a time. The first yes gets it." },
  { time: "1:10 PM", title: "Both lines busy, no lead lost", text: "The missed caller gets a text within seconds and books from it." },
  { time: "4:25 PM", title: "A medical question goes to a human", text: "Aria doesn't guess. Your team sees it flagged, with the whole conversation." },
  { time: "11:34 PM", title: "Booked while you sleep", text: "Price, downtime, parking, a time that suits. In the calendar before midnight." },
];

const PARTS: [string, string][] = [
  ["Inbox", "Website, texts or WhatsApp, Instagram and calls in one list. See what Aria understood, and take over in one click."],
  ["Calendar", "Every clinician's day. Drag to move. Two people can never be given the same slot."],
  ["Waitlist", "Cancelled and moved visits are offered out on their own."],
  ["Patients", "History, notes and consent. Paste in your old enquiries and win them back."],
  ["Automations", "Reminders, win-back, recall and after-visit check-ins, each with its own switch."],
  ["Reports", "What came back because of Aria, traced to real bookings."],
];

export default function Home() {
  return (
    <>
      <header className="bg-white">
        <div className="wrap flex items-center gap-5 py-4">
          <Link href="/" className="mr-auto flex items-center gap-2.5 font-display text-2xl font-medium">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-plum text-brass"><Mark className="h-5 w-5" /></span> Aria
          </Link>
          <a href="#worth" className="hidden text-sm font-medium sm:block">What it&apos;s worth</a>
          <Link href="/c/lumiere" className="hidden text-sm font-medium sm:block">Sample clinic</Link>
          <Link href="/studio" className="btn-main">Open the demo</Link>
        </div>
      </header>

      <main>
        <section className="bg-white pb-16 pt-8 sm:pb-24 sm:pt-14">
          <div className="wrap grid items-center gap-12 lg:grid-cols-[1fr_1.02fr]">
            <div>
              <h1 className="font-display text-5xl font-medium leading-[1.04] tracking-[-0.015em] sm:text-6xl">The front desk that fills its own gaps</h1>
              <p className="mt-5 max-w-lg text-lg text-pencil">Aria answers your patients at any hour, books them into your real calendar, refills cancelled slots and reminds people to turn up. Your team steps in whenever they want.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/studio" className="btn-main px-6 py-3">See it working</Link>
                <Link href="/c/lumiere?chat=1" className="btn-line px-6 py-3">Chat with Aria</Link>
              </div>
              <p className="mt-5 text-sm text-pencil">For dental, skin, hair and aesthetic clinics. English, Hindi and Hinglish.</p>
            </div>
            <AppointmentBook />
          </div>
        </section>

        <section className="wrap py-20">
          <h2 className="max-w-xl font-display text-4xl font-medium">One ordinary Thursday</h2>
          <ol className="mt-10 border-l-2 border-plum">
            {DAY.map((d) => (
              <li key={d.time} className="relative grid gap-x-8 gap-y-1 py-5 pl-7 sm:grid-cols-[110px_1fr]">
                <span className="absolute -left-[7px] top-[30px] h-3 w-3 rounded-full border-2 border-plum bg-mist" />
                <p className="font-semibold tabular-nums text-brass-text">{d.time}</p>
                <div>
                  <h3 className="text-xl font-semibold">{d.title}</h3>
                  <p className="mt-0.5 max-w-2xl text-pencil">{d.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-plum-deep py-20 text-white">
          <div className="wrap">
            <h2 className="max-w-xl font-display text-4xl font-medium">Your team gets a desk, not just a chatbot</h2>
            <dl className="mt-10 grid gap-x-14 sm:grid-cols-2">
              {PARTS.map(([t, x]) => (
                <div key={t} className="border-t border-white/15 py-5">
                  <dt className="text-lg font-semibold text-brass">{t}</dt>
                  <dd className="mt-1 text-white/80">{x}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="worth" className="wrap scroll-mt-6 py-20">
          <h2 className="max-w-xl font-display text-4xl font-medium">What are the gaps costing you?</h2>
          <p className="mt-2 max-w-xl text-pencil">Move the sliders to your own numbers.</p>
          <div className="mt-8"><RoiCalculator /></div>
        </section>

        <section className="bg-white py-20">
          <div className="wrap flex flex-wrap items-center justify-between gap-6">
            <div>
              <h2 className="font-display text-4xl font-medium">Try to trip her up</h2>
              <p className="mt-2 text-pencil">Ask anything, book, cancel, change your mind, switch to Hindi halfway.</p>
            </div>
            <Link href="/studio" className="btn-main px-6 py-3">Open the demo</Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-white">
        <div className="wrap py-8 text-sm text-pencil">Aria is a product demo. Clinics, patients, prices and results shown here are made up.</div>
      </footer>
    </>
  );
}
