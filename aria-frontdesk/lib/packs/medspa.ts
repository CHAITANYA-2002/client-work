import type { VerticalPack } from "./pack";

export const medspa: VerticalPack = {
  vertical: "medspa",
  label: "Med spa",
  tagline: "Skin, injectables and body treatments",
  brand: "#5B3650",
  providers: [
    {
      name: { us: "Dr. Elise Carter", in: "Dr. Ananya Mehra" },
      short: { us: "Dr. Carter", in: "Dr. Mehra" },
      title: { us: "Medical director", in: "Cosmetic physician" },
      color: "#5B3650",
    },
    {
      name: { us: "Sofia Reyes, RN", in: "Sister Kavita Nair" },
      short: { us: "Sofia", in: "Kavita" },
      title: { us: "Nurse injector", in: "Aesthetic nurse" },
      color: "#2F6B5E",
    },
    {
      name: { us: "Mia Lawson", in: "Ritika Sharma" },
      short: { us: "Mia", in: "Ritika" },
      title: { us: "Lead aesthetician", in: "Skin therapist" },
      color: "#8A5A1F",
    },
  ],
  services: [
    {
      id: "consult", name: "Consultation", category: "Consultation", durationMin: 30, price: { us: 0, in: 0 },
      aliases: ["consultation", "consult", "advice", "check up", "checkup"], who: [0],
      label: { us: "free", in: "free" },
      blurb: "A 20–30 minute chat about your goals, with a written plan and prices before you decide anything.",
      downtime: "No downtime.",
    },
    {
      id: "botox", name: "Botox", category: "Injectables", durationMin: 30, price: { us: 360, in: 9000 },
      aliases: ["botox", "wrinkle relaxer", "wrinkles", "wrinkle", "forehead lines", "frown lines", "crows feet", "tox"], who: [0, 1],
      label: { us: "$12 per unit, about $360 a visit", in: "₹300 per unit, about ₹9,000 a visit" },
      blurb: "Softens forehead lines, frown lines and crow's feet. It settles in 5–7 days and lasts 3–4 months.",
      downtime: "No downtime. Skip the gym and lying flat for four hours.", recallDays: 95,
    },
    {
      id: "lip", name: "Lip filler", category: "Injectables", durationMin: 45, price: { us: 650, in: 22000 },
      aliases: ["lip filler", "lip fillers", "lips", "lip"], who: [0],
      label: { us: "$650 per syringe", in: "₹22,000 per syringe" },
      blurb: "Balanced shape and volume, numbed first so it stays comfortable. Lasts 6–9 months.",
      downtime: "Swelling settles in 2–3 days.", recallDays: 240,
    },
    {
      id: "filler", name: "Cheek & jaw filler", category: "Injectables", durationMin: 45, price: { us: 750, in: 25000 },
      aliases: ["filler", "fillers", "dermal filler", "cheek filler", "jawline", "cheeks", "jaw filler"], who: [0],
      label: { us: "$750 per syringe", in: "₹25,000 per syringe" },
      blurb: "Restores lift to cheeks and jawline with hyaluronic acid. Results show the same day and last 9–12 months.",
      downtime: "Mild swelling for a day or two.", recallDays: 300,
    },
    {
      id: "hydrafacial", name: "HydraFacial", category: "Skin", durationMin: 60, price: { us: 199, in: 6500 },
      aliases: ["hydrafacial", "hydra facial", "hydra", "facial", "glow facial"], who: [2],
      blurb: "Deep cleanse, exfoliation and hydration in one visit. You leave glowing.",
      downtime: "No downtime.", recallDays: 35,
    },
    {
      id: "peel", name: "Chemical peel", category: "Skin", durationMin: 45, price: { us: 175, in: 4500 },
      aliases: ["chemical peel", "peel", "pigmentation", "brightening", "sun damage", "sun spots", "dark spots"], who: [2],
      blurb: "Fades dullness, marks and breakouts with a medical-grade peel matched to your skin.",
      downtime: "Light flaking for 3–5 days.", recallDays: 45,
    },
    {
      id: "microneedling", name: "Microneedling with PRP", category: "Skin", durationMin: 60, price: { us: 450, in: 9500 },
      aliases: ["microneedling", "micro needling", "prp", "acne scars", "scars"], who: [1],
      blurb: "Builds collagen to smooth scars, pores and texture using your own growth factors.",
      downtime: "Pink skin for 1–2 days.", recallDays: 42,
    },
    {
      id: "laser", name: "Laser hair removal", category: "Laser", durationMin: 30, price: { us: 149, in: 3500 }, from: true,
      aliases: ["laser hair removal", "laser", "hair removal", "underarms", "bikini"], who: [1, 2],
      blurb: "Diode laser for lasting reduction. Most areas need 6–8 sessions, and packages save up to 25%.",
      downtime: "Slight redness for a few hours.", recallDays: 42,
    },
    {
      id: "iv", name: "IV vitamin drip", category: "Wellness", durationMin: 45, price: { us: 149, in: 4000 }, from: true,
      aliases: ["iv drip", "iv vitamin", "vitamin drip", "drip", "iv therapy"], who: [1],
      blurb: "Hydration, energy and immunity support with a blend chosen for you.",
      downtime: "No downtime.", recallDays: 30,
    },
  ],
  faqs: [
    { question: "Does it hurt?", keywords: ["hurt", "hurts", "pain", "painful", "dard", "needle"], answer: "Most guests are surprised how comfortable it is. We use numbing cream and very fine needles, and you can ask for a pause at any moment." },
    { question: "How long do results last?", keywords: ["how long", "results last", "does it last", "long lasting", "kitne din chalega"], answer: "Botox lasts about 3–4 months, lip filler 6–9 months and cheek filler 9–12 months. Laser gives lasting reduction over a series." },
    { question: "Who does the treatments?", keywords: ["who does", "who will", "which doctor", "qualified", "licensed", "kaun karega", "injector"], answer: "Our medical director leads every injectable plan, with a registered nurse and a lead aesthetician for skin and laser. Everyone is licensed for what they do." },
    { question: "Is it safe?", keywords: ["safe", "side effect", "side effects", "risk", "risks"], answer: "Every treatment starts with a health review by a licensed professional, and we go through side effects before you decide." },
  ],
};
