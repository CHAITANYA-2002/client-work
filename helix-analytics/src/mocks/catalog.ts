// ─────────────────────────────────────────────────────────────────────────
// Helix demo catalog + deterministic helpers.
//
// This file defines the neutral developer-API product catalog that the whole
// demo is built on, plus a seeded PRNG and date helpers so every page renders
// the *same* coherent data on every load. No backend, no randomness drift.
// ─────────────────────────────────────────────────────────────────────────

export type Currency = 'usd' | 'inr';

export const USD_TO_INR = 83;

// ─── Deterministic PRNG (mulberry32) ────────────────────────────────────
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(rng: () => number, arr: T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function intBetween(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

// ─── Date helpers (relative to "now" so the demo always feels current) ───
export const NOW = new Date();

export function daysAgo(n: number): Date {
  return new Date(NOW.getTime() - n * 86400000);
}
export function daysFromNow(n: number): Date {
  return new Date(NOW.getTime() + n * 86400000);
}
export function iso(d: Date): string {
  return d.toISOString();
}
export function ymd(d: Date): string {
  return d.toISOString().split('T')[0];
}

// ─── Product catalog (neutral developer-API SaaS) ───────────────────────
export interface HelixProduct {
  id: string;          // stripe-style product id
  name: string;
  category: string;
  monthlyUsdCents: number; // monthly list price in USD cents
  blurb: string;
}

export const PRODUCTS: HelixProduct[] = [
  { id: 'prod_forecast',   name: 'Forecast API',    category: 'Predictive', monthlyUsdCents: 14900, blurb: 'Time-series forecasting & anomaly detection.' },
  { id: 'prod_enrich',     name: 'Enrichment API',  category: 'Data',       monthlyUsdCents: 9900,  blurb: 'Company & person data enrichment.' },
  { id: 'prod_geocode',    name: 'Geocoding API',   category: 'Location',   monthlyUsdCents: 4900,  blurb: 'Forward & reverse geocoding at scale.' },
  { id: 'prod_sentiment',  name: 'Sentiment API',   category: 'NLP',        monthlyUsdCents: 7900,  blurb: 'Text sentiment & intent classification.' },
  { id: 'prod_docai',      name: 'Document AI',     category: 'Vision',     monthlyUsdCents: 19900, blurb: 'OCR, parsing & structured extraction.' },
  { id: 'prod_vision',     name: 'Vision API',      category: 'Vision',     monthlyUsdCents: 24900, blurb: 'Image labelling, moderation & detection.' },
  { id: 'prod_translate',  name: 'Translation API', category: 'NLP',        monthlyUsdCents: 3900,  blurb: 'Neural translation, 90+ languages.' },
  { id: 'prod_stream',     name: 'Stream API',      category: 'Realtime',   monthlyUsdCents: 12900, blurb: 'Realtime event ingestion & webhooks.' },
];

export function productByName(name: string): HelixProduct | undefined {
  return PRODUCTS.find((p) => p.name === name);
}

// Convert a USD-cents list price to the contact's home currency smallest unit.
export function priceIn(currency: Currency, usdCents: number): number {
  return currency === 'inr' ? usdCents * USD_TO_INR : usdCents;
}

// ─── Demo team (reps / operators / dashboard users) ─────────────────────
export interface DemoUser {
  id: number;
  name: string;
  email: string;
  role: 'super_admin' | 'customer_support' | 'sales_lite';
}

export const DEMO_USERS: DemoUser[] = [
  { id: 1, name: 'Demo Admin',   email: 'admin@helixapi.com',  role: 'super_admin' },
  { id: 2, name: 'Alex Rivera',  email: 'alex@helixapi.com',   role: 'customer_support' },
  { id: 3, name: 'Priya Shah',   email: 'priya@helixapi.com',  role: 'customer_support' },
  { id: 4, name: 'Sam Okafor',   email: 'sam@helixapi.com',    role: 'sales_lite' },
];

export const REP_NAMES = ['Alex Rivera', 'Priya Shah'];

// ─── People pool for contacts (name, country, home currency) ────────────
export interface Person {
  name: string;
  country: string;
  currency: Currency;
  company: string;
}

export const PEOPLE: Person[] = [
  { name: 'Olivia Hartmann', country: 'US', currency: 'usd', company: 'Starlit Apps' },
  { name: 'Rohan Mehta', country: 'IN', currency: 'inr', company: 'Matchly' },
  { name: 'Camille Dubois', country: 'FR', currency: 'usd', company: 'Astrolune' },
  { name: 'Daniel Osei', country: 'GH', currency: 'usd', company: 'Nkrumah Digital' },
  { name: 'Gurpreet Kaur', country: 'IN', currency: 'inr', company: 'Kaur Labs' },
  { name: 'Francisco Dias', country: 'PT', currency: 'usd', company: 'Dias Studio' },
  { name: 'Anupama Das', country: 'IN', currency: 'inr', company: 'BlogWeather' },
  { name: 'Siddharth Kumar', country: 'IN', currency: 'inr', company: 'Indie Dev' },
  { name: 'Olive Ridley', country: 'IN', currency: 'inr', company: 'Ridley Media' },
  { name: 'Dmytro Ponomarchuk', country: 'UA', currency: 'usd', company: 'PonoSoft' },
  { name: 'Aarav Sharma', country: 'IN', currency: 'inr', company: 'Sharma Tech' },
  { name: 'Lucia Romano', country: 'IT', currency: 'usd', company: 'Italia Data' },
  { name: 'Wei Chen', country: 'SG', currency: 'usd', company: 'Chen Analytics' },
  { name: 'Priya Nair', country: 'IN', currency: 'inr', company: 'Nair Systems' },
  { name: 'Namit Kewat', country: 'IN', currency: 'usd', company: 'Kewat AI' },
  { name: 'Vivek Jagadale', country: 'US', currency: 'usd', company: 'Gifted Genes' },
  { name: 'Divya AN', country: 'IN', currency: 'inr', company: 'Astronaut Labs' },
  { name: 'Brittany Vonow', country: 'GB', currency: 'usd', company: 'The Daily' },
  { name: 'Jonathan Kreutzer', country: 'DE', currency: 'usd', company: 'ZeroSpace' },
  { name: 'Fernando Souza', country: 'BR', currency: 'usd', company: 'Trinity Marketing' },
  { name: 'Harman Batish', country: 'IN', currency: 'inr', company: 'Batish & Co' },
  { name: 'Sreekanth Reddy', country: 'IN', currency: 'inr', company: 'Reddy Apps' },
  { name: 'Moritz Unseld', country: 'DE', currency: 'usd', company: 'Serimon' },
  { name: 'Jing Sun', country: 'SG', currency: 'usd', company: 'Sun Verify' },
  { name: 'Emma Thompson', country: 'US', currency: 'usd', company: 'Thompson Retail' },
  { name: 'Liam Walsh', country: 'IE', currency: 'usd', company: 'Walsh Logistics' },
  { name: 'Sofia Garcia', country: 'ES', currency: 'usd', company: 'Garcia Travel' },
  { name: 'Noah Becker', country: 'DE', currency: 'usd', company: 'Becker Fintech' },
  { name: 'Ananya Iyer', country: 'IN', currency: 'inr', company: 'Iyer Health' },
  { name: 'Lucas Moreau', country: 'FR', currency: 'usd', company: 'Moreau Maps' },
  { name: 'Mia Kowalski', country: 'PL', currency: 'usd', company: 'Kowalski Media' },
  { name: 'Arjun Patel', country: 'IN', currency: 'inr', company: 'Patel Commerce' },
  { name: 'Hannah Schmidt', country: 'DE', currency: 'usd', company: 'Schmidt Docs' },
  { name: 'Diego Fernández', country: 'MX', currency: 'usd', company: 'Fernández AI' },
  { name: 'Yuki Tanaka', country: 'JP', currency: 'usd', company: 'Tanaka Vision' },
  { name: 'Isabella Rossi', country: 'IT', currency: 'usd', company: 'Rossi Realtime' },
  { name: 'Kavya Reddy', country: 'IN', currency: 'inr', company: 'Reddy NLP' },
  { name: 'Ethan Murphy', country: 'US', currency: 'usd', company: 'Murphy Stream' },
  { name: 'Zara Ahmed', country: 'AE', currency: 'usd', company: 'Ahmed Forecast' },
  { name: 'Tom Andersen', country: 'NO', currency: 'usd', company: 'Andersen Geo' },
  { name: 'Meera Joshi', country: 'IN', currency: 'inr', company: 'Joshi Translate' },
  { name: 'Oliver King', country: 'GB', currency: 'usd', company: 'King Sentiment' },
  { name: 'Chloe Martin', country: 'CA', currency: 'usd', company: 'Martin Docs' },
  { name: 'Rahul Verma', country: 'IN', currency: 'inr', company: 'Verma Enrich' },
  { name: 'Grace Lee', country: 'KR', currency: 'usd', company: 'Lee Vision' },
  { name: 'Marco Bianchi', country: 'IT', currency: 'usd', company: 'Bianchi Stream' },
  { name: 'Nisha Gupta', country: 'IN', currency: 'inr', company: 'Gupta Forecast' },
  { name: 'David Cohen', country: 'IL', currency: 'usd', company: 'Cohen Geo' },
];

export function emailFor(name: string, company: string): string {
  const first = name.split(' ')[0].toLowerCase().replace(/[^a-z]/g, '');
  const slug = company.toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${first}@${slug || 'example'}.com`;
}

export const SOURCE_SITE = 'helixapi.com';
