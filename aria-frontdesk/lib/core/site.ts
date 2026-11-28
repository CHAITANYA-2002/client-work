import type { AutomationKey, ClinicConfig, Region, Vertical } from "./types";

/** What the clinic shows about itself, and how it takes money. */
export interface SiteProfile {
  doctorName: string;
  doctorTitle: string;
  degrees: string;
  regNo: string;
  years: number;
  languages: string;
  about: string;
  aboutDv: string;
  quote: string;
  quoteDv: string;
  /** data URL of an uploaded photo, or empty for the drawn portrait */
  photo: string;
  mapUrl: string;
  googleReviewUrl: string;
  instagram: string;
  upiId: string;
  gstin: string;
  gstPct: number;
  rxFooter: string;
}

export const DEFAULT_AUTOMATIONS: Record<AutomationKey, boolean> = {
  reminder24: true, reminder2: true, callConfirm: true, fill: true, missedCall: true, winback: true, recall: true, review: true,
};

interface Doctor {
  title: string;
  degrees: Record<Region, string>;
  about: string;
  aboutDv: string;
  quote: string;
  quoteDv: string;
}

const DOCTOR: Record<Vertical, Doctor> = {
  skin: {
    title: "Dermatologist",
    degrees: { in: "MBBS, MD (Dermatology)", us: "MD, Board-certified dermatologist" },
    about: "I see skin and hair problems every day, from a teenager's first pimples to hair fall after illness. You get a clear reason, a simple plan and the full cost before anything starts.",
    aboutDv: "मैं रोज़ त्वचा और बालों की तकलीफ़ देखती हूँ। आपको पहले कारण समझाया जाता है, फिर आसान इलाज और पूरा खर्च, उसके बाद ही कुछ शुरू होता है।",
    quote: "Most skin problems get better with patience and the right cream, not the most expensive machine.",
    quoteDv: "ज़्यादातर त्वचा की तकलीफ़ें सही दवा और थोड़े सब्र से ठीक होती हैं, महँगी मशीन से नहीं।",
  },
  dental: {
    title: "Dentist",
    degrees: { in: "BDS, MDS (Prosthodontics)", us: "DDS" },
    about: "Gentle dentistry for the whole family. We numb first, explain with pictures, and never start before you know the cost.",
    aboutDv: "पूरे परिवार के दाँतों का इलाज, बिना डर के। पहले सुन्न करते हैं, तस्वीर दिखाकर समझाते हैं, और खर्च बताए बिना कुछ शुरू नहीं करते।",
    quote: "If you are scared of the dentist, tell me first. We will go at your speed.",
    quoteDv: "अगर दाँतों के डॉक्टर से डर लगता है तो पहले मुझे बताइए। हम आपकी रफ़्तार से चलेंगे।",
  },
  medspa: {
    title: "Medical director",
    degrees: { in: "MBBS, Diploma in Aesthetic Medicine", us: "MD" },
    about: "Natural results, planned with you. Every treatment starts with a health check and a written plan with prices.",
    aboutDv: "आपकी अपनी सुंदरता, थोड़ी और निखरी हुई। हर इलाज से पहले जाँच और दाम के साथ पूरा प्लान।",
    quote: "The best result is when people say you look rested, not treated.",
    quoteDv: "सबसे अच्छा नतीजा वह है जब लोग कहें आप तरोताज़ा लग रहे हैं।",
  },
};

export function defaultSite(c: Pick<ClinicConfig, "vertical" | "region" | "address" | "city" | "clinicName">, doctorName: string): SiteProfile {
  const d = DOCTOR[c.vertical];
  return {
    doctorName,
    doctorTitle: d.title,
    degrees: d.degrees[c.region],
    regNo: "",
    years: 14,
    languages: c.region === "in" ? "Hindi, English" : "English, Spanish",
    about: d.about,
    aboutDv: d.aboutDv,
    quote: d.quote,
    quoteDv: d.quoteDv,
    photo: "",
    mapUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${c.clinicName} ${c.address} ${c.city}`)}`,
    googleReviewUrl: "",
    instagram: "",
    upiId: "",
    gstin: "",
    gstPct: 0,
    rxFooter: c.region === "in" ? "Not valid for medico-legal purposes." : "",
  };
}

/** Older clinics were saved before these settings existed. */
export function withDefaults(c: ClinicConfig, doctorName = ""): ClinicConfig {
  return {
    ...c,
    automations: { ...DEFAULT_AUTOMATIONS, ...c.automations },
    site: { ...defaultSite(c, doctorName), ...(c.site ?? {}) },
  };
}

/** Where a visitor came from, carried by the links the clinic shares. */
export const VIA: Record<string, string> = {
  google: "Google Maps", instagram: "Instagram", whatsapp: "WhatsApp", qr: "QR in clinic", call: "Phone call", walkin: "Walk-in", desk: "Front desk", direct: "Website",
};

export const viaOf = (raw: string | null | undefined): string => (raw && raw in VIA ? raw : "direct");
