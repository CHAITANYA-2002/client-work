/**
 * Understanding layer. Pure functions: text in, structured facts out.
 * Word-boundary matching throughout, so "month" is never Monday and
 * "give" is never an IV drip.
 */
import type { Ask, Faq, Lang, Provider, Range, Service, Wall } from "../core/types";
import { addDays, dow, isValidDate } from "../core/time";

/* ---------------- text preparation ---------------- */

const L = "[\\p{L}\\p{M}]";
/** Whole Hindi words only: कल inside निकल is not "tomorrow". Longest forms first. */
const WORDS: [string, string][] = [
  ["परसों|परसो", "parso"], ["आज", "aaj"], ["कल", "kal"], ["बजे|बजकर", "baje"], ["सुबह|सवेरे", "subah"], ["दोपहर", "dopahar"], ["शाम", "shaam"], ["रात", "raat"],
  ["साढ़े|साढे", "sadhe"], ["कितना|कितने|कितनी", "kitna"], ["चाहिए|चाहिये", "chahiye"], ["हाँ|हां|हा", "haan"], ["जी", "ji"], ["नहीं|नही|ना|न", "nahi"], ["मत", "mat"],
  ["अपॉइंटमेंट|अपॉइन्टमेंट|अपॉइंटमेन्ट|अपॉइन्टमेन्ट|अपाइंटमेंट|अपोइंटमेंट", "appointment"], ["बुकिंग", "booking"], ["बुक", "book"], ["कैंसिल|कैंसल|केंसल|रद्द", "cancel"],
  ["रीशेड्यूल|रिशेड्यूल", "reschedule"], ["शिफ्ट", "shift"], ["बदलना|बदलनी|बदलो|बदल|बदलवाना|चेंज", "badal"], ["कन्फर्म|कंफर्म|पक्का", "confirm"], ["वेटलिस्ट|वेटिंग लिस्ट", "waitlist"],
  ["कहाँ|कहां|किधर", "kahan"], ["कब", "kab"], ["कौन", "kaun"], ["क्या", "kya"], ["डॉक्टर|डाक्टर|डॉ", "doctor"], ["दिखाना|दिखानी|दिखाने", "dikhana"], ["मिलना|मिलने", "milna"],
  ["दर्द", "dard"], ["खर्च|खर्चा|कीमत|फीस|दाम|रेट|चार्ज|पैसे|पैसा|लगेगा|लगेंगे", "price"], ["महँगा|महंगा|महँगे|महंगे|सस्ता", "mehnga"], ["सेवाएँ|सेवाएं|सेवा|सर्विस", "services"],
  ["समय|टाइम|वक्त|वक़्त", "time"], ["दिन", "din"], ["दूसरा|दूसरी", "dusra"], ["दूसरे", "dusre"], ["और", "aur"], ["पहला|पहली", "pehla"], ["नमस्ते|नमस्कार|राम राम", "namaste"],
  ["धन्यवाद|शुक्रिया|थैंक यू|थैंक्यू", "dhanyavaad"], ["ठीक|ओके|सही", "theek"], ["कर दो|कर दीजिए|कर दीजिये|कर दें", "kar do"], ["रहने दो|रहने दीजिए|छोड़ो|छोड़िए", "rehne do"],
  ["समझ", "samajh"], ["किसी से बात|इंसान से बात|आदमी से बात|स्टाफ से बात", "kisi se baat"], ["मैनेजर", "manager"], ["देर|लेट", "late ho"], ["पता", "address"], ["पार्किंग", "parking"],
  ["खुला|खुले|खुलता|खुलेगा|टाइमिंग", "timing"], ["बंद", "closed"], ["बीमा|इंश्योरेंस", "insurance"], ["यूपीआई|पेमेंट", "upi"], ["सुरक्षित|सेफ", "safe"], ["कितनी बार|कितने सेशन|सेशन|सिटिंग", "sessions"],
  ["सोमवार|सोम", "monday"], ["मंगलवार|मंगल", "tuesday"], ["बुधवार|बुध", "wednesday"], ["गुरुवार|गुरूवार|बृहस्पतिवार|गुरु|वीरवार", "thursday"], ["शुक्रवार|शुक्र", "friday"], ["शनिवार|शनि", "saturday"], ["रविवार|रवि|इतवार", "sunday"],
  ["जनवरी", "january"], ["फरवरी|फ़रवरी", "february"], ["मार्च", "march"], ["अप्रैल", "april"], ["मई", "may"], ["जून", "june"], ["जुलाई", "july"], ["अगस्त", "august"], ["सितंबर|सितम्बर", "september"], ["अक्टूबर|अक्तूबर", "october"], ["नवंबर|नवम्बर", "november"], ["दिसंबर|दिसम्बर", "december"],
  ["तारीख", "tareekh"], ["को", "ko"], ["गर्भवती|प्रेग्नेंट|प्रेगनेंट", "pregnant"], ["दवाई|दवा", "dawai"], ["शुगर|डायबिटीज", "diabetes"], ["एलर्जी", "allergy"],
  ["सांस नहीं|साँस नहीं|सांस में तकलीफ|साँस में तकलीफ़", "saans nahi"], ["बेहोश", "behosh"], ["बहुत खून|खून बंद नहीं|खून नहीं रुक", "bahut khoon"], ["सूज गया|सूज गई|सूज गयी|सूज रहा|सूजन", "sooj"], ["चेहरा|चेहरे|मुँह|मुंह", "chehra"], ["होंठ|होठ", "honth"], ["आँख|आंख", "aankh"], ["गला|गले", "gala"], ["जीभ", "jeebh"],
  ["मुहासे|मुँहासे|मुंहासे|मुहाँसे|मुँहासों|मुंहासों|पिंपल|पिम्पल|पिंपल्स|कील", "pimples"], ["बाल झड़|बाल झड़ना|बाल झड़ने|बाल झड़ रहे|बाल गिर", "hair fall"], ["गंजा|गंजापन", "baldness"], ["अनचाहे बाल", "laser"], ["बाल", "baal"],
  ["दाग-धब्बे|दाग धब्बे|दाग-धब्बों|धब्बे|धब्बों|झाइयाँ|झाइयां|झाई|दाग", "pigmentation"], ["खुजली|रैश|दाद", "rash"], ["झुर्रियाँ|झुर्रियां|झुर्री|लकीरें", "wrinkles"], ["चमक|निखार", "glow"], ["फेशियल", "facial"], ["लेजर|लेज़र", "laser"], ["पीआरपी", "prp"], ["ट्रांसप्लांट", "transplant"], ["फिलर", "filler"], ["पील", "peel"], ["बोटॉक्स|बोटोक्स", "botox"], ["विटामिन ड्रिप|ड्रिप", "drip"], ["निशान", "scars"],
  ["दाँत में दर्द|दांत में दर्द|दाँत दर्द|दांत दर्द", "toothache"], ["पीले दाँत|पीले दांत|दाँत चमकाना|दांत चमकाना", "whitening"], ["टेढ़े दाँत|टेढ़े दांत|टेढे दांत", "braces"], ["नकली दाँत|नकली दांत|इम्प्लांट", "implant"], ["कीड़ा|कीडा|कैविटी", "cavity"], ["रूट कैनाल|आरसीटी", "root canal"], ["सफाई|सफ़ाई", "safai"], ["कैप", "cap"], ["जाँच|जांच|चेकअप", "checkup"],
  ["बच्चे|बच्चा|बच्ची|बेटा|बेटी", "child"], ["कंसल्टेशन|सलाह", "consultation"],
];
// phrases of several words must be seen before their single words are rewritten
const PHRASES_FIRST: [string, string][] = WORDS.flatMap(([w, to]) => w.split("|").map((x): [string, string] => [x, to])).sort((a, b) => b[0].split(" ").length - a[0].split(" ").length || b[0].length - a[0].length);
const DEVANAGARI: [RegExp, string][] = PHRASES_FIRST.map(([w, to]) => [new RegExp(`(?<!${L})(?:${w})(?!${L})`, "gu"), ` ${to} `]);

