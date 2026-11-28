import "server-only";
import { newState } from "../agent/brain";
import { isFree, openRanges, providerRanges, slotCells, SLOT_STEP, busyKey } from "../core/availability";
import { absMin, addDays, fmtMin, fmtWhen, wallFrom } from "../core/time";
import type { ApptSource, ApptStatus, Busy, ClinicConfig, Provider, Range, Service } from "../core/types";
import { buildClinic, PRESETS, type ClinicOptions } from "../packs";
import { DEMO_MODE, hashPin } from "./auth";
import { batch, bulk, one, q, type Row, type Statement } from "./db";
import { newCode, newId, newToken } from "./ids";
import { DATA_TABLES } from "./schema";
import { seedCalls, seedClinic } from "./seedClinic";

const DAY = 86_400_000;
const START_MIN = 10 * 60 + 5; // demos open at 10:05 on a working day
export const DEMO_PIN = "1234";

function rng(seedText: string): () => number {
  let h = 2166136261;
  for (const c of seedText) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), h | 1);
    h ^= h + Math.imul(h ^ (h >>> 7), h | 61);
    return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES = {
  us: {
    first: "Hannah Priya Alicia Jordan Camila Sam Olivia Grace Ava Ruby Leah Zoe Iris Maya Ella Nora Sara Tara Nina Megan Chloe Rachel Dana Lauren Kim Erin Paige Holly Tess Amber Jade Monica Renee Kayla Brooke Sydney Morgan Alexis Bianca Carmen Diana Elena Fiona Gwen".split(" "),
    last: "Walsh Nguyen Reyes Miles Santos Turner Dawson Lopez Moore Stone King Tate West Doyle Brooks Fisher Park Bell Rhodes Cole Hayes Quinn Shaw Vance Webb Yates Abbott Bishop Cross Drake".split(" "),
  },
  in: {
    first: "Pooja Neha Ritu Anjali Kavya Sneha Divya Shruti Megha Nisha Komal Swati Payal Aditi Riya Simran Tanvi Isha Kriti Mansi Rahul Amit Rohit Vikas Saurabh Nikhil Deepak Arjun Karan Manish Sunil Gaurav Harsh Yash Mohit Lokesh Garima Bhavna Jyoti Preeti Sakshi Monika Ankita Nidhi".split(" "),
    last: "Sharma Gupta Agarwal Jain Singh Rathore Meena Choudhary Saini Khandelwal Mathur Bhatia Soni Verma Yadav Shekhawat Goyal Bansal Mittal Pareek Vyas Joshi Kumawat Sethi Arora Kapoor Malhotra Nair Iyer Das".split(" "),
  },
};

interface SeedPatient {
  id: string;
  name: string;
  phone: string;
  status: "active" | "lead" | "dormant";
  interest: string | null;
}

/** The working day the demo opens on: today if the clinic works today, else the next open day. */
export function demoStartOffset(cfg: ClinicConfig): number {
  const real = wallFrom(Date.now(), cfg.tz);
  let date = real.date;
  for (let i = 0; i < 8 && openRanges(cfg, date).length === 0; i++) date = addDays(date, 1);
  return (absMin({ date, min: START_MIN }) - absMin(real)) * 60_000;
}

export async function createWorkspace(slug: string, options: ClinicOptions, isPreset: boolean): Promise<void> {
  const { cfg, services, providers } = buildClinic(options);
  await seedData(slug, cfg, services, providers, [
    `INSERT INTO workspaces (slug, config, is_preset, created_at, last_active) VALUES ($1,$2::jsonb,$3,$4,$4) ON CONFLICT (slug) DO NOTHING`,
    [slug, JSON.stringify(cfg), isPreset, Date.now()],
  ]);
}

