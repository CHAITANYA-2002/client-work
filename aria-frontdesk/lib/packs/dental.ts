import type { VerticalPack } from "./pack";

export const dental: VerticalPack = {
  vertical: "dental",
  label: "Dental",
  tagline: "Family and cosmetic dentistry",
  brand: "#1F5673",
  providers: [
    {
      name: { us: "Dr. Marcus Hale", in: "Dr. Rohan Bhargava" },
      short: { us: "Dr. Hale", in: "Dr. Bhargava" },
      title: { us: "Dentist", in: "Dentist, MDS" },
      color: "#1F5673",
    },
    {
      name: { us: "Dr. Priya Raman", in: "Dr. Neha Kothari" },
      short: { us: "Dr. Raman", in: "Dr. Kothari" },
      title: { us: "Orthodontist", in: "Orthodontist" },
      color: "#6A4C93",
    },
    {
      name: { us: "Dana Whitfield, RDH", in: "Pooja Saini" },
      short: { us: "Dana", in: "Pooja" },
      title: { us: "Hygienist", in: "Dental hygienist" },
      color: "#2F6B4F",
    },
  ],
  services: [
    {
      id: "checkup", name: "New patient exam", category: "General", durationMin: 45, price: { us: 120, in: 500 },
      aliases: ["exam", "check up", "checkup", "consultation", "consult", "new patient", "checking"], who: [0],
      blurb: "Full exam, X-rays if needed, and a written plan with costs before any treatment.",
      downtime: "No downtime.", recallDays: 180,
    },
    {
      id: "cleaning", name: "Cleaning & polish", category: "Hygiene", durationMin: 45, price: { us: 140, in: 1500 },
      aliases: ["cleaning", "scaling", "polish", "teeth cleaning", "deep cleaning", "safai"], who: [2],
      blurb: "Removes plaque and stains, with a gum check and a polish.",
      downtime: "Slight sensitivity for a day at most.", recallDays: 180,
    },
    {
      id: "whitening", name: "Teeth whitening", category: "Cosmetic", durationMin: 60, price: { us: 395, in: 8000 },
      aliases: ["whitening", "teeth whitening", "bleaching", "white teeth"], who: [0, 2],
      blurb: "In-chair whitening, usually 4–6 shades lighter in one visit.",
      downtime: "Skip coffee and coloured food for 48 hours.", recallDays: 365,
    },
    {
      id: "filling", name: "Tooth filling", category: "Restorative", durationMin: 45, price: { us: 220, in: 1800 }, from: true,
      aliases: ["filling", "cavity", "cavities", "keeda"], who: [0],
      blurb: "Tooth-coloured filling, done in one visit with local numbing.",
      downtime: "Numb for a couple of hours.",
    },
    {
      id: "rootcanal", name: "Root canal", category: "Restorative", durationMin: 90, price: { us: 980, in: 6000 }, from: true,
      aliases: ["root canal", "rct"], who: [0],
      blurb: "Saves an infected tooth. Usually one or two visits, fully numbed.",
      downtime: "Tender for 2–3 days.",
    },
    {
      id: "crown", name: "Crown", category: "Restorative", durationMin: 75, price: { us: 1150, in: 7000 }, from: true,
      aliases: ["crown", "cap", "dental crown"], who: [0],
      blurb: "A ceramic crown matched to your teeth, fitted over two visits.",
      downtime: "No downtime.",
    },
    {
      id: "aligners", name: "Clear aligner consultation", category: "Orthodontics", durationMin: 30, price: { us: 0, in: 0 },
      aliases: ["aligners", "aligner", "invisalign", "braces", "straighten", "crooked"], who: [1],
      label: { us: "free, treatment from $3,400", in: "free, treatment from ₹85,000" },
      blurb: "A 3D scan and a preview of your straightened smile before you commit.",
      downtime: "No downtime.",
    },
    {
      id: "implant", name: "Implant consultation", category: "Restorative", durationMin: 45, price: { us: 95, in: 700 },
      aliases: ["implant", "implants", "missing tooth"], who: [0],
      blurb: "Scan and plan for replacing a missing tooth, with the full cost in writing.",
      downtime: "No downtime.",
    },
    {
      id: "toothache", name: "Toothache visit", category: "Urgent", durationMin: 30, price: { us: 95, in: 400 },
      aliases: ["toothache", "tooth ache", "tooth pain", "broken tooth", "chipped tooth", "daant dard", "dant dard", "daant me dard"], who: [0],
      blurb: "A same-day visit to find the cause and stop the pain.",
      downtime: "Depends on what we find.",
    },
  ],
  faqs: [
    { question: "Does it hurt?", keywords: ["hurt", "hurts", "painful", "does it hurt", "dard hoga", "injection"], answer: "We numb the area fully and check before we start. Most patients say the worst part was worrying about it." },
    { question: "Do you take insurance?", keywords: ["insurance", "ppo", "delta dental", "cashless", "mediclaim"], answer: "We'll check your cover before the visit and tell you your share in writing. Bring your card or send a photo of it." },
    { question: "Do you see children?", keywords: ["kids", "child", "children", "bacche", "baccha", "my son", "my daughter"], answer: "Yes, we see children from age three. First visits are short and friendly." },
    { question: "How often should I have a cleaning?", keywords: ["how often", "kitne mahine"], answer: "Every six months for most people. If your gums need it, the hygienist may suggest every three or four." },
  ],
};
