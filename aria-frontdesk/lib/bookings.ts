/**
 * Tiny client-side store so a booking confirmed in the live chat (/demo)
 * shows up on the owner calendar (/dashboard). In production this is the
 * clinic's real booking system; for the demo we persist to localStorage and
 * broadcast an event so any open view updates instantly.
 */
import { WEEK_DAYS, WEEK_HOURS, WEEK_CALENDAR } from "./data/dashboard";

export interface StoredBooking {
  treatmentLabel?: string;
  date?: string;
  time?: string;
  provider?: string;
  name?: string;
  contact?: string;
  code?: string;
  price?: number;
  offer?: string;
  ts: number;
}

const KEY = "aria.bookings.v1";
export const BOOKINGS_EVENT = "aria:bookings";

export function getBookings(): StoredBooking[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}

export function addBooking(b: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  const all = getBookings();
  all.push({ ...(b as Partial<StoredBooking>), ts: Date.now() } as StoredBooking);
  localStorage.setItem(KEY, JSON.stringify(all));
  window.dispatchEvent(new Event(BOOKINGS_EVENT));
}

export function clearBookings(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(BOOKINGS_EVENT));
}

/**
 * Map an agent booking (date like "Today (Wed, Jun 24)" / "Fri, Jun 27",
 * time like "5:30 PM") onto a calendar cell. Returns null if it falls
 * outside the visible Mon–Sat 9am–5pm grid — the caller still surfaces it
 * in the "new bookings" banner so nothing is ever lost.
 */
/**
 * Which hours are already taken, keyed by day-of-month — combining the
 * seeded calendar (booked appointments, not "open" slots) with bookings
 * just made in the chat. Aria uses this so it never offers a taken slot.
 */
export function takenHoursByDate(): Record<number, number[]> {
  const sets: Record<number, Set<number>> = {};
  const add = (dom: number, h: number) => {
    (sets[dom] ||= new Set<number>()).add(h);
  };
  for (const a of WEEK_CALENDAR) {
    if (a.kind !== "open") add(WEEK_DAYS[a.day].date, a.hour);
  }
  for (const b of getBookings()) {
    const p = placeBooking(b);
    if (p) add(WEEK_DAYS[p.day].date, p.hour);
  }
  const out: Record<number, number[]> = {};
  for (const k of Object.keys(sets)) out[+k] = Array.from(sets[+k]).sort((x, y) => x - y);
  return out;
}

export function placeBooking(b: StoredBooking): { day: number; hour: number } | null {
  if (!b.date || !b.time) return null;
  const nums = b.date.match(/\d{1,2}/g);
  if (!nums) return null;
  const dom = parseInt(nums[nums.length - 1], 10); // day-of-month
  const day = WEEK_DAYS.findIndex((d) => d.date === dom);
  if (day < 0) return null;
  const tm = b.time.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
  if (!tm) return null;
  let h = parseInt(tm[1], 10) % 12;
  if (/pm/i.test(tm[3])) h += 12;
  if (!WEEK_HOURS.includes(h)) return null;
  return { day, hour: h };
}