/** Fresh demo data around today. Keeps the clinic's settings, services and team unless told otherwise. */
export async function resetWorkspace(slug: string, full = false): Promise<void> {
  const row = await one<{ config: ClinicConfig }>("SELECT config FROM workspaces WHERE slug = $1", [slug]);
  if (!row) return;
  const preset = PRESETS.find((p) => p.slug === slug);
  if (full && preset) {
    const c = buildClinic(preset.options);
    return seedData(slug, c.cfg, c.services, c.providers, ["UPDATE workspaces SET config = $2::jsonb WHERE slug = $1", [slug, JSON.stringify(c.cfg)]]);
  }
  const services = (await q<{ data: Service }>("SELECT data FROM services WHERE ws = $1 ORDER BY pos", [slug])).map((r) => r.data);
  const providers = (await q<{ data: Provider }>("SELECT data FROM providers WHERE ws = $1 ORDER BY pos", [slug])).map((r) => r.data);
  const base = buildClinic({ clinicName: row.config.clinicName, vertical: row.config.vertical, region: row.config.region });
  return seedData(slug, row.config, services.length ? services : base.services, providers.length ? providers : base.providers);
}

/** Everything in one transaction: other screens see the old demo or the new one, never half of each. */
async function seedData(slug: string, cfg: ClinicConfig, services: Service[], providers: Provider[], first?: Statement): Promise<void> {
  const work: Statement[] = [["SELECT pg_advisory_xact_lock(hashtext($1))", [`seed:${slug}`]], ...(first ? [first] : [])];
  for (const t of [...DATA_TABLES, "staff"]) work.push([`DELETE FROM ${t} WHERE ws = $1`, [slug]]);
  const offset = demoStartOffset(cfg);
  const now = Date.now() + offset;
  const wall = wallFrom(now, cfg.tz);
  work.push(["UPDATE workspaces SET clock_offset = $2, last_active = $3, last_tick = 0, batch_day = $4 WHERE slug = $1", [slug, offset, Date.now(), wall.date]]);

  const add = (...a: Parameters<typeof bulk>) => work.push(...bulk(...a));
  const pin = hashPin(DEMO_PIN);
  const deskName = cfg.region === "in" ? "Meenal Vyas" : "Tessa Ward";
  add("staff", { id: "text", ws: "text", name: "text", role: "text", provider_id: "text", pin_hash: "text" }, [
    { id: "owner", ws: slug, name: providers[0].name, role: "owner", provider_id: null, pin_hash: pin },
    { id: "desk", ws: slug, name: deskName, role: "frontdesk", provider_id: null, pin_hash: pin },
    { id: "provider", ws: slug, name: providers[1].name, role: "provider", provider_id: providers[1].id, pin_hash: pin },
  ]);
  add("services", { id: "text", ws: "text", pos: "int", data: "jsonb" }, services.map((s, i) => ({ id: s.id, ws: slug, pos: i, data: s })));
  add("providers", { id: "text", ws: "text", pos: "int", data: "jsonb" }, providers.map((p, i) => ({ id: p.id, ws: slug, pos: i, data: p })));

  const rand = rng(`${slug}:${wall.date}`);
  const patients = makePatients(cfg, services, rand);
  const ago = (days: number) => now - Math.round(days * DAY);

  const made = makeAppointments(slug, cfg, services, providers, patients, wall, now, rand);
  const locks = made.locks;
  // today's arrivals already hold tokens, in the order they were due
  const here = made.rows.filter((a) => a.day === wall.date && (a.status === "arrived" || a.status === "completed")).sort((a, b) => a.start_min - b.start_min);
  const appts = made.rows.map((a) => {
    const n = here.indexOf(a);
    if (n < 0) return a;
    return { ...a, token_no: n + 1, checkin_at: now - 25 * 60_000, room_at: a.status === "completed" || n % 2 === 0 ? now - 10 * 60_000 : 0 };
  });
  // this one already has a win-back thread in the inbox
  const written = patients.find((p) => p.status === "dormant")?.id;
  const seen = new Set(appts.map((a) => a.patient_id as string));
  add(
    "patients",
    { id: "text", ws: "text", name: "text", phone: "text", phone_key: "text", email: "text", status: "text", source: "text", interest: "text", notes: "text", opted_out: "boolean", last_outreach: "bigint", created_at: "bigint" },
    patients.map((p, i) => ({
      id: p.id, ws: slug, name: p.name, phone: p.phone, phone_key: p.phone.replace(/\D/g, "").slice(-10), email: i % 3 === 0 ? `${p.name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.com` : "",
      status: seen.has(p.id) ? "active" : p.status, source: ["web", cfg.messaging, "instagram", "phone"][i % 4], interest: p.interest,
      notes: i % 11 === 0 ? "Prefers mornings." : "", opted_out: false, last_outreach: p.id === written ? ago(0.1) : 0,
      created_at: p.status === "active" ? ago(60 + rand() * 200) : p.status === "lead" ? ago(1 + rand() * 12) : ago(60 + rand() * 120),
    }))
  );
  add(
    "appointments",
    {
      id: "text", ws: "text", code: "text", token: "text", patient_id: "text", service_id: "text", provider_id: "text", day: "text", start_min: "int", end_min: "int",
      status: "text", source: "text", channel: "text", by_aria: "boolean", after_hours: "boolean", price: "int", note: "text", reminded24: "boolean", reminded2: "boolean",
      reviewed: "boolean", recalled: "boolean", saved: "boolean", rating: "int", created_at: "bigint", updated_at: "bigint", via: "text", token_no: "int", checkin_at: "bigint", room_at: "bigint", reminded_at: "bigint",
    },
    appts
  );
  add("slot_locks", { ws: "text", provider_id: "text", day: "text", cell: "int", appt_id: "text" }, locks);
  seedThreads(work, slug, cfg, services, patients, appts, now, wall.date);
  seedClinic(work, slug, cfg, services, appts, now, wall.date, rand);
  seedCalls(work, slug, appts, now, wall.date);
  await batch(work);
}

