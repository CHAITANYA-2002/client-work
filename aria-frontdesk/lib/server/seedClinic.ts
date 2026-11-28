import "server-only";
import { addDays } from "../core/time";
import type { ClinicConfig, Service, Vertical } from "../core/types";
import { bulk, type Row, type Statement } from "./db";
import { newId } from "./ids";
import type { CaseData } from "./ops/website";

interface Appt extends Row {
  id: string;
  patient_id: string;
  service_id: string;
  provider_id: string;
  day: string;
  start_min: number;
  status: string;
  price: number;
}

const DAY = 86_400_000;

const STOCK: Record<Vertical, [string, string, number, number][]> = {
  skin: [["Numbing cream", "tubes", 14, 6], ["PRP kits", "kits", 3, 5], ["Laser gel", "bottles", 9, 4], ["Salicylic peel", "bottles", 4, 3], ["Sterile gloves", "boxes", 11, 5], ["Sunscreen SPF 50", "tubes", 22, 10], ["Syringes 1 ml", "packs", 2, 4]],
  dental: [["Local anaesthetic", "vials", 26, 12], ["Composite A2", "syringes", 5, 4], ["Sterile gloves", "boxes", 8, 5], ["Suction tips", "packs", 3, 4], ["Alginate", "packs", 6, 3], ["Whitening gel", "kits", 2, 3], ["Cotton rolls", "packs", 15, 6]],
  medspa: [["Botulinum toxin 100u", "vials", 4, 5], ["HA filler 1 ml", "syringes", 9, 6], ["HydraFacial tips", "packs", 12, 5], ["Numbing cream", "tubes", 8, 4], ["IV fluids 500 ml", "bags", 3, 6], ["Laser gel", "bottles", 7, 3]],
};

const NOTES: Record<Vertical, { diagnosis: string; complaint: string; advice: string; meds: { name: string; dose: string; when: string; days: string }[] }[]> = {
  skin: [
    { complaint: "Pimples on cheeks for 4 months", diagnosis: "Acne vulgaris, grade 2", advice: "Wash face twice a day. No oil on face. Sunscreen every morning.", meds: [{ name: "Adapalene 0.1% gel", dose: "Pea size", when: "Night, on dry face", days: "30" }, { name: "Sunscreen SPF 50", dose: "Two fingers", when: "Morning", days: "30" }] },
    { complaint: "Hair fall after fever", diagnosis: "Telogen effluvium", advice: "Protein in every meal. It usually settles in 3–4 months.", meds: [{ name: "Biotin 5 mg", dose: "1 tablet", when: "After breakfast", days: "60" }] },
  ],
  dental: [
    { complaint: "Pain in lower left tooth", diagnosis: "Deep caries, 36", advice: "Chew on the other side. Warm salt water rinse twice a day.", meds: [{ name: "Ibuprofen 400 mg", dose: "1 tablet", when: "After food, if painful", days: "3" }] },
    { complaint: "Bleeding gums", diagnosis: "Gingivitis", advice: "Soft brush, twice a day. Next cleaning in 6 months.", meds: [{ name: "Chlorhexidine mouthwash", dose: "10 ml", when: "Night", days: "10" }] },
  ],
  medspa: [
    { complaint: "Forehead lines", diagnosis: "Dynamic forehead lines", advice: "Stay upright for 4 hours. No gym today.", meds: [] },
    { complaint: "Dull skin", diagnosis: "Dehydrated skin", advice: "Gentle cleanser, moisturiser twice a day, SPF every morning.", meds: [{ name: "Hyaluronic serum", dose: "3 drops", when: "Morning and night", days: "30" }] },
  ],
};

type C = Omit<CaseData, "sample" | "consent">;
const CASES: Record<Vertical, C[]> = {
  skin: [
    { title: "Acne, clear in 3 months", titleDv: "तीन महीने में मुँहासे साफ", story: "Cream at night, sunscreen by day and four peels.", storyDv: "रात को क्रीम, दिन में सनस्क्रीन और चार पील।", serviceId: "acne", sittings: "4", weeks: "12", art: "pimples" },
    { title: "Dark patches, much lighter", titleDv: "काले धब्बे काफी हल्के", story: "Five peels and daily sunscreen.", storyDv: "पाँच पील और रोज़ सनस्क्रीन।", serviceId: "pigment", sittings: "5", weeks: "14", art: "spots" },
    { title: "Hair fall, fuller parting", titleDv: "बाल झड़ना कम, माँग भरी", story: "Four PRP sittings with medicine.", storyDv: "चार बार पीआरपी और दवा।", serviceId: "prp", sittings: "4", weeks: "20", art: "hair" },
  ],
  dental: [
    { title: "Six shades whiter", titleDv: "दाँत छह शेड सफेद", story: "One sitting, about an hour.", storyDv: "एक बार में, लगभग एक घंटा।", serviceId: "whitening", sittings: "1", weeks: "1", art: "teeth" },
    { title: "A missing tooth, replaced", titleDv: "टूटे दाँत की जगह नया", story: "Implant and crown.", storyDv: "इम्प्लांट और कैप।", serviceId: "implant", sittings: "3", weeks: "14", art: "gap" },
    { title: "Stains gone after cleaning", titleDv: "सफाई के बाद दाग गायब", story: "Scaling and polish.", storyDv: "सफाई और पॉलिश।", serviceId: "cleaning", sittings: "1", weeks: "1", art: "teeth" },
  ],
  medspa: [
    { title: "Softer forehead lines", titleDv: "माथे की लकीरें हल्की", story: "One visit, settled in a week.", storyDv: "एक बार में, एक हफ्ते में असर।", serviceId: "botox", sittings: "1", weeks: "1", art: "lines" },
    { title: "Even, brighter skin", titleDv: "एक जैसी, चमकदार त्वचा", story: "Four peels, four weeks apart.", storyDv: "चार पील, चार हफ्ते के अंतर से।", serviceId: "peel", sittings: "4", weeks: "14", art: "spots" },
    { title: "Acne scars, smoother", titleDv: "मुँहासों के निशान हल्के", story: "Three microneedling sittings with PRP.", storyDv: "तीन बार माइक्रोनीडलिंग, पीआरपी के साथ।", serviceId: "microneedling", sittings: "3", weeks: "18", art: "pimples" },
  ],
};

