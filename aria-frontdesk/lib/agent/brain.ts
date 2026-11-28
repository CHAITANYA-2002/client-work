/**
 * Aria's conversation brain. A pure function: (context, state, text) in,
 * reply plus requested actions out. It never touches the database, so a slot
 * can only be booked by the booking service, which has the final say.
 */
import { freeSlots, nearest, nextOpenDays, openRanges, slotAt, spread, type Slot } from "../core/availability";
import { addDays, clockLabel, fmtDayLabel, fmtMin, fmtWhen } from "../core/time";
import type {
  Action, AgentReply, AgentState, ApptLite, Busy, Channel, ClinicConfig, Draft, Lang, PatientLite, Provider, Service, Wall,
} from "../core/types";
import { hoursText } from "../packs";
import { priceDv, priceHi } from "../packs/hindi";
import { detectLang, KEEP_IT, parse, type Parsed } from "./nlu";
import { chip, say, type PhraseKey } from "./phrases";

const HORIZON_DAYS = 45;

export interface OfferCtx {
  id: string;
  serviceId: string;
  providerId: string;
  date: string;
  min: number;
  open: boolean;
}

export interface BrainCtx {
  cfg: ClinicConfig;
  services: Service[];
  providers: Provider[];
  now: Wall;
  busy: Busy;
  channel: Channel;
  /** known when the message comes from a verified number */
  patient?: PatientLite;
  upcoming: ApptLite[];
  /** booking matching a code typed in this message, if any */
  byCode?: ApptLite;
  offer?: OfferCtx;
}

export function newState(lang: Lang = "en"): AgentState {
  return { lang, mode: "idle", ask: null, draft: {}, fails: 0 };
}

interface Turn {
  ctx: BrainCtx;
  p: Parsed;
  text: string;
}

interface Out {
  messages: string[];
  state: AgentState;
  quick?: string[];
  actions?: Action[];
  intent: string;
}

/* ---------------- small helpers ---------------- */

const today = (c: BrainCtx) => c.now.date;
const svcById = (c: BrainCtx, id?: string) => c.services.find((s) => s.id === id);
const provById = (c: BrainCtx, id?: string) => c.providers.find((p) => p.id === id);
const when = (c: BrainCtx, date: string, min: number, lang: Lang) => fmtWhen(date, min, today(c), c.cfg.locale, lang);
const dayLabel = (c: BrainCtx, date: string, lang: Lang) => fmtDayLabel(date, today(c), c.cfg.locale, lang);
const first = (name?: string) => (name ? ` ${name.split(/\s+/)[0]}` : "");

export function consultOf(services: Service[]): Service {
  return (
    services.find((s) => s.active && s.category === "Consultation") ??
    services.find((s) => s.active && s.id === "checkup") ??
    services[0]
  );
}

function baseVars(c: BrainCtx): Record<string, string> {
  const consult = consultOf(c.services);
  return {
    agent: c.cfg.agentName,
    clinic: c.cfg.clinicName,
    phone: c.cfg.phone,
    emergency: c.cfg.emergencyPhone,
    hours: hoursText(c.cfg.hours),
    payment: c.cfg.paymentInfo,
    offer: c.cfg.offer,
    consult: consult.name.toLowerCase(),
  };
}

function tell(c: BrainCtx, lang: Lang, key: PhraseKey, vars: Record<string, string | number> = {}): string {
  return say(lang, key, { ...baseVars(c), ...vars });
}

function homeChips(c: BrainCtx, lang: Lang): string[] {
  return [chip(lang, "book"), chip(lang, "prices"), c.upcoming.length ? chip(lang, "manage") : chip(lang, "unsure")];
}

function apptVars(c: BrainCtx, a: ApptLite, lang: Lang) {
  return {
    service: svcById(c, a.serviceId)?.name ?? "visit",
    provider: provById(c, a.providerId)?.short ?? "the team",
    when: when(c, a.date, a.startMin, lang),
    code: a.code,
  };
}

function availability(c: BrainCtx, service: Service, date: string, providerId?: string) {
  return { cfg: c.cfg, service, providers: c.providers, busy: c.busy, date, now: c.now, providerId };
}

function openDayChips(c: BrainCtx, service: Service, lang: Lang, from = today(c), n = 3, providerId?: string): string[] {
  return nextOpenDays(
    { cfg: c.cfg, service, providers: c.providers, busy: c.busy, now: c.now, providerId },
    from,
    n,
    HORIZON_DAYS
  ).map((d) => dayLabel(c, d, lang));
}

function resolveTime(c: BrainCtx, min: number, ambiguous: boolean | undefined, date?: string): number {
  if (!ambiguous) return min;
  const options = [min, (min + 720) % 1440];
  const ranges = date
    ? openRanges(c.cfg, date)
    : Object.values(c.cfg.hours).find((r) => r.length > 0) ?? [];
  const inside = options.filter((m) => ranges.some(([s, e]) => m >= s && m < e));
  return inside[0] ?? options.find((m) => m >= 480) ?? min;
}

function without(busy: Busy, a: ApptLite): Busy {
  const key = `${a.providerId}|${a.date}`;
  return { ...busy, [key]: (busy[key] ?? []).filter(([s, e]) => !(s === a.startMin && e === a.endMin)) };
}

/** Fold whatever the person just told us into the draft. */
function merge(t: Turn, st: Pick<AgentState, "mode" | "draft">): Draft {
  const { p, ctx } = t;
  const draft = st.draft;
  const date = p.date.date ?? draft.date;
  const changedDay = p.date.date !== undefined && p.date.date !== draft.date;
  const service = st.mode === "reschedule" ? draft.serviceId : p.service?.id ?? draft.serviceId;
  const min =
    p.time.min !== undefined
      ? resolveTime(ctx, p.time.min, p.time.ambiguous, date)
      : p.time.window
        ? undefined
        : changedDay && draft.min !== undefined && p.date.date
          ? undefined
          : draft.min;
  return {
    ...draft,
    serviceId: service,
    providerId: p.provider?.id ?? (service !== draft.serviceId ? undefined : draft.providerId),
    date,
    min,
    window: p.time.window ?? (p.time.min !== undefined ? undefined : draft.window),
    name: p.name ?? draft.name,
    contact: p.contact.value ?? draft.contact,
  };
}