function makePatients(cfg: ClinicConfig, services: Service[], rand: () => number): SeedPatient[] {
  const pool = NAMES[cfg.region];
  const used = new Set<string>();
  const list: SeedPatient[] = [];
  const priced = services.filter((s) => s.price > 0);
  const paid = priced.length ? priced : services;
  const total = 340;
  for (let i = 0; list.length < total; i++) {
    const name = `${pool.first[Math.floor(rand() * pool.first.length)]} ${pool.last[Math.floor(rand() * pool.last.length)]}`;
    if (used.has(name)) continue;
    used.add(name);
    // area code 555 and Indian mobiles starting with 0 do not exist, so nobody real is ever shown
    const n = String(1000 + list.length);
    const phone = cfg.region === "us" ? `(555) 010-${n}` : `+91 00000 0${n}`;
    const status = list.length < 260 ? "active" : list.length < 276 ? "lead" : "dormant";
    list.push({ id: newId("pt"), name, phone, status, interest: status === "active" ? null : paid[Math.floor(rand() * paid.length)].id });
  }
  return list;
}

interface ApptSeed extends Row {
  id: string;
  patient_id: string;
  service_id: string;
  provider_id: string;
  day: string;
  start_min: number;
  end_min: number;
  status: ApptStatus;
  source: ApptSource;
  by_aria: boolean;
  price: number;
  created_at: number;
}

