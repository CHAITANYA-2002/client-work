import type { ClinicConfig, Faq, Provider, Region, Service, Vertical, WeekHours } from "../core/types";
import { commonFaqDv, FAQ_DV, SERVICE_DV } from "./hindi";
import { DEFAULT_AUTOMATIONS, defaultSite } from "../core/site";
import { dental } from "./dental";
import { medspa } from "./medspa";
import type { PackService, VerticalPack } from "./pack";
import { skin } from "./skin";

export const PACKS: Record<Vertical, VerticalPack> = { medspa, dental, skin };

export interface ClinicOptions {
  clinicName: string;
  shortName?: string;
  vertical: Vertical;
  region: Region;
  city?: string;
  phone?: string;
  address?: string;
  brand?: string;
  hinglish?: boolean;
  tz?: string;
}

const US_HOURS: WeekHours = {
  0: [],
  1: [[540, 1140]],
  2: [[540, 1140]],
  3: [[540, 1140]],
  4: [[540, 1140]],
  5: [[540, 1140]],
  6: [[600, 1020]],
};

/** Split shifts, the usual pattern for Indian clinics. */
const IN_HOURS: WeekHours = {
  0: [],
  1: [[600, 840], [960, 1200]],
  2: [[600, 840], [960, 1200]],
  3: [[600, 840], [960, 1200]],
  4: [[600, 840], [960, 1200]],
  5: [[600, 840], [960, 1200]],
  6: [[600, 900]],
};

const REGION = {
  us: {
    tz: "America/New_York",
    locale: "en-US",
    currency: "USD",
    phone: "(555) 010-0142",
    emergency: "911",
    address: "128 Magnolia Ave, Suite 200",
    city: "Charleston",
    payment: "We take all major cards, HSA and FSA, and offer monthly payment plans with a soft credit check.",
    policy: "Please give us 24 hours' notice to cancel or move a visit. Late cancellations may forfeit the $50 deposit.",
    parking: "Free covered parking in the building. We validate at the desk.",
    messaging: "sms" as const,
  },
  in: {
    tz: "Asia/Kolkata",
    locale: "en-IN",
    currency: "INR",
    phone: "+91 141 000 0142",
    emergency: "112",
    address: "2nd Floor, Crystal Court, Malviya Nagar",
    city: "Jaipur",
    payment: "We accept UPI, cards and cash. No-cost EMI is available on packages above ₹15,000.",
    policy: "Please tell us at least 4 hours before if you need to cancel or move your visit, so we can offer the slot to someone else.",
    parking: "Free parking in the basement, with lift access.",
    messaging: "whatsapp" as const,
  },
};

function money(value: number, region: Region): string {
  const r = REGION[region];
  return new Intl.NumberFormat(r.locale, { style: "currency", currency: r.currency, maximumFractionDigits: 0 }).format(value);
}

function priceLabel(s: PackService, region: Region): string {
  const custom = s.label?.[region];
  if (custom) return custom;
  return s.from ? `from ${money(s.price[region], region)}` : money(s.price[region], region);
}

export function hoursText(hours: WeekHours): string {
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const fmt = (m: number) => {
    const h = Math.floor(m / 60);
    const mm = m % 60 ? `:${String(m % 60).padStart(2, "0")}` : "";
    return `${h % 12 || 12}${mm}${h < 12 ? "am" : "pm"}`;
  };
  const text = (d: number) =>
    (hours[d] ?? []).length === 0 ? "closed" : hours[d].map(([s, e]) => `${fmt(s)}–${fmt(e)}`).join(" and ");
  const order = [1, 2, 3, 4, 5, 6, 0];
  const groups: { from: number; to: number; text: string }[] = [];
  for (const d of order) {
    const last = groups[groups.length - 1];
    if (last && last.text === text(d)) last.to = d;
    else groups.push({ from: d, to: d, text: text(d) });
  }
  return groups
    .map((g) => `${g.from === g.to ? names[g.from] : `${names[g.from]}–${names[g.to]}`} ${g.text}`)
    .join(", ");
}