/* ---------------- booking flow ---------------- */

function askTime(c: BrainCtx, st: AgentState, slots: Slot[], key: PhraseKey, vars: Record<string, string>, prefix: string[], more = true): Out {
  const shown = spread(slots, 4);
  const chips = shown.map((s) => clockLabel(s.min, st.lang));
  return {
    messages: [...prefix, tell(c, st.lang, key, vars)],
    state: { ...st, ask: "time" },
    quick: [...chips, more && slots.length > shown.length ? chip(st.lang, "more") : chip(st.lang, "otherDay")],
    intent: "ask_time",
  };
}

function askDate(c: BrainCtx, st: AgentState, service: Service, messages: string[], from = today(c), extra: string[] = []): Out {
  return {
    messages,
    state: { ...st, ask: "date" },
    quick: [...openDayChips(c, service, st.lang, from, 3, st.draft.providerId), ...extra],
    intent: "ask_date",
  };
}

function waitlistStep(t: Turn, st: AgentState, prefix: string[]): Out {
  const c = t.ctx;
  const target = st.waitlistFor!;
  const name = st.draft.name || c.patient?.name;
  const contact = c.patient?.phone || st.draft.contact;
  if (!name) return { messages: [...prefix, tell(c, st.lang, "askNameAgain")], state: { ...st, ask: "name" }, intent: "waitlist" };
  if (!contact) {
    return { messages: [...prefix, tell(c, st.lang, "askContact", { first: name.split(" ")[0] })], state: { ...st, ask: "contact" }, intent: "waitlist" };
  }
  const { waitlistFor: _done, ...rest } = st;
  return {
    messages: [...prefix, tell(c, st.lang, "waitlisted", { service: svcById(c, target.serviceId)?.name ?? "" })],
    state: { ...rest, mode: "idle", ask: null, draft: { name, contact } },
    actions: [{ type: "waitlist", serviceId: target.serviceId, date: target.date, name, contact }],
    quick: [chip(st.lang, "book"), chip(st.lang, "thanks")],
    intent: "waitlist",
  };
}