function makeAppointments(
  slug: string, cfg: ClinicConfig, services: Service[], providers: Provider[], patients: SeedPatient[],
  wall: { date: string; min: number }, now: number, rand: () => number
) {
  const rows: ApptSeed[] = [];
  const locks: Row[] = [];
  let busy: Busy = {};
  const active = patients.filter((p) => p.status === "active");
  const booked = new Set<string>(); // one upcoming visit per patient
  const codes = new Set<string>();
  const code = () => {
    let c = newCode(cfg.clinicName);
    while (codes.has(c)) c = newCode(cfg.clinicName);
    codes.add(c);
    return c;
  };

  for (let off = -42; off <= 12; off++) {
    const day = addDays(wall.date, off);
    const past = off < 0;
    const fill = past ? 0.5 : off === 0 ? 0.6 : Math.max(0.12, 0.55 - off * 0.045);
    for (const p of providers) {
      const own = services.filter((s) => s.active && s.providerIds.includes(p.id));
      if (own.length === 0) continue;
      for (const [open, close] of providerRanges(cfg, p, day)) {
        let t = open;
        while (t < close) {
          const s = own[Math.floor(rand() * own.length)];
          const end = t + s.durationMin;
          if (end > close) break;
          if (rand() > fill) {
            t += 30;
            continue;
          }
          const isPastSlot = past || (off === 0 && t < wall.min - 10);
          const pool = isPastSlot ? active : active.filter((x) => !booked.has(x.id));
          if (pool.length === 0) break;
          const who = pool[Math.floor(rand() * pool.length)];
          if (!isPastSlot) booked.add(who.id);
          if (!isFree(cfg, p, busy, day, t, end)) {
            t += SLOT_STEP;
            continue;
          }
          const row = makeRow({ slug, cfg, s, p, who, day, t, end, off, isPastSlot, wall, now, rand, code: code() });
          rows.push(row);
          if (row.status !== "cancelled" && row.status !== "no_show") {
            const k = busyKey(p.id, day);
            const r: Range = [t, end];
            busy = { ...busy, [k]: [...(busy[k] ?? []), r] };
            locks.push(...slotCells(t, end).map((cell) => ({ ws: slug, provider_id: p.id, day, cell, appt_id: row.id })));
          }
          t = Math.ceil((end + (rand() < 0.3 ? 15 : 0)) / 15) * 15;
        }
      }
    }
  }
  return { rows, locks };
}

function makeRow(x: {
  slug: string; cfg: ClinicConfig; s: Service; p: Provider; who: SeedPatient; day: string; t: number; end: number; off: number;
  isPastSlot: boolean; wall: { date: string; min: number }; now: number; rand: () => number; code: string;
}): ApptSeed {
  const { rand, off } = x;
  const r = rand();
  // no-shows fall over the six weeks Aria has been running
  const noShow = off < -28 ? 0.16 : off < -14 ? 0.1 : 0.06;
  const cancel = 0.07;
  let status: ApptStatus;
  if (off < 0) status = r < noShow ? "no_show" : r < noShow + cancel ? "cancelled" : "completed";
  else if (off === 0) {
    const ended = x.end <= x.wall.min;
    const underway = x.t <= x.wall.min;
    status = ended ? "completed" : underway ? "arrived" : r < 0.75 ? "confirmed" : "booked";
  } else status = off === 1 && r < 0.6 ? "confirmed" : "booked";

  const roll = rand();
  const aria = roll < 0.62;
  let source: ApptSource = "staff";
  if (aria) {
    source = roll < 0.05 ? "cancellation_fill" : roll < 0.075 ? "winback" : roll < 0.12 ? "recall" : roll < 0.15 ? "missed_call" : roll < 0.48 ? "chat" : "online";
  }
  const lead = source === "cancellation_fill" ? rand() * 0.4 : 0.5 + rand() * 9;
  const created = Math.min(x.now - 2 * 3_600_000, x.now + (off + (x.t - x.wall.min) / 1440 - lead) * DAY);
  const after = aria && rand() < 0.44;
  const usable = source === "winback" ? Math.round(x.s.price * (1 - x.cfg.offerPct / 100)) : x.s.price;
  return {
    id: newId("ap"), ws: x.slug, code: x.code, token: newToken(), patient_id: x.who.id, service_id: x.s.id, provider_id: x.p.id,
    day: x.day, start_min: x.t, end_min: x.end, status, source,
    channel: source === "online" ? "web" : source === "staff" ? "desk" : source === "chat" ? (["web", x.cfg.messaging, "instagram"] as const)[Math.floor(rand() * 3)] : x.cfg.messaging,
    by_aria: aria, after_hours: after, price: usable, note: "",
    reminded24: off <= 1, reminded2: off < 0 || (off === 0 && x.t < x.wall.min + 160), reviewed: off < 0 || x.isPastSlot,
    recalled: false, saved: aria && off <= 0 && rand() < 0.05, rating: status === "completed" && off < 0 && rand() < 0.5 ? (rand() < 0.8 ? 5 : 4) : null,
    created_at: Math.round(created), updated_at: Math.round(Math.min(x.now, x.now + off * DAY)),
    via: source === "staff" ? (rand() < 0.4 ? "walkin" : "desk") : source === "missed_call" ? "call" : source === "chat" || source === "online" ? ["google", "google", "instagram", "whatsapp", "qr", "direct"][Math.floor(rand() * 6)] : "whatsapp",
    token_no: null, checkin_at: 0, room_at: 0, reminded_at: off <= 1 ? x.now - 4 * 3_600_000 : 0,
  };
}