function commonFaqs(cfg: Pick<ClinicConfig, "address" | "city" | "parking" | "paymentInfo" | "cancellationPolicy" | "offer">): Omit<Faq, "id">[] {
  return [
    { question: "Where are you?", keywords: ["where", "address", "location", "located", "directions", "kahan", "kaha", "pata"], answer: `We're at ${cfg.address}, ${cfg.city}. ${cfg.parking}` },
    { question: "Is there parking?", keywords: ["parking", "park"], answer: cfg.parking },
    { question: "How can I pay?", keywords: ["payment", "pay", "emi", "upi", "card", "cards", "financing", "finance", "installment", "installments", "payment plan"], answer: cfg.paymentInfo },
    { question: "What is your cancellation policy?", keywords: ["cancellation policy", "cancel policy", "cancellation fee", "deposit", "refund"], answer: cfg.cancellationPolicy },
    { question: "Any offers?", keywords: ["offer", "offers", "discount", "deal", "deals", "promo", "coupon"], answer: cfg.offer },
  ];
}

export function buildClinic(o: ClinicOptions): { cfg: ClinicConfig; services: Service[]; providers: Provider[] } {
  const pack = PACKS[o.vertical];
  const r = REGION[o.region];
  const providers: Provider[] = pack.providers.map((p, i) => ({
    id: `p${i + 1}`,
    name: p.name[o.region],
    short: p.short[o.region],
    title: p.title[o.region],
    color: p.color,
    hours: null,
    active: true,
  }));
  const services: Service[] = pack.services.map((s) => ({
    id: s.id,
    name: s.name,
    aliases: s.aliases,
    category: s.category,
    durationMin: s.durationMin,
    price: s.price[o.region],
    priceLabel: priceLabel(s, o.region),
    providerIds: s.who.map((i) => `p${i + 1}`),
    blurb: s.blurb,
    downtime: s.downtime,
    recallDays: s.recallDays ?? null,
    active: true,
    dv: SERVICE_DV[o.vertical][s.id],
  }));
  const base = {
    address: o.address || r.address,
    city: o.city || r.city,
    parking: r.parking,
    paymentInfo: r.payment,
    cancellationPolicy: r.policy,
    offer: "New patients get 15% off their first treatment.",
  };
  const cfg: ClinicConfig = {
    ...base,
    clinicName: o.clinicName,
    shortName: o.shortName || o.clinicName.split(/\s+/).slice(0, 2).join(" "),
    tagline: pack.tagline,
    vertical: o.vertical,
    region: o.region,
    agentName: "Aria",
    phone: o.phone || r.phone,
    emergencyPhone: r.emergency,
    tz: o.tz || r.tz,
    locale: r.locale,
    currency: r.currency,
    hours: o.region === "in" ? IN_HOURS : US_HOURS,
    closedDates: [],
    offerPct: 15,
    brand: o.brand || pack.brand,
    hinglish: o.hinglish ?? o.region === "in",
    messaging: r.messaging,
    aiEnabled: true,
    automations: DEFAULT_AUTOMATIONS,
    site: defaultSite({ vertical: o.vertical, region: o.region, address: base.address, city: base.city, clinicName: o.clinicName }, providers[0].name),
    baselineNoShow: o.region === "in" ? 22 : 18,
    faqs: [...pack.faqs, ...commonFaqs(base)].map((f, i) => ({ ...f, id: `f${i + 1}`, answerDv: FAQ_DV[f.question] ?? commonFaqDv(f.question, base) })),
  };
  return { cfg, services, providers };
}

export const isPreset = (slug: string) => PRESETS.some((p) => p.slug === slug);

export const PRESETS: { slug: string; options: ClinicOptions; blurb: string }[] = [
  {
    slug: "lumiere",
    options: { clinicName: "Lumière Aesthetics", shortName: "Lumière", vertical: "medspa", region: "us", city: "Charleston" },
    blurb: "US med spa, dollars, text messages",
  },
  {
    slug: "brightside",
    options: { clinicName: "Brightside Dental", shortName: "Brightside", vertical: "dental", region: "us", city: "Austin", tz: "America/Chicago", address: "410 Cedar Street" },
    blurb: "US dental practice, dollars, text messages",
  },
  {
    slug: "gulmohar",
    options: { clinicName: "Gulmohar Skin & Hair Clinic", shortName: "Gulmohar", vertical: "skin", region: "in", city: "Jaipur" },
    blurb: "Jaipur clinic, rupees, WhatsApp, Hindi + English",
  },
];