/** Decide the next question, or finish. The heart of the booking flow. */
function nextStep(t: Turn, st0: AgentState, prefix: string[] = []): Out {
  const c = t.ctx;
  if (st0.waitlistFor) return waitlistStep(t, st0, prefix);
  const st: AgentState = { ...st0, mode: st0.mode === "idle" ? "book" : st0.mode };
  const { lang, draft } = st;
  const service = svcById(c, draft.serviceId);

  if (!service) {
    const top = c.services.filter((s) => s.active).slice(0, 5).map((s) => s.name);
    return {
      messages: [...prefix, tell(c, lang, "askService")],
      state: { ...st, ask: "service" },
      quick: [...top, chip(lang, "unsure")],
      intent: "ask_service",
    };
  }

  if (t.p.date.earliest && !draft.date) {
    const [soon] = nextOpenDays(
      { cfg: c.cfg, service, providers: c.providers, busy: c.busy, now: c.now, providerId: draft.providerId },
      today(c), 1, HORIZON_DAYS
    );
    if (soon) return nextStep({ ...t, p: { ...t.p, date: {} } }, { ...st, draft: { ...draft, date: soon } }, prefix);
  }

  // "move it to 4pm" means the same day
  if (st.mode === "reschedule" && !draft.date && draft.min !== undefined) {
    const cur = c.upcoming.find((a) => a.id === st.apptId) ?? c.byCode;
    if (cur && cur.date >= today(c)) return nextStep(t, { ...st, draft: { ...draft, date: cur.date } }, prefix);
  }

  if (!draft.date) {
    const key: PhraseKey = st.mode === "reschedule" ? "reschedStart" : prefix.length ? "askDateShort" : "askDate";
    return askDate(c, st, service, [...prefix, tell(c, lang, key, { service: service.name })]);
  }

  const noDay: AgentState = { ...st, draft: { ...draft, date: undefined, min: undefined } };
  const day = dayLabel(c, draft.date, lang);
  if (draft.date < today(c)) return askDate(c, noDay, service, [...prefix, tell(c, lang, "past")]);
  if (draft.date > addDays(today(c), HORIZON_DAYS)) return askDate(c, noDay, service, [...prefix, tell(c, lang, "tooFar")]);
  if (openRanges(c.cfg, draft.date).length === 0) {
    return askDate(c, noDay, service, [...prefix, tell(c, lang, "closed", { day })], draft.date);
  }

  // the visit being moved doesn't block itself, but its current time isn't a new choice
  const moving = st.mode === "reschedule" ? c.upcoming.find((a) => a.id === st.apptId) ?? c.byCode : undefined;
  const open = moving ? { ...c, busy: without(c.busy, moving) } : c;
  const all = freeSlots(availability(open, service, draft.date, draft.providerId)).filter(
    (s) => !(moving && moving.date === draft.date && moving.startMin === s.min)
  );
  if (all.length === 0) {
    return askDate(
      c,
      { ...noDay, lastFullDate: draft.date },
      service,
      [...prefix, tell(c, lang, "full", { day, service: service.name })],
      draft.date,
      [chip(lang, "waitlist")]
    );
  }

  if (draft.min === undefined) {
    const win = draft.window;
    const inWin = win ? all.filter((s) => s.min >= win[0] && s.min < win[1]) : all;
    const noWin: AgentState = { ...st, draft: { ...draft, window: undefined } };
    if (inWin.length === 0) return askTime(c, noWin, all, "windowNone", { day }, prefix);
    return askTime(c, st, inWin, "askTime", { day }, prefix);
  }

  const sameTime = moving && moving.date === draft.date && moving.startMin === draft.min;
  const slot = sameTime ? null : slotAt(availability(open, service, draft.date, draft.providerId), draft.min);
  if (!slot) {
    const near = nearest(all, draft.min, 4);
    return askTime(
      c,
      { ...st, draft: { ...draft, min: undefined, window: undefined } },
      near, "taken", { day, time: clockLabel(draft.min, lang) }, prefix, false
    );
  }

  const w = when(c, draft.date, draft.min, lang);
  if (st.mode === "reschedule" && st.apptId) {
    const appt = moving;
    return {
      messages: [
        ...prefix,
        tell(c, lang, "reschedDone", {
          service: service.name, when: w, provider: provById(c, slot.providerId)?.short ?? "", code: appt?.code ?? "",
        }),
      ],
      state: { ...st, mode: "idle", ask: null, apptId: undefined, draft: { name: draft.name, contact: draft.contact } },
      actions: [{ type: "reschedule", apptId: st.apptId, providerId: slot.providerId, date: draft.date, min: draft.min }],
      quick: [chip(lang, "thanks")],
      intent: "reschedule",
    };
  }

  const name = (draft.name ?? c.patient?.name) || undefined;
  if (!name) {
    return { messages: [...prefix, tell(c, lang, prefix.length ? "askNameAgain" : "askName", { when: capital(w) })], state: { ...st, ask: "name" }, intent: "ask_name" };
  }
  const contact = c.patient?.phone || c.patient?.email || draft.contact;
  if (!contact) {
    return { messages: [...prefix, tell(c, lang, "askContact", { first: name.split(" ")[0] })], state: { ...st, ask: "contact", draft: { ...draft, name } }, intent: "ask_contact" };
  }
  const provider = provById(c, slot.providerId);
  return {
    messages: [
      ...prefix,
      tell(c, lang, "summary", {
        service: service.name,
        provider: provider?.name ?? "",
        when: capital(w),
        name, contact,
        price: service.priceLabel,
        offer: st.source === "winback" && service.price > 0 ? ` (${c.cfg.offerPct}% welcome-back offer applied)` : "",
      }),
    ],
    state: { ...st, ask: "confirm", draft: { ...draft, name, contact, providerId: slot.providerId } },
    quick: [chip(lang, "yesBook"), chip(lang, "change")],
    intent: "confirm",
  };
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Answer something, then return to whatever we were in the middle of. */
function resume(t: Turn, st: AgentState, answer: string[], intent: string, nudge?: PhraseKey, chips?: string[]): Out {
  if (st.ask === "offer" || st.ask === "reminder" || st.ask === "cancel_confirm" || st.ask === "review") {
    const quick =
      st.ask === "offer"
        ? [chip(st.lang, "yes"), chip(st.lang, "no")]
        : st.ask === "reminder"
          ? [chip(st.lang, "confirm"), chip(st.lang, "resched")]
          : [];
    return { messages: answer, state: st, quick, intent };
  }
  if (st.mode !== "idle") {
    const out = nextStep(t, st, answer);
    return { ...out, intent };
  }
  const named = t.p.service ?? svcById(t.ctx, st.draft.serviceId);
  return {
    messages: nudge ? [...answer, tell(t.ctx, st.lang, nudge)] : answer,
    state: { ...st, ask: "nudge" },
    quick: chips ?? [
      named ? chip(st.lang, "bookService", { service: named.name }) : chip(st.lang, "book"),
      chip(st.lang, "prices"),
      chip(st.lang, "person"),
    ],
    intent,
  };
}

/* ---------------- existing bookings ---------------- */

type Manage = "cancel" | "reschedule" | "info" | "late";

function manage(t: Turn, st: AgentState, what: Manage): Out {
  const c = t.ctx;
  // a code typed now wins; otherwise everything this verified number has booked
  const list = t.p.code && c.byCode ? [c.byCode] : c.upcoming.length ? c.upcoming : c.byCode ? [c.byCode] : [];
  if (list.length === 0) {
    if (c.patient) {
      return {
        messages: [tell(c, st.lang, "noUpcoming")],
        state: { ...st, mode: "idle", ask: "nudge", afterCode: undefined },
        quick: [chip(st.lang, "book"), chip(st.lang, "person")],
        intent: what,
      };
    }
    return {
      messages: [tell(c, st.lang, "needCode", { sample: "ABC-12345K" })],
      state: { ...st, mode: "idle", ask: "code", afterCode: what },
      quick: [chip(st.lang, "person")],
      intent: what,
    };
  }
  const pool = narrow(t, list);
  if (pool.length > 1 && what !== "info") {
    return {
      messages: [tell(c, st.lang, "which")],
      state: { ...st, ask: "which", afterCode: what },
      quick: pool.slice(0, 4).map((a) => `${svcById(c, a.serviceId)?.name} (${a.code})`),
      intent: what,
    };
  }
  return manageOne(t, st, what, pool[0], pool);
}

/** "the botox one", "the Friday one", "the first one" */
function narrow(t: Turn, list: ApptLite[]): ApptLite[] {
  const { p } = t;
  const byService = p.service ? list.filter((a) => a.serviceId === p.service?.id) : [];
  if (byService.length) return byService;
  const byDay = p.date.date ? list.filter((a) => a.date === p.date.date) : [];
  if (byDay.length) return byDay;
  const nth = [/\b(first|1st|pehla|pehli|earlier)\b/, /\b(second|2nd|dusra|dusri)\b/, /\b(third|3rd|teesra|teesri)\b/].findIndex((re) => re.test(p.low));
  if (t.p.low.match(/\b(last|later)\b/) && list.length > 1) return [list[list.length - 1]];
  return nth >= 0 && list[nth] ? [list[nth]] : list;
}

function manageOne(t: Turn, st: AgentState, what: Manage, a: ApptLite, pool: ApptLite[]): Out {
  const c = t.ctx;
  const v = apptVars(c, a, st.lang);
  const base: AgentState = { ...st, mode: "idle", apptId: a.id, afterCode: undefined };
  if (what === "info") {
    return {
      messages: pool.slice(0, 3).map((x) => tell(c, st.lang, "apptInfo", apptVars(c, x, st.lang))),
      state: { ...base, ask: null, apptId: t.ctx.patient ? undefined : a.id },
      quick: [chip(st.lang, "manage"), chip(st.lang, "thanks")],
      intent: "appointment_info",
    };
  }
  if (what === "late") {
    return {
      messages: [tell(c, st.lang, "lateDone", v)],
      state: { ...base, ask: null, apptId: t.ctx.patient ? undefined : a.id },
      actions: [{ type: "late", apptId: a.id, text: t.text }],
      quick: [chip(st.lang, "thanks")],
      intent: "running_late",
    };
  }
  if (what === "cancel") {
    return {
      messages: [tell(c, st.lang, "cancelAsk", v)],
      state: { ...base, ask: "cancel_confirm" },
      quick: [chip(st.lang, "move"), chip(st.lang, "cancel"), chip(st.lang, "keep")],
      intent: "cancel",
    };
  }
  const next: AgentState = {
    ...base,
    mode: "reschedule",
    ask: "date",
    draft: {
      serviceId: a.serviceId,
      date: t.p.date.date,
      min: t.p.time.min === undefined ? undefined : resolveTime(c, t.p.time.min, t.p.time.ambiguous, t.p.date.date),
      window: t.p.time.window,
      name: st.draft.name,
      contact: st.draft.contact,
    },
  };
  return { ...nextStep(t, next), intent: "reschedule" };
}

function doCancel(t: Turn, st: AgentState, a: ApptLite): Out {
  return {
    messages: [tell(t.ctx, st.lang, "cancelDone", apptVars(t.ctx, a, st.lang))],
    state: { ...st, mode: "idle", ask: null, apptId: undefined },
    actions: [{ type: "cancel", apptId: a.id }],
    quick: [chip(st.lang, "book"), chip(st.lang, "thanks")],
    intent: "cancelled",
  };
}

const findAppt = (t: Turn, id?: string) =>
  t.ctx.upcoming.find((a) => a.id === id) ?? (t.ctx.byCode?.id === id ? t.ctx.byCode : undefined);

/* ---------------- handlers for a pending question ---------------- */

function onCancelConfirm(t: Turn, st: AgentState): Out | null {
  const { p } = t;
  const appt = findAppt(t, st.apptId);
  if (!appt) return manage(t, { ...st, ask: null }, "cancel");
  const keep = (): Out => ({ messages: [tell(t.ctx, st.lang, "cancelKeep")], state: { ...st, ask: null, apptId: undefined }, quick: [chip(st.lang, "thanks")], intent: "kept" });
  if (KEEP_IT.test(p.low)) return keep();
  if (/\b(move|shift|reschedul\w*|another|different|badal\w*)\b/.test(p.low) || p.date.date || p.time.min !== undefined) {
    return manageOne(t, st, "reschedule", appt, [appt]);
  }
  if (/\b(keep|rehne|leave it|never mind|nevermind)\b/.test(p.low)) {
    return { messages: [tell(t.ctx, st.lang, "cancelKeep")], state: { ...st, ask: null, apptId: undefined }, quick: [chip(st.lang, "thanks")], intent: "kept" };
  }
  if (p.intents.has("cancel")) return doCancel(t, st, appt);
  if (p.intents.has("deny")) return keep();
  // "yes" to "move or cancel?" answers neither: ask again rather than guess
  if (p.intents.has("affirm")) return manageOne(t, st, "cancel", appt, [appt]);
  return null;
}

function onReminder(t: Turn, st: AgentState): Out | null {
  const { p } = t;
  const appt = findAppt(t, st.apptId);
  if (!appt) return null;
  if (p.intents.has("reschedule") || /^r[.! ]*$/.test(p.low) || (p.date.date && p.date.date !== appt.date)) {
    return manageOne(t, st, "reschedule", appt, [appt]);
  }
  if (p.intents.has("cancel")) return manageOne(t, st, "cancel", appt, [appt]);
  if (p.intents.has("late")) return manageOne(t, st, "late", appt, [appt]);
  if ((p.intents.has("confirmWord") || p.intents.has("affirm")) && !p.isQuestion) {
    return {
      messages: [tell(t.ctx, st.lang, "confirmDone", apptVars(t.ctx, appt, st.lang))],
      state: { ...st, ask: null, apptId: undefined },
      // one reminder a day covers every visit that day
      actions: t.ctx.upcoming.filter((a) => a.date === appt.date || a.id === appt.id).map((a): Action => ({ type: "confirm", apptId: a.id })),
      intent: "confirmed",
    };
  }
  if (p.intents.has("deny") && p.low.split(" ").length <= 6) return manageOne(t, st, "cancel", appt, [appt]);
  return null;
}

function onOffer(t: Turn, st: AgentState): Out | null {
  const { p, ctx } = t;
  const offer = ctx.offer;
  if (!offer) return null;
  const service = svcById(ctx, offer.serviceId);
  if (p.intents.has("deny") || p.intents.has("more") || (p.date.date && p.date.date !== offer.date)) {
    const decline: Action = { type: "offer", offerId: offer.id, accept: false };
    const wantsOther = p.intents.has("more") || p.date.date !== undefined || p.time.min !== undefined;
    if (wantsOther) {
      const next: AgentState = { ...st, offerId: undefined, mode: "book", ask: "date", draft: { ...st.draft, serviceId: offer.serviceId, date: p.date.date, min: undefined, window: p.time.window } };
      const out = nextStep(t, next);
      return { ...out, actions: [decline, ...(out.actions ?? [])], intent: "offer_declined" };
    }
    return { messages: [tell(ctx, st.lang, "offerNo")], state: { ...st, ask: null, offerId: undefined }, actions: [decline], intent: "offer_declined" };
  }
  if (p.intents.has("affirm") && !p.isQuestion) {
    if (!offer.open) {
      const next: AgentState = { ...st, offerId: undefined, mode: "book", ask: "date", draft: { ...st.draft, serviceId: offer.serviceId } };
      return { ...nextStep(t, next, [tell(ctx, st.lang, "offerGone")]), intent: "offer_gone" };
    }
    return {
      messages: [
        tell(ctx, st.lang, "offerYes", {
          service: service?.name ?? "",
          when: when(ctx, offer.date, offer.min, st.lang),
          provider: provById(ctx, offer.providerId)?.short ?? "",
        }),
        tell(ctx, st.lang, "bookedNext"),
      ],
      state: { ...st, ask: null, offerId: undefined },
      actions: [{ type: "offer", offerId: offer.id, accept: true }],
      quick: [chip(st.lang, "thanks")],
      intent: "offer_accepted",
    };
  }
  return null;
}

function onReview(t: Turn, st: AgentState): Out | null {
  const m = t.p.low.match(/^(?:rating |i'?d say |it was (?:a )?)?([1-5])\s*(?:\/\s*5|out of 5|stars?)?\s*(?:[.,!]|-|$)/) ?? t.p.low.match(/^()((?:★|⭐){1,5})/);
  if (!m) return null;
  const score = m[1] ? Number(m[1]) : Array.from(m[2]).length;
  const actions: Action[] = [{ type: "rating", score, text: t.text }];
  return {
    messages: [tell(t.ctx, st.lang, score >= 4 ? "ratingHigh" : "ratingLow")],
    state: { ...st, ask: null },
    actions: score >= 4 ? actions : [...actions, { type: "handoff", reason: `Rated the visit ${score}/5`, urgent: false }],
    intent: "rating",
  };
}

function onHandoffContact(t: Turn, st: AgentState): Out | null {
  const { p } = t;
  if (p.contact.invalid) {
    return { messages: [tell(t.ctx, st.lang, "badContact")], state: st, intent: "bad_contact" };
  }
  if (p.contact.value) {
    const name = p.name ?? st.draft.name;
    return {
      messages: [tell(t.ctx, st.lang, "handoffThanks", { first: first(name) })],
      state: { ...st, ask: null, draft: { ...st.draft, contact: p.contact.value, name } },
      actions: [{ type: "identify", contact: p.contact.value, name }],
      quick: [chip(st.lang, "book"), chip(st.lang, "thanks")],
      intent: "handoff_contact",
    };
  }
  if (/\b(you can help|actually)\b/.test(p.low)) return { messages: [tell(t.ctx, st.lang, "helloAgain", { first: "" })], state: { ...st, ask: null }, quick: homeChips(t.ctx, st.lang), intent: "back" };
  if (/\b(my number|mera number|here'?s|number hai)\b/.test(p.low)) {
    return { messages: [tell(t.ctx, st.lang, "askHandoffContact")], state: st, intent: "handoff_contact" };
  }
  return null;
}

function bookNow(t: Turn, st: AgentState): Out {
  const c = t.ctx;
  const d = st.draft;
  const service = svcById(c, d.serviceId)!;
  const slot = slotAt(availability(c, service, d.date!, d.providerId), d.min!);
  if (!slot) return nextStep(t, { ...st, draft: { ...d, providerId: undefined } });
  return {
    messages: [
      tell(c, st.lang, "booked", {
        service: service.name,
        provider: provById(c, slot.providerId)?.short ?? "",
        when: when(c, d.date!, d.min!, st.lang),
      }),
      tell(c, st.lang, (c.patient?.phone || !d.contact?.includes("@")) ? "bookedNext" : "bookedNextEmail"),
    ],
    state: { ...st, mode: "idle", ask: null, wantsWaitlist: undefined, draft: { name: d.name, contact: d.contact } },
    actions: [{ type: "book", serviceId: service.id, providerId: slot.providerId, date: d.date!, min: d.min!, name: d.name!, contact: d.contact! }],
    quick: [chip(st.lang, "thanks"), chip(st.lang, "book")],
    intent: "book",
  };
}

function onConfirm(t: Turn, st: AgentState): Out | null {
  const { p } = t;
  const merged = merge(t, st);
  const changed =
    merged.serviceId !== st.draft.serviceId || merged.date !== st.draft.date ||
    (merged.min !== st.draft.min) || merged.contact !== st.draft.contact ||
    (p.provider && p.provider.id !== st.draft.providerId) || (p.name && p.name !== st.draft.name);
  if (changed && !p.isQuestion) {
    const providerId = p.provider?.id;
    return nextStep(t, { ...st, draft: { ...merged, providerId } });
  }
  if (p.intents.has("affirm") && !p.isQuestion && !p.intents.has("change")) return bookNow(t, st);
  if (p.intents.has("change") || p.intents.has("deny")) return askChange(t, st);
  return null;
}

function askChange(t: Turn, st: AgentState): Out {
  return {
    messages: [tell(t.ctx, st.lang, "changeWhat")],
    state: { ...st, ask: "change" },
    quick: [chip(st.lang, "changeDay"), chip(st.lang, "changeTime"), chip(st.lang, "changeService")],
    intent: "change",
  };
}

function onChange(t: Turn, st: AgentState): Out | null {
  const { p } = t;
  const d = st.draft;
  if (p.date.date || p.time.min !== undefined || p.time.window || p.service || p.provider) {
    return nextStep(t, { ...st, draft: { ...merge(t, st), providerId: p.provider?.id } });
  }
  if (/\b(day|date|din)\b/.test(p.low)) return nextStep(t, { ...st, draft: { ...d, date: undefined, min: undefined, window: undefined, providerId: undefined } });
  if (/\b(time|hour|slot)\b/.test(p.low)) return nextStep(t, { ...st, draft: { ...d, min: undefined, window: undefined, providerId: undefined } });
  if (/\b(treatment|service|procedure)\b/.test(p.low)) return nextStep(t, { ...st, draft: { ...d, serviceId: undefined, min: undefined, providerId: undefined } });
  if (/\b(name|naam)\b/.test(p.low)) return nextStep(t, { ...st, draft: { ...d, name: "" } });
  if (/\b(number|phone|email|contact)\b/.test(p.low)) return nextStep(t, { ...st, draft: { ...d, contact: undefined } });
  return null;
}

function onTime(t: Turn, st: AgentState): Out | null {
  const { p, ctx } = t;
  const service = svcById(ctx, st.draft.serviceId);
  if (!service || !st.draft.date) return null;
  if (/\b(another day|other days?|different day|dusre din)\b/.test(p.low) && !p.date.date) {
    return nextStep(t, { ...st, draft: { ...st.draft, date: undefined, min: undefined, window: undefined } });
  }
  if (p.intents.has("more") && !p.date.date) {
    const all = freeSlots(availability(ctx, service, st.draft.date, st.draft.providerId));
    const day = dayLabel(ctx, st.draft.date, st.lang);
    return {
      messages: [tell(ctx, st.lang, "moreTimes", { day })],
      state: { ...st, draft: { ...st.draft, window: undefined } },
      quick: [...all.slice(0, 14).map((s) => clockLabel(s.min, st.lang)), chip(st.lang, "otherDay")],
      intent: "more_times",
    };
  }
  if (p.intents.has("deny") && !p.date.date && p.time.min === undefined && !p.time.window) {
    return nextStep(t, { ...st, draft: { ...st.draft, date: undefined, min: undefined, window: undefined } });
  }
  return null;
}

function onPending(t: Turn, st: AgentState): Out | null {
  switch (st.ask) {
    case "cancel_confirm": return onCancelConfirm(t, st);
    case "reminder": return onReminder(t, st);
    case "offer": return onOffer(t, st);
    case "review": return onReview(t, st);
    case "handoff_contact": return onHandoffContact(t, st);
    case "confirm": return onConfirm(t, st);
    case "change": return onChange(t, st);
    case "time": return onTime(t, st);
    case "which": {
      if (t.p.code && t.ctx.byCode) return manageOne(t, st, st.afterCode ?? "info", t.ctx.byCode, [t.ctx.byCode]);
      const hit = narrow(t, t.ctx.upcoming);
      if (hit.length === 1) return manageOne({ ...t, p: { ...t.p, date: {}, time: {} } }, st, st.afterCode ?? "info", hit[0], hit);
      return null;
    }
    case "code":
      if (t.p.code && t.ctx.byCode) return manageOne(t, st, st.afterCode ?? "info", t.ctx.byCode, [t.ctx.byCode]);
      if (t.p.code || /^(?=.*\d)[a-z0-9-]{4,11}$/i.test(t.text.trim())) {
        return { messages: [tell(t.ctx, st.lang, "badCode")], state: st, quick: [chip(st.lang, "person"), chip(st.lang, "book")], intent: "bad_code" };
      }
      return null;
    default: return null;
  }
}

/* ---------------- safety and people ---------------- */

function safety(t: Turn, st: AgentState): Out | null {
  const { p, ctx } = t;
  if (p.intents.has("stop")) {
    return { messages: [tell(ctx, st.lang, "stopped")], state: { ...newState(st.lang) }, actions: [{ type: "optout" }], intent: "opt_out" };
  }
  if (p.intents.has("start")) {
    return { messages: [tell(ctx, st.lang, "started")], state: newState(st.lang), actions: [{ type: "optin" }], quick: homeChips(ctx, st.lang), intent: "opt_in" };
  }
  if (p.intents.has("emergency")) {
    const known = Boolean(ctx.patient?.phone || st.draft.contact);
    return {
      messages: [tell(ctx, st.lang, "emergency"), ...(known ? [] : [tell(ctx, st.lang, "emergencyContact")])],
      state: { ...st, mode: "idle", ask: known ? null : "handoff_contact", handedOff: true },
      actions: [{ type: "handoff", reason: "Possible emergency", urgent: true }],
      intent: "emergency",
    };
  }
  return null;
}

function people(t: Turn, st: AgentState): Out | null {
  const { p, ctx } = t;
  const contact = ctx.patient?.phone || st.draft.contact;
  const handoff = (reason: string): Action => ({ type: "handoff", reason, urgent: false });
  if (p.intents.has("complaint")) {
    return {
      messages: [tell(ctx, st.lang, "complaint"), ...(contact ? [] : [tell(ctx, st.lang, "askHandoffContact")])],
      state: { ...st, mode: "idle", ask: contact ? null : "handoff_contact", handedOff: true },
      actions: [handoff("Complaint")],
      intent: "complaint",
    };
  }
  if (p.intents.has("human")) {
    return {
      messages: contact
        ? [tell(ctx, st.lang, "humanKnown", { contact })]
        : [tell(ctx, st.lang, "human"), tell(ctx, st.lang, "askHandoffContact")],
      state: { ...st, mode: "idle", ask: contact ? null : "handoff_contact", handedOff: true },
      actions: [handoff("Asked for a person")],
      quick: contact ? [chip(st.lang, "thanks")] : [],
      intent: "human",
    };
  }
  if (p.intents.has("medical")) {
    const out = resume(t, st, [tell(ctx, st.lang, "medical")], "medical_question", undefined, [
      chip(st.lang, "bookService", { service: consultOf(ctx.services).name }), chip(st.lang, "thanks"),
    ]);
    return { ...out, actions: [handoff("Medical question"), ...(out.actions ?? [])] };
  }
  if (p.intents.has("bot")) {
    return resume(t, st, [tell(ctx, st.lang, "bot")], "are_you_a_bot", undefined, homeChips(ctx, st.lang));
  }
  return null;
}

/* ---------------- questions ---------------- */

function info(t: Turn, st: AgentState): Out | null {
  const { p, ctx } = t;
  const i = p.intents;
  const target = p.service ?? svcById(ctx, st.draft.serviceId);
  const keep: AgentState = { ...st, draft: { ...st.draft, serviceId: target?.id ?? st.draft.serviceId } };
  const alsoBooking = i.has("book") || p.date.date !== undefined || p.time.min !== undefined;

  if (i.has("objPrice")) {
    const out = resume(t, st, [tell(ctx, st.lang, "objPrice")], "price_objection", "objPriceNudge", [
      chip(st.lang, "bookService", { service: consultOf(ctx.services).name }), chip(st.lang, "prices"), chip(st.lang, "person"),
    ]);
    return st.mode === "idle" ? { ...out, state: { ...out.state, draft: { ...out.state.draft, serviceId: consultOf(ctx.services).id } } } : out;
  }
  if (i.has("price")) {
    if (target) {
      const line = tell(ctx, st.lang, "priceOne", { service: target.name, price: target.priceLabel, blurb: target.blurb });
      if (alsoBooking) return { ...nextStep(t, { ...keep, draft: merge(t, keep) }, [line]), intent: "price_and_book" };
      return resume(t, keep, [line], "price", "priceNudge");
    }
    return menu(t, st);
  }
  if (i.has("objThink")) return resume(t, st, [tell(ctx, st.lang, "objThink")], "thinking", undefined, [chip(st.lang, "holdSlot"), chip(st.lang, "prices"), chip(st.lang, "thanks")]);
  if (i.has("unsure") && st.ask !== "confirm") {
    const consult = consultOf(ctx.services);
    const next: AgentState = { ...st, mode: "book", draft: { ...st.draft, serviceId: consult.id, min: undefined, providerId: undefined } };
    return {
      ...nextStep(t, next, [tell(ctx, st.lang, "unsure", { price: consult.priceLabel, mins: consult.durationMin })]),
      intent: "unsure",
    };
  }
  if (i.has("duration") && target) {
    return resume(t, keep, [tell(ctx, st.lang, "duration", { service: target.name, mins: target.durationMin })], "duration", "priceNudge");
  }
  if (i.has("downtime") && target) {
    return resume(t, keep, [tell(ctx, st.lang, "downtime", { service: target.name, downtime: target.downtime })], "downtime", "priceNudge");
  }
  if (i.has("hours") && !i.has("book")) return resume(t, st, [tell(ctx, st.lang, "hours")], "hours");
  // a person's name or a plain answer can look like a keyword ("Park")
  const answering = (st.ask === "name" && p.name) || (st.ask === "contact" && p.contact.value);
  if (p.faq && !answering) {
    const wantsOnlyBooking = alsoBooking && !p.isQuestion && st.mode === "idle";
    // a question and a day in one breath: answer, then carry on with the booking
    if (st.mode === "idle" && p.service && (p.date.date || p.time.min !== undefined)) {
      return { ...nextStep(t, { ...keep, draft: merge(t, keep) }, [p.faq.answer]), intent: `faq: ${p.faq.question}` };
    }
    if (!wantsOnlyBooking) return resume(t, keep, [p.faq.answer], `faq: ${p.faq.question}`, undefined);
  }
  if (i.has("menu") && !i.has("change")) return menu(t, st);
  return null;
}

function menu(t: Turn, st: AgentState): Out {
  const lines = t.ctx.services.filter((s) => s.active).map((s) => `${s.name}, ${s.priceLabel}`).join("\n");
  return {
    messages: [tell(t.ctx, st.lang, "menu", { lines })],
    state: { ...st, ask: st.mode === "idle" ? "nudge" : "service", draft: { ...st.draft, serviceId: undefined } },
    quick: [...t.ctx.services.filter((s) => s.active).slice(1, 5).map((s) => s.name), chip(st.lang, "unsure")],
    intent: "menu",
  };
}

/* ---------------- main ---------------- */

/** The same clinic, described in the language being spoken. */
function localise(ctx: BrainCtx, lang: Lang): BrainCtx {
  if (lang === "en") return ctx;
  const services = ctx.services.map((s) =>
    lang === "dv"
      ? { ...s, name: s.dv?.name ?? s.name, blurb: s.dv?.blurb ?? "", priceLabel: priceDv(s.priceLabel), aliases: [...s.aliases, s.name.toLowerCase()] }
      : { ...s, priceLabel: priceHi(s.priceLabel) }
  );
  const faqs = lang === "dv" ? ctx.cfg.faqs.map((f) => ({ ...f, answer: f.answerDv ?? f.answer })) : ctx.cfg.faqs;
  return { ...ctx, services, cfg: { ...ctx.cfg, faqs } };
}

export function greeting(ctxIn: BrainCtx, lang: Lang = "en"): AgentReply {
  const ctx = localise(ctxIn, lang);
  const messages = ctx.patient
    ? [tell(ctx, lang, "helloAgain", { first: first(ctx.patient.name) })]
    : [tell(ctx, lang, "hello")];
  return { messages, quick: homeChips(ctx, lang), state: newState(lang), actions: [], trace: { intent: "greeting", understood: [] } };
}

function understood(t: Turn): string[] {
  const { p, ctx } = t;
  const out: string[] = [];
  if (p.service) out.push(`treatment: ${p.service.name}`);
  if (p.provider) out.push(`with: ${p.provider.short}`);
  if (p.date.date) out.push(`day: ${dayLabel(ctx, p.date.date, "en")}`);
  if (p.date.earliest) out.push("day: earliest");
  if (p.time.min !== undefined) out.push(`time: ${fmtMin(resolveTime(ctx, p.time.min, p.time.ambiguous, p.date.date))}`);
  if (p.time.window) out.push("time: part of day");
  if (p.name) out.push(`name: ${p.name}`);
  if (p.contact.value) out.push("contact given");
  if (p.code) out.push(`code: ${p.code}`);
  if (p.lang !== "en") out.push(p.lang === "dv" ? "language: Hindi" : "language: Hinglish");
  return out;
}

function fallback(t: Turn, st: AgentState): Out {
  const fails = st.fails + 1;
  const unanswered: Action = { type: "unanswered", text: t.text };
  if (fails >= 3) {
    return {
      messages: [tell(t.ctx, st.lang, "fallback2"), ...(t.ctx.patient || st.draft.contact ? [] : [tell(t.ctx, st.lang, "askHandoffContact")])],
      state: { ...st, fails: 0, mode: "idle", ask: t.ctx.patient || st.draft.contact ? null : "handoff_contact", handedOff: true },
      actions: [unanswered, { type: "handoff", reason: "Aria could not answer", urgent: false }],
      intent: "not_understood",
    };
  }
  if (st.mode !== "idle" && st.ask !== "confirm") {
    const out = nextStep(t, { ...st, fails }, [tell(t.ctx, st.lang, "fallback1")]);
    return { ...out, state: { ...out.state, fails }, actions: t.p.isQuestion ? [unanswered] : [], intent: "not_understood" };
  }
  return {
    messages: [tell(t.ctx, st.lang, "fallback1")],
    state: { ...st, fails },
    quick: st.ask === "confirm" ? [chip(st.lang, "yesBook"), chip(st.lang, "change")] : [chip(st.lang, "book"), chip(st.lang, "prices"), chip(st.lang, "person")],
    actions: [unanswered],
    intent: "not_understood",
  };
}

function route(t: Turn, st: AgentState): Out {
  const { p, ctx } = t;
  const i = p.intents;

  const safe = safety(t, st);
  if (safe) return safe;

  const person = people(t, st);
  if (person) return person;

  const pending = onPending(t, st);
  if (pending) return pending;

  if (st.mode !== "reschedule") {
    if (i.has("late")) return manage(t, st, "late");
    if (i.has("reschedule")) return manage(t, st, "reschedule");
    if (i.has("cancel") && !(st.mode === "book" && st.ask !== null && !ctx.upcoming.length && !/\b(appointment|booking|visit|appt)\b/.test(p.low))) {
      return manage(t, st, "cancel");
    }
    if (i.has("when")) return manage(t, st, "info");
    if (/\b(change|manage|meri|my)\b.*\bbooking\b|\bmy appointment\b/.test(p.low) && st.mode === "idle") return manage(t, st, "cancel");
  }
  if (i.has("cancel") && st.mode === "reschedule") {
    const appt = findAppt(t, st.apptId);
    if (appt) return manageOne(t, st, "cancel", appt, [appt]);
  }
  if (i.has("cancel") && st.mode !== "idle") {
    return { messages: [tell(ctx, st.lang, "helloAgain", { first: "" })], state: { ...st, mode: "idle", ask: null, apptId: undefined, waitlistFor: undefined, wantsWaitlist: undefined, draft: { name: st.draft.name, contact: st.draft.contact } }, quick: homeChips(ctx, st.lang), intent: "stopped_booking" };
  }

  if (i.has("waitlist")) {
    const serviceId = p.service?.id ?? st.draft.serviceId;
    if (!serviceId) return nextStep(t, { ...st, mode: "book", wantsWaitlist: true }, []);
    return waitlistStep(t, { ...st, waitlistFor: { serviceId, date: p.date.date ?? st.lastFullDate } }, []);
  }

  const answer = info(t, st);
  if (answer) return answer;

  if (p.contact.invalid && st.ask === "contact") {
    return { messages: [tell(ctx, st.lang, "badContact")], state: st, intent: "bad_contact" };
  }

  // something useful for a booking was said
  const gave = Boolean(p.service || p.date.date || p.date.earliest || p.time.min !== undefined || p.time.window || p.provider);
  const answered = Boolean((st.ask === "name" && p.name) || (st.ask === "contact" && p.contact.value));
  const wants = i.has("book") || gave || answered || (i.has("affirm") && st.ask === "nudge") || (i.has("more") && st.mode !== "idle");
  if (st.wantsWaitlist && p.service && !i.has("book")) {
    return waitlistStep(t, { ...st, wantsWaitlist: undefined, waitlistFor: { serviceId: p.service.id, date: p.date.date } }, []);
  }
  // naming a day, or asking to book, means they no longer want the waitlist
  if (st.waitlistFor && (i.has("book") || p.date.date || p.time.min !== undefined || i.has("deny"))) {
    const kept = st.waitlistFor.serviceId;
    return nextStep(t, { ...st, mode: "book", waitlistFor: undefined, draft: { ...merge(t, st), serviceId: p.service?.id ?? st.draft.serviceId ?? kept } });
  }
  if (wants || (st.mode !== "idle" && (p.name || p.contact.value))) {
    const draft = merge(t, st);
    const reset: Draft = i.has("more") && !p.date.date ? { ...draft, date: undefined, min: undefined, window: undefined } : draft;
    return nextStep(t, { ...st, fails: 0, draft: reset });
  }

  if (i.has("thanks") || (i.has("deny") && st.mode === "idle" && p.low.split(" ").length <= 4)) {
    return { messages: [tell(ctx, st.lang, "closing", { first: first(ctx.patient?.name || st.draft.name) })], state: { ...st, ask: null, mode: "idle" }, intent: "thanks" };
  }
  if (i.has("greet")) {
    if (st.mode !== "idle") return nextStep(t, st, [tell(ctx, st.lang, "helloAgain", { first: "" })]);
    return { messages: [tell(ctx, st.lang, "helloAgain", { first: first(ctx.patient?.name || st.draft.name) })], state: st, quick: homeChips(ctx, st.lang), intent: "greeting" };
  }
  if (i.has("affirm") && st.mode === "idle") {
    return { messages: [tell(ctx, st.lang, "anythingElse")], state: st, quick: homeChips(ctx, st.lang), intent: "ack" };
  }
  return fallback(t, st);
}

export function respond(ctxIn: BrainCtx, prev: AgentState, textRaw: string): AgentReply {
  const text = textRaw.trim().slice(0, 1000);
  const ctx = localise(ctxIn, ctxIn.cfg.hinglish ? detectLang(text, prev.lang) : "en");
  const p = parse(
    text,
    { services: ctx.services, providers: ctx.providers, faqs: ctx.cfg.faqs, now: ctx.now, locale: ctx.cfg.locale, hinglish: ctx.cfg.hinglish },
    prev.ask,
    prev.lang
  );
  const t: Turn = { ctx, p, text };
  const state: AgentState = {
    ...prev,
    lang: p.lang,
    draft: { ...prev.draft, name: prev.draft.name === "" ? p.name ?? "" : prev.draft.name ?? p.name, contact: prev.draft.contact ?? p.contact.value },
  };
  const out = route(t, state);
  const understoodSomething = out.intent !== "not_understood";
  // remember who this is as soon as they tell us, even mid-conversation
  const learnt: Action[] =
    !ctx.patient && p.contact.value && !(out.actions ?? []).some((a) => a.type === "identify" || a.type === "book" || a.type === "waitlist")
      ? [{ type: "identify", contact: p.contact.value, name: out.state.draft.name }]
      : [];
  return {
    messages: out.messages,
    quick: out.quick ?? [],
    state: { ...out.state, fails: understoodSomething ? 0 : out.state.fails },
    actions: [...(out.actions ?? []), ...learnt],
    trace: { intent: out.intent, understood: understood(t) },
  };
}

/** Used when the booking service refuses a slot that was free a moment ago. */
export function slotLost(ctxIn: BrainCtx, state: AgentState, draft: Draft): AgentReply {
  const ctx = localise(ctxIn, state.lang);
  const service = svcById(ctx, draft.serviceId);
  const day = draft.date ? dayLabel(ctx, draft.date, state.lang) : "";
  const slots = service && draft.date ? freeSlots(availability(ctx, service, draft.date)) : [];
  const st: AgentState = { ...state, mode: state.mode === "idle" ? "book" : state.mode, ask: "time", draft: { ...draft, min: undefined, providerId: undefined } };
  return {
    messages: [tell(ctx, state.lang, "justTaken", { day })],
    quick: [...spread(slots, 4).map((s) => clockLabel(s.min, state.lang)), chip(state.lang, "otherDay")],
    state: st,
    actions: [],
    trace: { intent: "slot_lost", understood: [] },
  };
}