/** Spoken numbers, only where a time follows. */
const NUM_DV: Record<string, number> = { एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5, छह: 6, छः: 6, छे: 6, सात: 7, आठ: 8, नौ: 9, दस: 10, ग्यारह: 11, बारह: 12 };
const SPOKEN = new RegExp(`(?<!${L})(${Object.keys(NUM_DV).join("|")})(?=\\s+(?:बजे|बजकर))`, "gu");

const DEV_DIGITS = "०१२३४५६७८९";

export function normalise(text: string): string {
  let t = text.normalize("NFC").toLowerCase().replace(/[’‘`]/g, "'").replace(/[“”]/g, '"');
  t = t.replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));
  t = t.replace(SPOKEN, (w) => String(NUM_DV[w]));
  for (const [re, to] of DEVANAGARI) t = t.replace(re, to);
  return t.replace(/\s+/g, " ").trim();
}

const HI_MARKERS =
  /\b(hai|hain|kya|kyu|kyun|kaise|kitna|kitne|kitni|chahiye|chaiye|mujhe|muje|nahi|nahin|nhi|haan|baje|karna|karwana|karva|karwani|krna|kar do|kardo|theek|thik|abhi|subah|shaam|dopahar|parso|namaste|kal|aaj|mera|meri|aap|aapka|bhai|kahan|kaha|kab|lena|milega|hoga|dikhana|batao|bataiye|acha|accha|hoon|hun|raha|rahi|karo|karu|kare|batati|batata|sakte|sakti|sakta|liye|kuch|aur|ka|ki|ko|ke|mein|bahut|toh|ji)\b/;

export function detectLang(text: string, prev: Lang): Lang {
  if (/[ऀ-ॿ]/.test(text)) return "dv";
  const low = normalise(text);
  if (HI_MARKERS.test(low)) return prev === "dv" && low.split(" ").length <= 2 ? "dv" : "hi";
  // very short replies ("ok", "5551234", a name) keep the current language
  const words = low.split(" ").filter((w) => /[a-z]{2,}/.test(w));
  if (words.length >= 4) return "en";
  return prev;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function hasWord(low: string, phrase: string): boolean {
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(phrase)}($|[^\\p{L}\\p{N}])`, "u").test(low);
}

/* ---------------- entities ---------------- */

/** Every way a treatment may be named, in the same form the message was normalised to. */
function namesOf(s: Service): string[] {
  return [s.name.toLowerCase(), ...(s.dv ? [normalise(s.dv.name), normalise(s.name)] : []), ...s.aliases].filter((x) => x.length > 1);
}

export function findService(low: string, services: Service[]): Service | undefined {
  let best: { s: Service; len: number } | undefined;
  for (const s of services) {
    if (!s.active) continue;
    for (const a of namesOf(s)) {
      // "doctor" or "consultation" only decides when nothing more specific was named
      const weight = s.id === "consult" ? a.length / 100 : a.length;
      if (hasWord(low, a) && (!best || weight > best.len)) best = { s, len: weight };
    }
  }
  return best?.s;
}

export function findProvider(low: string, providers: Provider[]): Provider | undefined {
  const m = low.match(/\b(?:with|dr\.?|doctor|by|see|ke saath|prefer)\s+(?:dr\.?\s+)?([a-z]{3,})/g);
  if (!m) return undefined;
  return providers.find(
    (p) =>
      p.active &&
      p.name
        .toLowerCase()
        .replace(/[.,]/g, "")
        .split(/\s+/)
        .filter((w) => w.length > 3 && !["sister", "doctor"].includes(w))
        .some((w) => m.some((x) => hasWord(x, w)))
  );
}

/** "card" also answers "cards", and the other way round. */
function hasTerm(low: string, term: string): boolean {
  if (hasWord(low, term)) return true;
  if (term.length < 4 || term.includes(" ")) return false;
  return hasWord(low, term.endsWith("s") ? term.slice(0, -1) : `${term}s`);
}

export function findFaq(low: string, faqs: Faq[]): Faq | undefined {
  let best: { f: Faq; score: number } | undefined;
  for (const f of faqs) {
    const score = f.keywords.filter((k) => k && hasTerm(low, k.toLowerCase())).reduce((s, k) => s + k.length, 0);
    // on a tie the newer answer wins, so what the clinic teaches beats the built-in one
    if (score > 0 && (!best || score >= best.score)) best = { f, score };
  }
  return best?.f;
}

export const CODE_RE = /\b([A-Z]{3}-[A-Z0-9]{4,6})\b/i;

/** What we accept as a person's name anywhere a stranger can type one. */
export const NAME_OK = /^[\p{L}][\p{L}\p{M}'.\- ]{1,58}$/u;

export function findCode(text: string): string | undefined {
  const exact = text.match(CODE_RE)?.[1];
  if (exact) return exact.toUpperCase();
  // typed without the hyphen: needs a digit, so ordinary words never qualify
  const loose = text.match(/\b([A-Z]{3}) ?((?=[A-Z0-9]*\d)[A-Z0-9]{6})\b/i);
  return loose ? `${loose[1]}-${loose[2]}`.toUpperCase() : undefined;
}

export interface ContactResult {
  value?: string;
  /** looked like an attempt but is not usable */
  invalid?: boolean;
}

export function findContact(text: string, ask: Ask | null): ContactResult {
  const email = text.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/);
  if (email) return { value: email[0].toLowerCase() };
  if (text.includes("@") && ask === "contact") return { invalid: true };
  const noDates = text.replace(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/g, " | ");
  const phone = noDates.match(/\+?\d[\d\s().-]{5,}\d/);
  if (phone) {
    const digits = phone[0].replace(/\D/g, "");
    if (digits.length >= 10 && digits.length <= 13) return { value: formatPhone(phone[0]) };
    if (ask === "contact" || ask === "handoff_contact") return { invalid: true };
  }
  if (ask === "contact" && /\d/.test(text) && !/\b(am|pm|baje)\b/i.test(text)) return { invalid: true };
  return {};
}

export function formatPhone(raw: string): string {
  const plus = raw.trim().startsWith("+") ? "+" : "";
  return plus + raw.replace(/\D/g, "");
}

/** Last ten digits, the key we match patients on. */
export function phoneKey(raw: string): string {
  return raw.replace(/\D/g, "").slice(-10);
}

const NAME_STOP = new Set(
  "हाँ हां जी नहीं नही ठीक कल आज बुक अपॉइंटमेंट धन्यवाद दाम समय yes no ok okay sure thanks thank hi hello hey please book cancel appointment tomorrow today what when where why how price cost interested looking not just here fine good great done later maybe confirm change stop help menu treatments treatment time date the a an haan nahi ji theek kal aaj kya hai chahiye mujhe kitna going running trying calling writing sorry unable free available back new pregnant afraid scared worried allergic unhappy happy late number who are you instead working flexible first my it's its can could would do don't does will one".split(" ")
);

export function findName(text: string, ask: Ask | null): string | undefined {
  const t = text.trim().replace(/[.!,]+$/, "");
  const explicit = t.match(
    /(?:my (?:full |first |last )?name(?: is|'s)|name is|call me|mera naam|naam|मेरा नाम|नाम)\s+([\p{L}][\p{L}\p{M}'.-]*(?:\s+[\p{L}][\p{L}\p{M}'.-]*){0,2})/iu
  ) ?? t.match(/\b(?:[Ii]'m|[Ii] am|[Tt]his is)\s+(\p{Lu}[\p{L}\p{M}'.-]+(?:\s+\p{Lu}[\p{L}\p{M}'.-]+){0,2})/u);
  if (explicit) {
    const words = explicit[1].split(/\s+/).filter((w) => !/^(hai|and|for|here|at|on|from|है|हैं|हूँ|और|को)$/i.test(w));
    const cut = words.slice(0, 2);
    if (cut.length && !NAME_STOP.has(cut[0].toLowerCase())) return titleCase(cut.join(" "));
  }
  if (ask !== "name") return undefined;
  if (!/^[\p{L}][\p{L}\p{M}'.-]*(\s+[\p{L}][\p{L}\p{M}'.-]*){0,4}$/u.test(t) || t.length > 58) return undefined;
  if (t.split(/\s+/).some((w) => NAME_STOP.has(w.toLowerCase()))) return undefined;
  return titleCase(t);
}

export function titleCase(s: string): string {
  return s
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

/* ---------------- dates ---------------- */

const WEEKDAYS: [RegExp, number][] = [
  [/\b(sunday|ravivar|itwar)\b/, 0],
  [/\b(monday|mon|somvar|somwar)\b/, 1],
  [/\b(tuesday|tues|tue|mangalvar|mangalwar)\b/, 2],
  [/\b(wednesday|weds|budhvar|budhwar)\b/, 3],
  [/\b(thursday|thurs|thur|thu|guruvar|guruwar)\b/, 4],
  [/\b(friday|fri|shukravar|shukrawar)\b/, 5],
  [/\b(saturday|shanivar|shaniwar)\b/, 6],
  // short forms that are also ordinary words need a lead-in
  [/\b(?:on|this|next|for)\s+sun\b/, 0],
  [/\b(?:on|this|next|for)\s+wed\b/, 3],
  [/\b(?:on|this|next|for)\s+sat\b/, 6],
];

const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";
const MONTH_FULL =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";

function monthIndex(name: string): number {
  return MONTHS.split("|").indexOf(name.slice(0, 3)) + 1;
}

function build(year: number, month: number, day: number, today: string): string | undefined {
  const mk = (y: number) => `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const d = mk(year);
  if (!isValidDate(d)) return undefined;
  return d < today ? mk(year + 1) : d;
}

export interface DateResult {
  date?: string;
  earliest?: boolean;
}

export function findDate(lowRaw: string, now: Wall, locale: string, ask: Ask | null): DateResult {
  // "can't do today, tomorrow?" rules today out rather than choosing it
  const low = lowRaw.replace(/\b(?:can'?t|cannot|not|won'?t)\s+(?:\w+\s+){0,2}?(?:today|tomorrow|aaj|kal|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\b|\b(?:aaj|kal) nahi\b/g, " ");
  const today = now.date;
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));

  if (/\b(day after tomorrow|parso|parson)\b/.test(low)) return { date: addDays(today, 2) };
  if (/\b(today|tonight|aaj|this (morning|afternoon|evening))\b/.test(low)) return { date: today };
  if (/\b(tomorrow|tmrw|tmr|tomorow|tommorow|kal)\b/.test(low)) return { date: addDays(today, 1) };

  const inDays = low.match(/\b(?:in|after) (\d{1,2}) days?\b|\b(\d{1,2}) din (?:baad|ke baad)\b/);
  if (inDays) return { date: addDays(today, Number(inDays[1] ?? inDays[2])) };

  const dm = low.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?(${MONTH_FULL})\\b`));
  if (dm) return { date: build(year, monthIndex(dm[2]), Number(dm[1]), today) };
  const md = low.match(new RegExp(`\\b(${MONTH_FULL})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`));
  if (md) return { date: build(year, monthIndex(md[1]), Number(md[2]), today) };

  const iso = low.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (iso && isValidDate(iso[1])) return { date: iso[1] };

  const slash = low.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-]\d{2,4})?\b/);
  const isAmount = slash && new RegExp(`${slash[0]}\\s*(sessions?|days?|weeks?|months?|units?|times?|hours?|hrs?|mins?|minutes?|people|persons?|din|hafte)\\b`).test(low);
  if (slash && slash[0] !== "24/7" && !isAmount) {
    const [a, b] = [Number(slash[1]), Number(slash[2])];
    const [m, d] = locale === "en-US" ? [a, b] : [b, a];
    return { date: build(year, m, d, today) };
  }

  if (/\bnext week\b/.test(low) && !WEEKDAYS.some(([re]) => re.test(low))) {
    return { date: addDays(today, ((1 - dow(today) + 7) % 7) || 7) };
  }
  if (/\bweekend\b/.test(low)) {
    const ahead = (6 - dow(today) + 7) % 7;
    return { date: addDays(today, ahead) };
  }
  for (const [re, target] of WEEKDAYS) {
    if (!re.test(low)) continue;
    let ahead = (target - dow(today) + 7) % 7 || 7;
    // "next Friday" means the one in the following calendar week
    if (/\bnext\b/.test(low) && ahead < 7 && target !== 0 && target > dow(today)) ahead += 7;
    return { date: addDays(today, ahead) };
  }

  const ord = low.match(/\b(?:the )?(\d{1,2})(?:st|nd|rd|th)\b|\b(\d{1,2}) (?:ko|tareekh|tarikh)\b/);
  const bare = ask === "date" ? low.match(/^\s*(\d{1,2})\s*$/) : null;
  const dayNum = Number(ord?.[1] ?? ord?.[2] ?? bare?.[1] ?? 0);
  if (dayNum >= 1 && dayNum <= 31) {
    for (let i = 0; i < 3; i++) {
      const m0 = month - 1 + i;
      const d = `${year + Math.floor(m0 / 12)}-${String((m0 % 12) + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
      if (isValidDate(d) && d >= today) return { date: d };
    }
  }

  if (/\b(asap|as soon as possible|earliest|soonest|first available|next available|jaldi|sabse pehle)\b/.test(low)) {
    return { earliest: true };
  }
  return {};
}

/* ---------------- times ---------------- */

export interface TimeResult {
  min?: number;
  /** no am/pm given: caller picks the one inside opening hours */
  ambiguous?: boolean;
  window?: Range;
}

export function findTime(lowRaw: string, ask: Ask | null): TimeResult {
  const low = lowRaw.replace(/[$₹]\s?\d[\d,.]*/g, " ").replace(/\b([ap])\.m\.?/g, "$1m");
  const am = /\b(morning|subah)\b/.test(low);
  const pm = /\b(afternoon|evening|dopahar|shaam|sham|tonight|raat)\b/.test(low);

  const toMin = (h: number, m: number, ap?: string): TimeResult => {
    if (h > 23 || m > 59) return {};
    if (ap) return h >= 1 && h <= 12 ? { min: ((h % 12) + (ap === "pm" ? 12 : 0)) * 60 + m } : {};
    if (h > 12 || h === 0) return { min: h * 60 + m };
    if (am) return { min: (h % 12) * 60 + m };
    if (pm) return { min: ((h % 12) + 12) * 60 + m };
    return { min: h * 60 + m, ambiguous: true };
  };

  const bound = low.match(/\b(after|before|by)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b(?!\s*(days?|weeks?|din|st|nd|rd|th))/);
  if (bound) {
    const t = toMin(Number(bound[2]), Number(bound[3] ?? 0), bound[4]);
    if (t.min !== undefined) {
      const at = t.ambiguous && t.min < 8 * 60 ? t.min + 720 : t.min;
      return { window: bound[1] === "after" ? [at, 1440] : [0, at] };
    }
  }

  const half = low.match(/\b(?:half past|sadhe|saadhe|saade)\s+(\d{1,2})\b/);
  if (half) return toMin(Number(half[1]), 30);

  const hm = low.match(/\b(\d{1,2})[:.](\d{2})\s*(am|pm)?\b/);
  if (hm) return toMin(Number(hm[1]), Number(hm[2]), hm[3]);
  const h = low.match(/\b(\d{1,2})\s*(am|pm)\b/);
  if (h) return toMin(Number(h[1]), 0, h[2]);
  const oclock = low.match(/\b(\d{1,2})\s*(?:baje|bje|o'?clock)\b/);
  if (oclock) return toMin(Number(oclock[1]), 0);
  const at = low.match(/\bat (\d{1,2})\b(?![\d/:-]|\s*(?:st|nd|rd|th|%))/);
  if (at) return toMin(Number(at[1]), 0);
  if (ask === "time") {
    const bare = low.match(/^\s*(\d{1,2})(?:\s+(\d{2}))?\s*$/);
    if (bare) return toMin(Number(bare[1]), Number(bare[2] ?? 0));
  }
  if (/\b(noon|midday)\b/.test(low)) return { min: 720 };
  if (am) return { window: [0, 720] };
  if (/\b(afternoon|dopahar|after lunch)\b/.test(low)) return { window: [720, 1020] };
  if (/\b(evening|shaam|sham|after work|tonight)\b/.test(low)) return { window: [1020, 1440] };
  return {};
}

/* ---------------- intents ---------------- */

export type Intent =
  | "stop" | "start" | "emergency" | "medical" | "complaint" | "human" | "bot" | "cancel" | "reschedule"
  | "when" | "late" | "waitlist" | "book" | "price" | "menu" | "duration" | "downtime" | "hours"
  | "objPrice" | "objThink" | "unsure" | "greet" | "thanks" | "change" | "more" | "affirm" | "deny" | "confirmWord";

const RULES: [Intent, RegExp][] = [
  ["stop", /^(stop|stop all|unsubscribe|end|quit|mat bhejo|message band karo)[.! ]*$/],
  ["start", /^(start|unstop|subscribe)[.! ]*$/],
  [
    "emergency",
    /can'?t breathe|cannot breathe|(trouble|difficulty) breathing|chest pain|unconscious|fainted|anaphyla|bleeding (a lot|heavily|badly|won'?t stop|and)|won'?t stop bleeding|severe (swelling|bleeding|pain|reaction|allerg)|(skin|lips?|face|nose|area)\b.{0,25}\b(turn(ed|ing)?|went|gone|going|is|are|looks?)\b.{0,15}\b(white|blue|black|grey|gray|purple)\b|blanch(ed|ing)|vision (loss|is blurr|blurr)|lost (my )?vision|can'?t see (out of|from|with|anything|properly|clearly)|swell(ing|ed|en)?.{0,25}(throat|tongue|eye)|(throat|tongue|eye)s?.{0,20}swell|swollen (face|throat|tongue|eye)|face is (very |really )?swollen|knocked out|suicid|saans nahi|behosh|(chehra|face|honth|aankh|gala|jeebh).{0,24}\bs(oo|u)j|bahut khoon|khoon (nahi|band)/,
  ],
  [
    "medical",
    /\b(pregnan\w*|breast ?feeding|nursing mother|diabet\w*|blood thinner\w*|warfarin|aspirin|accutane|isotretinoin|epilep\w*|heart (condition|problem|patient)|pacemaker|autoimmune|lupus|keloid\w*|allergic to|medication|medicines?|antibiotic\w*|chemo\w*|hiv|hepatitis|dawai|garbhvati|sugar ki bimari)\b/,
  ],
  ["complaint", /\b(complain\w*|unhappy|not happy|botched|ruined|rude|disappointed|want (a |my )?(refund|money back)|give me (a |my )?(refund|money back)|(terrible|worst|horrible|awful|bekaar|bekar|ghatiya) (service|experience|staff|clinic|visit|doctor|treatment|place|result)|(service|experience|staff|clinic|visit|doctor|result)\w* (was|is|were|bahut) (so |very |really )?(terrible|worst|horrible|awful|bekaar|bekar|ghatiya|bad))\b/],
  [
    "human",
    /\b(human|real person|actual person|receptionist|manager|talk to (a |the )?(person|someone|staff|team|doctor|human)|speak (to|with) (a |the )?(person|someone|staff|team|doctor|human)|call me back|call back|callback|someone call me|insaan|kisi se baat|staff se baat)\b|^call me[.! ]*$/,
  ],
  ["bot", /\b(are you (a |an )?(bot|robot|real|human|ai|machine|computer)|is this (a |an )?(bot|robot|ai)|am i talking to (a |an )?(bot|robot|ai|human|person))\b/],
  ["late", /\b(running (a (bit|little) )?late|be (a (bit|little) )?late|(bit|little) late|am late|i'm late|(running|be|am|i'm|reach\w*) (about |around )?\d{1,2} ?(min\w*|mins?) late|late ho|der ho|stuck in traffic|traffic me)\b/],
  ["reschedule", /\b(re-?schedul\w*|postpone|prepone|(move|change|shift) (my|the|mera|meri) (appointment|appt|booking|visit|slot|time)|(appointment|booking|time|visit) (change|badal|aage|shift)|(mera|meri|my) .{0,14}(booking|appointment|time).{0,12}(change|badal|shift)|come (in )?(later|earlier)|(an?|one|two|half an?|\d+) (hours?|hrs?|minutes?|mins?) (later|earlier))\b/],
  ["cancel", /\b(cancel(?! ?(lation)? policy)\w{0,4}|call off|can'?t make it|cannot make it|won'?t be able to (come|make)|nahi aa (paunga|paungi|sakta|sakti|payenge))\b/],
  ["when", /\b(when('s| is) (my|mera)|what time is my|my (next |upcoming )?(appointment|appt|booking|visit)( details)?|mera appointment|meri booking|appointment kab)\b/],
  ["waitlist", /\b(wait ?list|waiting list|if (anything|something|a slot) opens|notify me (if|when)|let me know if (anything|something|a (slot|spot|time|place)|one|any).{0,20}(opens?|free|comes up|cancel\w*|available))\b/],
  ["book", /\b(book(ing)?|appointment|appt|schedule|reserve|come in|get in|fit me in|sign me up|availab\w*|openings?|slots?|when can i|dikhana|milna|appointment chahiye)\b/],
  ["price", /\b(price|prices|pricing|cost|costs|how much|rate|rates|fee|fees|charge|charges|kitna|kitne ka|kitne me|kitne ki|paisa|paise|rupaye)\b/],
  ["menu", /\b(menu|services|treatments|what (do|else do|all do) you (offer|do|have)|what treatments|kya kya|kaun kaun)\b/],
  ["duration", /\b(how long (does|will|is) (it|the|a|an)?.{0,25}(take|appointment|session|visit)|how long.{0,20}take|kitna time|kitni der)\b/],
  ["downtime", /\b(down ?time|recovery|recover|back to work|heal|healing|after ?care)\b/],
  ["hours", /\b(hours|timing|timings|what time do you (open|close)|are you open|you open|open on|open today|open tomorrow|close at|closed|kab khul\w*|kab tak|khula|khule)\b/],
  ["objPrice", /\b(too expensive|expensive|too much|pricey|can'?t afford|cannot afford|out of my budget|over budget|cheaper|mehnga|mahanga|mehenga|sasta|budget)\b/],
  ["objThink", /\b(think about it|just looking|just browsing|undecided|get back to you|do (some|my) research|soch ke|sochta|sochti|baad me batata|baad me batati)\b/],
  ["unsure", /\b(not sure|don'?t know|help me (decide|choose)|recommend|suggest|what should i|which (one|treatment) (is|should)|samajh nahi|kya karwana chahiye)\b/],
  ["change", /\b(change|edit|different|wrong|not right|badal\w*|galat)\b/],
  ["more", /\b(other times?|more times?|other slots?|anything else|any other|show more|aur time|dusra time|other days?|another day|another time|dusre din)\b/],
  ["thanks", /\b(thanks?|thank you|thx|that'?s all|nothing else|all good|bye|goodbye|dhanyavaad|dhanyawad|shukriya|bas itna)\b/],
  ["greet", /^(hi+|hello+|hey+|hiya|good (morning|afternoon|evening)|namaste|namaskar|hola|yo)\b/],
  ["confirmWord", /^(c|confirm|confirmed|1)[.! ]*$/],
];

const AFFIRM =
  /\b(yes|yep|yeah|yup|ya|sure|ok|okay|k|sounds good|looks good|definitely|absolutely|let'?s do it|go ahead|book it|lock it( in)?|hold it|confirm(ed)?|that works|works for me|that'?s right|correct|perfect|great|do it|of course|please do|haan|han|haa|ji|theek|thik|sahi|done|kar do|kardo|pakka|chalega)\b|👍|✅/;
const DENY =
  /\b(no|nope|nah|not now|not today|not really|don'?t|do not|can'?t|cannot|won'?t|maybe later|not today|another time|i'?ll pass|pass|nahi|nahin|nhi|mat|rehne do|abhi nahi)\b|^later\b|👎/;

/** Friendly phrases that contain a "no" but mean yes. */
const NOT_DENY = /\b(no problem|no worries|no issues?|can'?t wait|cannot wait|don'?t worry|koi baat nahi|why not)\b/g;
export const KEEP_IT = /\b(don'?t|do not|not|never|no need to|mat|nahi)\b.{0,14}\bcancel|\bcancel\b.{0,8}\b(mat|nahi|na)\b/;

export function intentsOf(low: string): Set<Intent> {
  const out = new Set<Intent>(RULES.filter(([, re]) => re.test(low)).map(([i]) => i));
  if (KEEP_IT.test(low)) out.delete("cancel");
  const deny = DENY.test(low.replace(NOT_DENY, " "));
  if (deny) out.add("deny");
  if ((AFFIRM.test(low) || /\bno (problem|worries)\b/.test(low)) && !deny && !out.has("unsure") && low.split(" ").length <= 8) out.add("affirm");
  if (out.has("bot")) out.delete("human");
  return out;
}

/** "Friday instead" or a treatment is not somebody's name. */
function cleanName(
  name: string | undefined,
  ask: Ask | null,
  low: string,
  ctx: { services: Service[]; now: Wall; locale: string }
): string | undefined {
  if (!name || ask !== "name") return name;
  const said = name.toLowerCase();
  if (low !== said) return name;
  if (findService(low, ctx.services) || findDate(low, ctx.now, ctx.locale, null).date || findTime(low, null).min !== undefined) return undefined;
  return name;
}

export interface Parsed {
  low: string;
  lang: Lang;
  intents: Set<Intent>;
  service?: Service;
  provider?: Provider;
  faq?: Faq;
  date: DateResult;
  time: TimeResult;
  name?: string;
  contact: ContactResult;
  code?: string;
  isQuestion: boolean;
}

export function parse(
  text: string,
  ctx: { services: Service[]; providers: Provider[]; faqs: Faq[]; now: Wall; locale: string; hinglish: boolean },
  ask: Ask | null,
  prevLang: Lang
): Parsed {
  const low = normalise(text);
  const latin = text.replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));
  const code = findCode(latin);
  const contact = findContact(latin, ask);
  // numbers inside a phone, email or booking code are not dates or times
  let clean = low;
  if (contact.value) clean = clean.replace(/[\w.+-]+@[\w.-]+/g, " ").replace(/\+?\d[\d\s().-]{7,}\d/g, " ");
  if (code) clean = clean.replace(code.toLowerCase(), " ");
  return {
    low,
    lang: ctx.hinglish ? detectLang(text, prevLang) : "en",
    intents: intentsOf(low),
    service: findService(low, ctx.services),
    provider: findProvider(low, ctx.providers),
    faq: findFaq(low, ctx.faqs),
    date: ask === "contact" && contact.invalid ? {} : findDate(clean, ctx.now, ctx.locale, ask),
    time: ask === "contact" && contact.invalid ? {} : findTime(clean, ask),
    name: cleanName(findName(text, ask), ask, low, ctx),
    contact,
    code,
    isQuestion: /\?\s*$/.test(text) || /^(what|when|where|why|how|who|which|is|are|do|does|can|could|kya|kab|kahan|kaise|kaun)\b/.test(low),
  };
}
