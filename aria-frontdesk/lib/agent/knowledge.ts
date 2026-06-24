/**
 * Knowledge base for the demo clinic. In production this is pulled from the
 * clinic's booking system, price list and CRM. Here it is hard-coded so the
 * agent can run fully offline for a sales demo.
 */

export const CLINIC = {
  name: "Lumière Aesthetics & Med Spa",
  agentName: "Aria",
  phone: "(555) 247-8890",
  address: "128 Magnolia Ave, Suite 200",
  hours: "Mon–Fri 9am–7pm · Sat 10am–5pm · Closed Sun",
  cancellationPolicy: "24-hour cancellation notice; missed appointments forfeit a $50 deposit.",
  financing: "Flexible monthly payment plans available through Cherry — no hard credit check.",
  firstTimeOffer: "15% off your first treatment for new guests.",
  parking: "Complimentary covered parking in the building garage, validated at the front desk.",
};

export interface Treatment {
  id: string;
  label: string;
  aliases: string[];
  priceFrom: number;
  priceLabel: string;
  duration: string;
  provider: string;
  blurb: string;
  downtime: string;
}

export const TREATMENTS: Treatment[] = [
  {
    id: "botox",
    label: "Botox / Wrinkle Relaxer",
    aliases: ["botox", "wrinkle", "tox", "forehead", "frown", "crows feet", "11s"],
    priceFrom: 12,
    priceLabel: "from $12/unit (avg $360 per visit)",
    duration: "30 min",
    provider: "Nurse Sofia Reyes, RN",
    blurb: "Smooths forehead lines, frown lines and crow's feet. Results settle in 5–7 days and last 3–4 months.",
    downtime: "None — you can return to normal activities right away.",
  },
  {
    id: "filler",
    label: "Dermal Filler",
    aliases: ["filler", "dermal", "cheek", "jawline", "nasolabial", "volume"],
    priceFrom: 650,
    priceLabel: "$650 per syringe",
    duration: "45 min",
    provider: "Dr. Elise Carter, MD",
    blurb: "Restores volume to cheeks, lips and jawline with hyaluronic acid. Immediate, natural-looking results.",
    downtime: "Mild swelling for 24–48 hrs; most guests return to work the same day.",
  },
  {
    id: "lip",
    label: "Lip Filler",
    aliases: ["lip", "lips", "lip filler", "lip flip"],
    priceFrom: 650,
    priceLabel: "$650 per syringe",
    duration: "45 min",
    provider: "Dr. Elise Carter, MD",
    blurb: "Soft, balanced lip enhancement tailored to your face. We numb first so it's comfortable.",
    downtime: "Swelling settles within 2–3 days.",
  },
  {
    id: "hydrafacial",
    label: "HydraFacial",
    aliases: ["hydrafacial", "hydra", "facial", "glow", "deep clean"],
    priceFrom: 199,
    priceLabel: "$199",
    duration: "50 min",
    provider: "Mia Lawson, Aesthetician",
    blurb: "Deep-cleanses, exfoliates and hydrates for an instant glow. Zero downtime — perfect before an event.",
    downtime: "None.",
  },
  {
    id: "laser",
    label: "Laser Hair Removal",
    aliases: ["laser", "hair removal", "laser hair", "underarm", "brazilian", "legs"],
    priceFrom: 149,
    priceLabel: "from $149/session (packages save up to 25%)",
    duration: "30 min",
    provider: "Mia Lawson, Aesthetician",
    blurb: "Permanent reduction with our gold-standard diode laser. Most areas need 6–8 sessions.",
    downtime: "Slight redness for a few hours.",
  },
  {
    id: "microneedling",
    label: "Microneedling with PRP",
    aliases: ["microneedling", "micro needling", "prp", "vampire", "collagen", "scars", "texture"],
    priceFrom: 450,
    priceLabel: "$450",
    duration: "60 min",
    provider: "Nurse Sofia Reyes, RN",
    blurb: "Stimulates collagen to smooth texture, scars and fine lines using your own growth factors.",
    downtime: "Redness like a mild sunburn for 1–2 days.",
  },
  {
    id: "peel",
    label: "Chemical Peel",
    aliases: ["peel", "chemical peel", "pigmentation", "acne", "brightening"],
    priceFrom: 175,
    priceLabel: "$175",
    duration: "45 min",
    provider: "Mia Lawson, Aesthetician",
    blurb: "Resurfaces dull, uneven skin to fade pigmentation and breakouts. Medical-grade and customizable.",
    downtime: "Light flaking for 3–5 days.",
  },
  {
    id: "coolsculpting",
    label: "CoolSculpting",
    aliases: ["coolsculpting", "cool sculpting", "fat", "freeze", "contour", "stubborn fat"],
    priceFrom: 750,
    priceLabel: "from $750/area",
    duration: "60 min",
    provider: "Nurse Sofia Reyes, RN",
    blurb: "Non-surgical fat reduction that freezes and eliminates stubborn pockets. Final results in 8–12 weeks.",
    downtime: "None — temporary numbness is normal.",
  },
  {
    id: "iv",
    label: "IV Vitamin Drip",
    aliases: ["iv", "drip", "vitamin", "hydration", "myers", "wellness"],
    priceFrom: 149,
    priceLabel: "from $149",
    duration: "45 min",
    provider: "Nurse Sofia Reyes, RN",
    blurb: "Replenishes hydration, energy and immunity with a tailored vitamin blend.",
    downtime: "None.",
  },
  {
    id: "consult",
    label: "Complimentary Consultation",
    aliases: ["consult", "consultation", "not sure", "advice", "options", "first time", "recommend"],
    priceFrom: 0,
    priceLabel: "Free (20 min)",
    duration: "20 min",
    provider: "Dr. Elise Carter, MD",
    blurb: "A no-pressure mapping of your goals with a personalized plan and pricing. Always free.",
    downtime: "None.",
  },
];

