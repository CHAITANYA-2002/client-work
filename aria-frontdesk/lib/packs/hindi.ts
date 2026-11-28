import type { Vertical } from "../core/types";

type Dv = Record<string, { name: string; blurb: string }>;

export const SERVICE_DV: Record<Vertical, Dv> = {
  medspa: {
    consult: { name: "डॉक्टर से सलाह", blurb: "डॉक्टर आपकी बात सुनकर पूरा प्लान और दाम लिखकर देते हैं।" },
    botox: { name: "बोटॉक्स", blurb: "माथे और आँखों की लकीरें हल्की होती हैं। असर 3–4 महीने रहता है।" },
    lip: { name: "होंठ फिलर", blurb: "होंठों को सुंदर आकार मिलता है। पहले सुन्न करते हैं।" },
    filler: { name: "गाल और जबड़ा फिलर", blurb: "चेहरे को उभार मिलता है। असर 9–12 महीने रहता है।" },
    hydrafacial: { name: "हाइड्रा फेशियल", blurb: "चेहरे की गहरी सफाई और तुरंत चमक।" },
    peel: { name: "केमिकल पील", blurb: "दाग और बेजान त्वचा साफ होती है।" },
    microneedling: { name: "पीआरपी माइक्रोनीडलिंग", blurb: "मुँहासों के गड्ढे और निशान भरते हैं।" },
    laser: { name: "लेज़र बाल हटाना", blurb: "अनचाहे बाल लंबे समय के लिए कम होते हैं। 6–8 बार आना होता है।" },
    iv: { name: "विटामिन ड्रिप", blurb: "शरीर को ताकत और पानी मिलता है।" },
  },
  dental: {
    checkup: { name: "दाँतों की जाँच", blurb: "पूरी जाँच, ज़रूरत हो तो एक्स-रे, और खर्च पहले ही लिखकर।" },
    cleaning: { name: "दाँतों की सफाई", blurb: "मैल और पीलापन हटता है, मसूड़ों की जाँच भी।" },
    whitening: { name: "दाँत चमकाना", blurb: "एक ही बार में दाँत 4–6 शेड सफेद।" },
    filling: { name: "कीड़ा भरवाना", blurb: "दाँत के रंग की फिलिंग, सुन्न करके, एक बार में।" },
    rootcanal: { name: "रूट कैनाल", blurb: "खराब दाँत बच जाता है। सुन्न करके, एक या दो बार में।" },
    crown: { name: "दाँत की कैप", blurb: "आपके दाँत जैसी कैप, दो बार में लगती है।" },
    aligners: { name: "टेढ़े दाँत की सलाह", blurb: "3डी स्कैन और सीधे दाँत कैसे दिखेंगे, पहले ही देख लीजिए।" },
    implant: { name: "नकली दाँत (इम्प्लांट) सलाह", blurb: "टूटे दाँत की जगह नया दाँत, पूरा खर्च लिखकर।" },
    toothache: { name: "दाँत दर्द", blurb: "उसी दिन देखकर दर्द रोकते हैं।" },
  },
  skin: {
    consult: { name: "डॉक्टर को दिखाना", blurb: "त्वचा या बाल देखकर डॉक्टर दवा और प्लान लिखते हैं।" },
    hairconsult: { name: "बाल झड़ने की जाँच", blurb: "सिर की स्कैनिंग और साफ प्लान: दवा, पीआरपी या ट्रांसप्लांट, खर्च के साथ।" },
    laser: { name: "लेज़र बाल हटाना", blurb: "भारतीय त्वचा के लिए सुरक्षित लेज़र। 6–8 बार आना होता है।" },
    acne: { name: "मुँहासों का इलाज", blurb: "डॉक्टर आपकी त्वचा देखकर दवा, सफाई या पील करते हैं।" },
    pigment: { name: "दाग-धब्बों का इलाज", blurb: "झाइयाँ और काले धब्बे 4–6 बार में हल्के होते हैं।" },
    hydra: { name: "हाइड्रा फेशियल", blurb: "गहरी सफाई और चमक। शादी से पहले खूब करवाते हैं।" },
    prp: { name: "बालों के लिए पीआरपी", blurb: "आपके खून से बाल झड़ना कम करते हैं। 4–6 बार।" },
    transplant: { name: "हेयर ट्रांसप्लांट सलाह", blurb: "कितने बाल लगेंगे और पूरा खर्च, सर्जन खुद बताते हैं।" },
    botox: { name: "झुर्रियों का इलाज", blurb: "चेहरे की लकीरें हल्की होती हैं। असर 3–4 महीने।" },
  },
};

/** Hindi answers, matched to the question they belong to. */
export const FAQ_DV: Record<string, string> = {
  "Does it hurt?": "ज़्यादातर लोगों को बहुत कम महसूस होता है। पहले सुन्न करते हैं, और आप कभी भी रुकने को कह सकते हैं।",
  "How long do results last?": "बोटॉक्स 3–4 महीने, होंठ फिलर 6–9 महीने और गाल फिलर 9–12 महीने रहता है।",
  "Who does the treatments?": "सारा इलाज हमारे डॉक्टर और प्रशिक्षित टीम ही करते हैं।",
  "Is it safe?": "हाँ। हर इलाज से पहले जाँच होती है और असर समझाया जाता है।",
  "Do you take insurance?": "हम पहले आपका बीमा देख लेंगे और आपका हिस्सा लिखकर बताएँगे।",
  "Do you see children?": "हाँ, तीन साल से बड़े बच्चों को देखते हैं।",
  "How often should I have a cleaning?": "ज़्यादातर लोगों को हर छह महीने में।",
  "How many sessions will I need?": "लेज़र 6–8 बार, पील 4–6 बार और पीआरपी 4–6 बार। डॉक्टर देखकर सही बताते हैं।",
  "Is there a lady doctor?": "हाँ, हमारी त्वचा डॉक्टर और लेज़र थेरेपिस्ट दोनों महिला हैं।",
  "Is it safe for dark skin?": "हाँ। मशीन भारतीय त्वचा के लिए सुरक्षित है, और पहले छोटा सा टेस्ट करते हैं।",
};

/** Built from the clinic's own details, so they follow an edit in Settings. */
export function commonFaqDv(question: string, c: { address: string; city: string }): string | undefined {
  if (question === "Where are you?") return `हमारा पता है: ${c.address}, ${c.city}।`;
  return undefined;
}

/** Prices are stored once, in English; these are the words around the number. */
export function priceDv(label: string): string {
  if (label === "free") return "मुफ़्त";
  const from = label.match(/^from (.+)$/);
  if (from) return `${from[1]} से शुरू`;
  return label
    .replace(/^free, (surgery|treatment) from (\S+)( per graft)?$/, (_, k: string, m: string, g?: string) => `सलाह मुफ़्त, ${k === "surgery" ? "ऑपरेशन" : "इलाज"} ${m}${g ? " प्रति ग्राफ्ट" : ""} से`)
    .replace(/^(\S+) per unit, about (\S+) a visit$/, "$1 प्रति यूनिट, लगभग $2 एक बार का")
    .replace(/^(\S+) per syringe$/, "$1 प्रति सिरिंज");
}

export function priceHi(label: string): string {
  if (label === "free") return "muft";
  const from = label.match(/^from (.+)$/);
  return from ? `${from[1]} se shuru` : label;
}