const REVIEWS: Record<"in" | "us", [string, string, string, number][]> = {
  in: [
    ["Ritu S.", "Doctor explained everything on paper with the cost. No pressure to take a package.", "डॉक्टर ने सब कागज़ पर खर्च के साथ समझाया। पैकेज का कोई दबाव नहीं।", 5],
    ["Mohit J.", "Booked at 11 at night on the website. Got my token on the phone and waited only ten minutes.", "रात ग्यारह बजे वेबसाइट से बुक किया। टोकन फोन पर आ गया, बस दस मिनट रुकना पड़ा।", 5],
    ["Kavita M.", "I can't read English. I just spoke in Hindi and the appointment was done.", "मुझे अंग्रेज़ी नहीं आती। बस हिंदी में बोला और अपॉइंटमेंट हो गया।", 5],
    ["Aman G.", "Clean clinic and polite staff. Parking is easy.", "साफ क्लिनिक और अच्छा स्टाफ। पार्किंग आसान है।", 4],
    ["Sunita R.", "My daughter's skin is much better in two months.", "दो महीने में मेरी बेटी की त्वचा काफी ठीक हो गई।", 5],
  ],
  us: [
    ["Rachel K.", "They told me what I didn't need, which is why I trust them.", "", 5],
    ["Dana P.", "Booked from my couch at 10 pm and had a reminder the next morning.", "", 5],
    ["Monica L.", "Gentle, on time, and the price was exactly what I was told.", "", 5],
    ["Erin B.", "Easy to move my visit when my kid got sick.", "", 4],
  ],
};

const TASKS: [string, string, number][] = [
  ["Call the two patients who haven't confirmed", "frontdesk", 0],
  ["Check autoclave log", "provider", 0],
  ["Order the items running low", "frontdesk", 1],
  ["Approve this week's new reviews", "owner", 1],
];