/* ---------------- conversations, waitlist, activity ---------------- */

type Line = ["patient" | "aria" | "staff", string];

function seedThreads(
  work: Statement[], slug: string, cfg: ClinicConfig, services: Service[], patients: SeedPatient[], appts: ApptSeed[], now: number, today: string
): void {
  const hi = cfg.hinglish;
  const convs: Row[] = [];
  const msgs: Row[] = [];
  const events: Row[] = [];
  const waits: Row[] = [];
  const byId = new Map(patients.map((p) => [p.id, p]));
  const svc = (id: string) => services.find((s) => s.id === id) as Service;
  const ev = (kind: string, body: string, minsAgo: number, amount = 0) =>
    events.push({ ws: slug, kind, body, meta: {}, amount, created_at: now - minsAgo * 60_000 });

  const thread = (p: SeedPatient | null, channel: string, minsAgo: number, lines: Line[], o: Partial<Row> = {}) => {
    const id = newId("cv");
    const start = now - minsAgo * 60_000 - lines.length * 20_000;
    lines.forEach(([author, body], i) =>
      msgs.push({ ws: slug, conv_id: id, author, body, meta: author === "staff" ? { staff: hi ? "Meenal" : "Tessa" } : {}, created_at: start + i * 14_000 })
    );
    convs.push({
      id, ws: slug, patient_id: p?.id ?? null, channel, visitor: null, state: newState(hi ? "hi" : "en"), ai_on: true, status: "open", reason: "", urgent: false,
      unread: 0, campaign: "", created_at: start, last_at: start + lines.length * 14_000, ...o,
    });
  };

  const future = appts.filter((a) => a.day > today && a.by_aria && a.source !== "staff").sort((a, b) => a.day.localeCompare(b.day));
  const leads = patients.filter((p) => p.status === "lead");
  const dormant = patients.filter((p) => p.status === "dormant");
  const when = (a: ApptSeed) => fmtWhen(a.day, a.start_min, today, cfg.locale, hi ? "hi" : "en");
  const priced = services.filter((s) => s.price > 0);
  const paid = priced.length ? priced : services;
  const clinical = svc(paid[0].id);
  const main = paid[Math.min(2, paid.length - 1)];

  // needs a person
  const l0 = leads[0];
  thread(l0, cfg.messaging, 6, hi
    ? [["patient", "BP ki dawai chal rahi hai, laser safe rahega?"], ["aria", "Iska jawab doctor hi de sakte hain, isliye main andaza nahi lagaungi. Aapka sawaal team ko bhej diya hai, woh yahin jawab denge."]]
    : [["patient", `I'm on blood thinners, is ${clinical.name} ok for me?`], ["aria", "That's one for our clinician, so I won't guess. I've passed your question to the team and they'll reply here."]],
    { status: "needs_human", reason: "Medical question", unread: 1 });
  ev("handoff", `Medical question from ${l0.name}`, 6);

  const l1 = leads[1];
  thread(l1, "instagram", 48, hi
    ? [["patient", "Pichhli baar bahut wait karna pada, not happy"], ["aria", "Yeh sunkar mujhe dukh hua. Maine manager ko bata diya hai, koi aapse khud baat karega."]]
    : [["patient", "I waited 40 minutes last time, not happy about it"], ["aria", "I'm sorry to hear that. I've flagged this for the clinic manager so a person follows up with you."]],
    { status: "needs_human", reason: "Complaint", unread: 1 });
  ev("handoff", `Complaint from ${l1.name}`, 48);

  // booked by Aria, after hours and by day
  future.slice(0, 5).forEach((a, i) => {
    const p = byId.get(a.patient_id) as SeedPatient;
    const s = svc(a.service_id);
    const mins = [22, 95, 660, 780, 900][i];
    const channel = [cfg.messaging, "web", "instagram", cfg.messaging, "web"][i];
    thread(p, channel, mins, hi
      ? [["patient", `${s.name} ka appointment chahiye`], ["aria", `Zaroor. ${when(a)} khaali hai, book kar doon?`], ["patient", "haan"], ["aria", `Booking ho gayi: ${s.name}, ${when(a)}. Aapka code ${a.code as string} hai.`]]
      : [["patient", `Hi, can I book ${s.name}?`], ["aria", `Happy to. ${when(a)} is free. Shall I book it?`], ["patient", "yes please"], ["aria", `You're booked: ${s.name}, ${when(a)}. Your code is ${a.code as string}.`]],
      { status: "booked" });
    ev("booked", `${p.name} booked by Aria: ${s.name}`, mins, a.price);
  });

  // win-back replied, win-back waiting, recall
  const d0 = dormant[0];
  thread(d0, cfg.messaging, 140, hi
    ? [["aria", `Namaste ${d0.name.split(" ")[0]}, ${cfg.shortName} se Aria. Aapne ${svc(d0.interest as string).name} ke baare mein poocha tha. Is hafte ${cfg.offerPct}% off hai. Time dekhoon?`], ["patient", "kitna lagega?"], ["aria", `${svc(d0.interest as string).name} ka charge ${svc(d0.interest as string).priceLabel} hai. Kya main aapke liye time dekhoon?`]]
    : [["aria", `Hi ${d0.name.split(" ")[0]}, it's Aria from ${cfg.shortName}. You asked about ${svc(d0.interest as string).name} a while back. Come in this week and take ${cfg.offerPct}% off. Shall I find you a time?`], ["patient", "How much is it?"], ["aria", `${svc(d0.interest as string).name} is ${svc(d0.interest as string).priceLabel}. Would you like me to find you a time?`]],
    { campaign: "winback", state: { ...newState(hi ? "hi" : "en"), ask: "nudge", source: "winback", draft: { serviceId: d0.interest, name: d0.name, contact: d0.phone } } });

  const l2 = leads[2];
  thread(l2, "web", 190, hi
    ? [["patient", "Sunday ko khula hai?"], ["aria", "Sunday ko clinic band hai. Baaki dino ke liye time dekhoon?"], ["patient", "ok baad me batati hoon"]]
    : [["patient", "Are you open Sundays?"], ["aria", "We're closed on Sundays. Want me to look at Saturday instead?"], ["patient", "Let me check and get back to you"]]);

  // staff stepped in
  const l3 = leads[3];
  thread(l3, cfg.messaging, 260, hi
    ? [["patient", "Kisi se baat karni hai"], ["aria", "Bilkul. Team aapse yahin baat karegi."], ["staff", "Namaste, Meenal bol rahi hoon. Bataiye, kaise madad karoon?"], ["patient", "Package ka poochna tha, samajh gayi, dhanyavaad"]]
    : [["patient", "Can I talk to a person?"], ["aria", "Of course. A team member will pick this up here."], ["staff", "Hi, Tessa here. How can I help?"], ["patient", "Just had a question about packages, all sorted, thanks!"]],
    { status: "closed" });

  // reminders confirmed today
  appts.filter((a) => a.day === today && a.status === "confirmed").slice(0, 3).forEach((a, i) => {
    const p = byId.get(a.patient_id) as SeedPatient;
    thread(p, cfg.messaging, 1100 + i * 30, hi
      ? [["aria", `Namaste ${p.name.split(" ")[0]}, yaad dila doon: ${svc(a.service_id).name}, kal ${fmtMin(a.start_min)}. C likhiye confirm ke liye, R time badalne ke liye.`], ["patient", "C"], ["aria", "Dhanyavaad, confirm hai. Milte hain!"]]
      : [["aria", `Hi ${p.name.split(" ")[0]}, a reminder of your ${svc(a.service_id).name} tomorrow at ${fmtMin(a.start_min)}. Reply C to confirm or R to move it.`], ["patient", "C"], ["aria", "Thank you, you're confirmed. See you then!"]],
      { status: "booked", campaign: "reminder" });
    ev("confirmed", `${p.name} confirmed ${svc(a.service_id).name}`, 1100 + i * 30);
  });

  ev("missed", `Missed call answered by text`, 75);
  ev("review", `Asked ${byId.get(appts[10]?.patient_id)?.name ?? "a patient"} how the visit went`, 1200);
  ev("rating", `${byId.get(appts[12]?.patient_id)?.name ?? "A patient"} rated their visit 5/5`, 1160);

  // what Aria sent over the last month, so every result has its effort beside it
  const recent = appts.filter((a) => a.created_at > now - 30 * DAY && a.created_at < now - 26 * 3_600_000 && a.status !== "cancelled");
  const effort: [ApptSource, string, string, number][] = [
    ["cancellation_fill", "offer", "Offered a freed slot", 2], ["winback", "winback", "Win-back message sent", 6],
    ["recall", "recall", "Recall message sent", 3], ["missed_call", "missed", "Missed call, answered by text", 2],
  ];
  const past = (kind: string, body: string, at: number) => events.push({ ws: slug, kind, body, meta: {}, amount: 0, created_at: Math.round(at) });
  for (const a of recent) {
    for (const [source, kind, body, times] of effort) {
      if (a.source === source) for (let i = 0; i < times; i++) past(kind, body, a.created_at - i * 600_000);
    }
    if (a.status === "completed") {
      past("reminder", "Reminder sent", a.created_at);
      past("review", "Asked how the visit went", a.created_at);
    }
  }

  // waitlist: people for the treatments most likely to be cancelled in a demo
  const soon = appts.filter((a) => a.day >= today && ["booked", "confirmed"].includes(a.status) && a.price > 0);
  const wanted = Array.from(new Set(soon.map((a) => a.service_id))).slice(0, 8);
  wanted.forEach((sid, i) => {
    [leads[4 + (i % 8)], dormant[2 + i], dormant[12 + i]].filter(Boolean).forEach((p, k) =>
      waits.push({ id: newId("wl"), ws: slug, patient_id: p.id, service_id: sid, day: null, status: "waiting", created_at: now - (k * 8 + i + 3) * 3_600_000 })
    );
  });

  const add = (...a: Parameters<typeof bulk>) => work.push(...bulk(...a));
  add(
    "conversations",
    { id: "text", ws: "text", patient_id: "text", channel: "text", visitor: "text", state: "jsonb", ai_on: "boolean", status: "text", reason: "text", urgent: "boolean", unread: "int", campaign: "text", created_at: "bigint", last_at: "bigint" },
    convs
  );
  add("messages", { ws: "text", conv_id: "text", author: "text", body: "text", meta: "jsonb", created_at: "bigint" }, msgs);
  add("events", { ws: "text", kind: "text", body: "text", meta: "jsonb", amount: "int", created_at: "bigint" }, [...events].sort((a, b) => Number(a.created_at) - Number(b.created_at)));
  add("waitlist", { id: "text", ws: "text", patient_id: "text", service_id: "text", day: "text", status: "text", created_at: "bigint" }, waits);
  add("unanswered", { ws: "text", body: "text", created_at: "bigint" }, (hi
    ? ["Kya aap gift voucher dete hain?", "Wheelchair se aa sakte hain?", `${main.name} ke liye student discount hai?`]
    : ["Do you sell gift cards?", "Is the clinic wheelchair accessible?", `Do you have a student discount on ${main.name}?`]
  ).map((body, i) => ({ ws: slug, body, created_at: now - (i + 2) * 5 * 3_600_000 })));
}

const g = globalThis as unknown as { __ariaSeeding?: Promise<void> };

/** Make sure the three ready-made clinics exist. Runs once per server. */
export function ensurePresets(): Promise<void> {
  if (!DEMO_MODE) return Promise.resolve();
  g.__ariaSeeding ??= (async () => {
    for (const p of PRESETS) {
      const has = await one("SELECT slug FROM workspaces WHERE slug = $1", [p.slug]);
      if (!has) await createWorkspace(p.slug, p.options, true);
    }
  })().catch((e: unknown) => {
    g.__ariaSeeding = undefined;
    throw e;
  });
  return g.__ariaSeeding;
}