export function findTreatment(text: string): Treatment | undefined {
  const t = text.toLowerCase();
  // Prefer the longest alias match so "lip filler" beats "filler".
  let best: { tr: Treatment; len: number } | undefined;
  for (const tr of TREATMENTS) {
    for (const a of [tr.label.toLowerCase(), ...tr.aliases]) {
      if (t.includes(a)) {
        if (!best || a.length > best.len) best = { tr, len: a.length };
      }
    }
  }
  return best?.tr;
}

export const FAQ: { match: string[]; answer: string }[] = [
  {
    match: ["hurt", "pain", "painful", "does it hurt"],
    answer:
      "Most guests are surprised how comfortable it is. We use numbing cream and fine needles, and you can ask us to pause anytime. Comfort is a big part of the experience here.",
  },
  {
    match: ["downtime", "recovery", "back to work", "heal"],
    answer:
      "It depends on the treatment — facials and Botox have essentially zero downtime, while filler may have mild swelling for a day or two. I can tell you the exact downtime for whatever you're considering.",
  },
  {
    match: ["how long", "results last", "last", "permanent"],
    answer:
      "Botox lasts about 3–4 months, filler 9–12 months, and laser hair removal is a permanent reduction over a series. Happy to map out a plan for your goals.",
  },
  {
    match: ["parking", "park"],
    answer: CLINIC.parking,
  },
  {
    match: ["where", "located", "address", "location", "directions"],
    answer: `We're at ${CLINIC.address}. ${CLINIC.parking}`,
  },
  {
    match: ["hours", "open", "close", "today open"],
    answer: `Our hours are ${CLINIC.hours}. I can book you 24/7 though — even right now.`,
  },
  {
    match: ["finance", "financing", "payment plan", "afford", "installment"],
    answer: CLINIC.financing,
  },
  {
    match: ["cancel", "cancellation", "reschedule policy", "deposit"],
    answer: CLINIC.cancellationPolicy + " I can always reschedule you in seconds if something comes up.",
  },
  {
    match: ["who", "doctor", "nurse", "injector", "qualified", "licensed"],
    answer:
      "You're in expert hands — our team is led by Dr. Elise Carter, MD (Medical Director), with Nurse Sofia Reyes, RN for injectables and Mia Lawson, our lead aesthetician.",
  },
  {
    match: ["safe", "side effect", "risk"],
    answer:
      "Every treatment is performed by licensed medical professionals after a health review. We'll go over any considerations during your consultation so you feel fully informed.",
  },
];

export function findFaq(text: string) {
  const t = text.toLowerCase();
  return FAQ.find((f) => f.match.some((m) => t.includes(m)));
}
