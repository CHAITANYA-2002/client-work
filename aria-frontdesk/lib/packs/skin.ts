import type { VerticalPack } from "./pack";

export const skin: VerticalPack = {
  vertical: "skin",
  label: "Skin & hair clinic",
  tagline: "Dermatology, laser and hair care",
  brand: "#7A2E3B",
  providers: [
    {
      name: { us: "Dr. Hannah Cole", in: "Dr. Shalini Rathore" },
      short: { us: "Dr. Cole", in: "Dr. Rathore" },
      title: { us: "Dermatologist", in: "Dermatologist, MD" },
      color: "#7A2E3B",
    },
    {
      name: { us: "Dr. Ian Park", in: "Dr. Vivek Maheshwari" },
      short: { us: "Dr. Park", in: "Dr. Maheshwari" },
      title: { us: "Hair restoration", in: "Hair transplant surgeon" },
      color: "#1F4E5F",
    },
    {
      name: { us: "Grace Nolan", in: "Sunita Choudhary" },
      short: { us: "Grace", in: "Sunita" },
      title: { us: "Laser therapist", in: "Laser therapist" },
      color: "#8A5A1F",
    },
  ],
  services: [
    {
      id: "consult", name: "Doctor consultation", category: "Consultation", durationMin: 15, price: { us: 110, in: 700 },
      aliases: ["consultation", "consult", "doctor", "check up", "checkup", "dikhana", "rash", "skin problem", "allergy"], who: [0],
      blurb: "The dermatologist examines your skin or hair and gives you a prescription and plan.",
      downtime: "No downtime.", recallDays: 30,
    },
    {
      id: "hairconsult", name: "Hair fall consultation", category: "Consultation", durationMin: 30, price: { us: 140, in: 900 },
      aliases: ["hair fall", "hairfall", "hair loss", "baal", "baldness", "ganjapan", "hair consultation"], who: [1],
      blurb: "Scalp scan and a clear plan: medicine, PRP or transplant, with costs.",
      downtime: "No downtime.", recallDays: 45,
    },
    {
      id: "laser", name: "Laser hair reduction", category: "Laser", durationMin: 45, price: { us: 149, in: 3000 }, from: true,
      aliases: ["laser hair removal", "laser hair reduction", "laser", "hair removal", "hair reduction"], who: [2],
      blurb: "Triple-wavelength laser, safe for Indian skin. Most areas need 6–8 sessions.",
      downtime: "Slight redness for a few hours.", recallDays: 35,
    },
    {
      id: "acne", name: "Acne treatment", category: "Skin", durationMin: 30, price: { us: 160, in: 2000 },
      aliases: ["acne", "pimple", "pimples", "muhase", "breakouts"], who: [0],
      blurb: "Doctor-led acne control: cleansing, peel or medicine depending on your skin.",
      downtime: "Mild dryness for 2–3 days.", recallDays: 21,
    },
    {
      id: "pigment", name: "Pigmentation peel", category: "Skin", durationMin: 30, price: { us: 175, in: 2500 },
      aliases: ["pigmentation", "peel", "dark spots", "melasma", "jhaiyan", "chemical peel", "tan"], who: [0, 2],
      blurb: "Fades melasma, tan and dark spots over 4–6 sessions.",
      downtime: "Light flaking for 3–5 days. Sunscreen is a must.", recallDays: 21,
    },
    {
      id: "hydra", name: "Hydra facial", category: "Skin", durationMin: 60, price: { us: 190, in: 4000 },
      aliases: ["hydrafacial", "hydra facial", "facial", "glow", "bridal glow"], who: [2],
      blurb: "Deep cleanse and hydration. Popular before weddings.",
      downtime: "No downtime.", recallDays: 30,
    },
    {
      id: "prp", name: "PRP for hair", category: "Hair", durationMin: 60, price: { us: 600, in: 6000 },
      aliases: ["prp", "gfc", "hair prp"], who: [1],
      blurb: "Your own growth factors, injected into the scalp to slow hair fall. Usually 4–6 sessions.",
      downtime: "Scalp tender for a day.", recallDays: 30,
    },
    {
      id: "transplant", name: "Hair transplant consultation", category: "Hair", durationMin: 45, price: { us: 0, in: 0 },
      aliases: ["hair transplant", "transplant", "grafts", "fue"], who: [1],
      label: { us: "free, surgery from $4 per graft", in: "free, surgery from ₹35 per graft" },
      blurb: "Graft count, design and full cost from the surgeon.",
      downtime: "No downtime for the consultation.",
    },
    {
      id: "botox", name: "Anti-wrinkle injections", category: "Aesthetics", durationMin: 30, price: { us: 360, in: 9000 }, from: true,
      aliases: ["botox", "wrinkle", "wrinkles", "anti wrinkle", "anti ageing", "anti aging"], who: [0],
      blurb: "Softens expression lines. Settles in a week and lasts 3–4 months.",
      downtime: "No downtime.", recallDays: 100,
    },
  ],
  faqs: [
    { question: "Does it hurt?", keywords: ["hurt", "hurts", "pain", "painful", "dard"], answer: "Laser feels like a light snap and we cool the skin throughout. For injections we apply numbing cream first." },
    { question: "How many sessions will I need?", keywords: ["how many sessions", "sessions", "kitne session", "sittings", "sitting"], answer: "Laser usually needs 6–8 sessions, peels 4–6 and PRP 4–6. The doctor gives you an exact plan after seeing you." },
    { question: "Is there a lady doctor?", keywords: ["lady doctor", "female doctor", "mahila doctor", "women doctor"], answer: "Yes, our dermatologist and laser therapist are both women. Tell me if you'd like to be booked with them." },
    { question: "Is it safe for dark skin?", keywords: ["safe", "dark skin", "side effect", "side effects", "risk", "indian skin"], answer: "Yes. We use settings and machines suited to darker skin, and do a test patch before the first laser session." },
  ],
};