/** Bills, notes, stock, spending, results and reviews for a freshly made demo. */
export function seedClinic(work: Statement[], slug: string, cfg: ClinicConfig, services: Service[], appts: Appt[], now: number, today: string, rand: () => number): void {
  const add = (...a: Parameters<typeof bulk>) => work.push(...bulk(...a));
  const svc = new Map(services.map((s) => [s.id, s]));
  const done = appts.filter((a) => a.status === "completed" && a.day >= addDays(today, -13)).sort((a, b) => a.day.localeCompare(b.day) || a.start_min - b.start_min);
  const invoices: Row[] = [];
  const payments: Row[] = [];
  done.filter((a) => a.price > 0 && (a.day < today || rand() < 0.7)).forEach((a, i) => {
    const total = a.price;
    const r = rand();
    const paid = r < 0.88 ? total : r < 0.95 ? Math.round(total / 2) : 0;
    const iid = newId("in");
    const at = now - (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${a.day}T00:00:00Z`)) - 1_800_000;
    invoices.push({ id: iid, ws: slug, number: `B-${String(i + 1).padStart(4, "0")}`, patient_id: a.patient_id, appt_id: a.id, day: a.day, items: [{ name: svc.get(a.service_id)?.name ?? "Visit", qty: 1, price: total }], discount: 0, tax: 0, total, paid, created_at: at });
    if (paid > 0) payments.push({ id: newId("py"), ws: slug, invoice_id: iid, amount: paid, method: cfg.region === "in" ? (r < 0.5 ? "upi" : r < 0.75 ? "cash" : "card") : r < 0.75 ? "card" : "cash", day: a.day, by_name: cfg.region === "in" ? "Meenal Vyas" : "Tessa Ward", created_at: at });
  });
  add("invoices", { id: "text", ws: "text", number: "text", patient_id: "text", appt_id: "text", day: "text", items: "jsonb", discount: "int", tax: "int", total: "int", paid: "int", created_at: "bigint" }, invoices);
  add("payments", { id: "text", ws: "text", invoice_id: "text", amount: "int", method: "text", day: "text", by_name: "text", created_at: "bigint" }, payments);

  const notes = NOTES[cfg.vertical];
  add(
    "records",
    { id: "text", ws: "text", patient_id: "text", appt_id: "text", provider_id: "text", day: "text", data: "jsonb", created_at: "bigint", updated_at: "bigint" },
    done.slice(-40).filter((_, i) => i % 2 === 0).map((a, i) => ({
      id: newId("rc"), ws: slug, patient_id: a.patient_id, appt_id: a.id, provider_id: a.provider_id, day: a.day,
      data: { ...notes[i % notes.length], findings: "", tests: "", followUpDays: 21 }, created_at: now - DAY, updated_at: now - DAY,
    }))
  );
  add(
    "stock",
    { id: "text", ws: "text", name: "text", unit: "text", qty: "int", min_qty: "int", expiry: "text", updated_at: "bigint" },
    STOCK[cfg.vertical].map(([name, unit, qty, min], i) => ({ id: newId("st"), ws: slug, name, unit, qty, min_qty: min, expiry: i % 3 === 0 ? addDays(today, 40 + i * 30) : "", updated_at: now }))
  );
  const k = cfg.region === "in" ? 1 : 0.03;
  const spend: [string, string, number, number][] = [["Medicines", "Monthly order", 18500, 2], ["Electricity", "Bill", 6400, 3], ["Other", "Tea and water", 350, 0], ["Marketing", "Printed cards", 2200, 5], ["Equipment", "Laser service", 9000, 6]];
  add("expenses", { id: "text", ws: "text", day: "text", category: "text", note: "text", amount: "int", method: "text", by_name: "text", created_at: "bigint" },
    spend.map(([category, note, amount, ago]) => ({ id: newId("ex"), ws: slug, day: addDays(today, -ago), category, note, amount: Math.round(amount * k), method: ago === 0 ? "cash" : cfg.region === "in" ? "upi" : "card", by_name: "Front desk", created_at: now - ago * DAY })));
  add("tasks", { id: "text", ws: "text", title: "text", who: "text", due: "text", created_at: "bigint" }, TASKS.map(([title, who, d], i) => ({ id: newId("tk"), ws: slug, title, who, due: addDays(today, d), created_at: now - i * 1000 })));
  add("cases", { id: "text", ws: "text", pos: "int", data: "jsonb", created_at: "bigint" }, CASES[cfg.vertical].map((c, i) => ({ id: newId("cs"), ws: slug, pos: i, data: { ...c, sample: true, consent: false }, created_at: now })));
  add("testimonials", { id: "text", ws: "text", name: "text", body: "text", body_dv: "text", rating: "int", source: "text", published: "boolean", created_at: "bigint" },
    REVIEWS[cfg.region].map(([name, body, dv, rating], i) => ({ id: newId("ts"), ws: slug, name, body, body_dv: dv, rating, source: "sample", published: true, created_at: now - i * DAY })));
  // a course of sittings already under way
  const multi = services.find((s) => s.id === "laser") ?? services.find((s) => s.recallDays);
  const buyers = Array.from(new Set(done.filter((a) => a.service_id === multi?.id).map((a) => a.patient_id))).slice(0, 4);
  if (multi) add("packages", { id: "text", ws: "text", patient_id: "text", service_id: "text", total: "int", used: "int", created_at: "bigint" }, buyers.map((pid, i) => ({ id: newId("pk"), ws: slug, patient_id: pid, service_id: multi.id, total: 6, used: 1 + i, created_at: now - 20 * DAY })));
}

/** Yesterday's and today's calls, so the log isn't empty. */
export function seedCalls(work: Statement[], slug: string, appts: Appt[], now: number, today: string): void {
  const rows: Row[] = [];
  const up = appts.filter((a) => a.day >= today && a.status === "confirmed").slice(0, 5);
  const push = (pid: string, direction: string, purpose: string, status: string, outcome: string, mins: number, secs: number) =>
    rows.push({ id: newId("cl"), ws: slug, patient_id: pid, direction, purpose, via: "demo", status, outcome, started_at: now - mins * 60_000, ended_at: now - mins * 60_000 + secs * 1000 });
  const o: [string, string, string, string, number, number][] = [
    ["out", "confirm", "completed", "Confirmed", 62, 31], ["in", "enquiry", "completed", "Booked", 95, 104], ["in", "enquiry", "completed", "Asked a question", 840, 46],
    ["out", "confirm", "completed", "Moved to a new time", 1130, 72], ["in", "enquiry", "completed", "Booked", 720, 88],
  ];
  up.forEach((a, i) => push(a.patient_id, ...(o[i] as [string, string, string, string, number, number])));
  if (up[0]) push(up[up.length - 1].patient_id, "out", "confirm", "missed", "No answer", 1300, 0);
  work.push(...bulk("calls", { id: "text", ws: "text", patient_id: "text", direction: "text", purpose: "text", via: "text", status: "text", outcome: "text", started_at: "bigint", ended_at: "bigint" }, rows));
}
