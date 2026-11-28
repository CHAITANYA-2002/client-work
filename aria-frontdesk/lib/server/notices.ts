import "server-only";
import { fmtWhen } from "../core/time";
import type { Provider, Service } from "../core/types";
import { sendOutbound } from "./messaging";
import { isPlaceholder, nowWall, type ApptRow, type PatientRow, type Workspace } from "./workspace";

const firstName = (p: PatientRow) => (isPlaceholder(p.name) ? "there" : p.name.split(" ")[0]);

function whenText(ws: Workspace, a: Pick<ApptRow, "day" | "start_min">): string {
  return fmtWhen(a.day, a.start_min, nowWall(ws).date, ws.cfg.locale, ws.cfg.hinglish ? "hi" : "en");
}

const link = (ws: Workspace, a: ApptRow) => `${ws.origin ?? ""}/m/${a.token}`;

export async function sendConfirmation(ws: Workspace, a: ApptRow, p: PatientRow, s: Service, prov?: Provider): Promise<void> {
  const body = ws.cfg.hinglish
    ? `${firstName(p)}, aapki booking ho gayi: ${s.name}, ${prov?.short ?? ""} ke saath, ${whenText(ws, a)}. Code ${a.code}. Change ya cancel: ${link(ws, a)}\n${ws.cfg.shortName}, ${ws.cfg.address}`
    : `${firstName(p)}, you're booked at ${ws.cfg.shortName}: ${s.name} with ${prov?.short ?? "our team"}, ${whenText(ws, a)}. Code ${a.code}. Change or cancel: ${link(ws, a)}`;
  await sendOutbound(ws, p, body, { campaign: "confirmation" });
}

export async function sendReminder(ws: Workspace, a: ApptRow, p: PatientRow, s: Service, kind: "day" | "soon"): Promise<boolean> {
  const hi = ws.cfg.hinglish;
  const w = whenText(ws, a);
  const body =
    kind === "day"
      ? hi
        ? `Namaste ${firstName(p)}, yaad dila doon: ${s.name}, ${w}, ${ws.cfg.shortName}. Aa rahe hain? C likhiye confirm ke liye, R time badalne ke liye.`
        : `Hi ${firstName(p)}, a reminder of your ${s.name} ${w} at ${ws.cfg.shortName}. Reply C to confirm or R to move it.`
      : hi
        ? `${firstName(p)}, aapka ${s.name} ${w} hai. Confirm ke liye C, time badalne ke liye R likhiye.`
        : `${firstName(p)}, we'll see you ${w} for your ${s.name}. Please reply C to confirm, or R if you need another time.`;
  return sendOutbound(ws, p, body, {
    campaign: "reminder",
    quick: hi ? ["Confirm", "Reschedule", "Cancel karna hai"] : ["Confirm", "Reschedule", "I need to cancel"],
    state: { ask: "reminder", apptId: a.id, draft: { name: p.name, contact: p.phone } },
  });
}

/** After a call nobody answered: a text that can still be confirmed in one tap. */
export async function sendCallTried(ws: Workspace, a: ApptRow, p: PatientRow, s: Service): Promise<boolean> {
  const w = whenText(ws, a);
  const body = ws.cfg.hinglish
    ? `${firstName(p)}, abhi aapko call kiya tha. Aapka ${s.name} ${w} hai. Aa rahe hain? C likhiye confirm ke liye, R time badalne ke liye.`
    : `${firstName(p)}, we just tried to call about your ${s.name} ${w}. Reply C to confirm or R to move it.`;
  return sendOutbound(ws, p, body, {
    campaign: "reminder",
    quick: ws.cfg.hinglish ? ["Confirm", "Reschedule", "Cancel karna hai"] : ["Confirm", "Reschedule", "I need to cancel"],
    state: { ask: "reminder", apptId: a.id, draft: { name: p.name, contact: p.phone } },
  });
}

export async function sendReviewAsk(ws: Workspace, a: ApptRow, p: PatientRow, s: Service): Promise<boolean> {
  const body = ws.cfg.hinglish
    ? `${firstName(p)}, aaj ka ${s.name} kaisa raha? 1 se 5 mein rate kijiye (5 = bahut achha).`
    : `${firstName(p)}, how was your ${s.name} today? Reply with a number from 1 to 5, where 5 is excellent.`;
  return sendOutbound(ws, p, body, {
    campaign: "review",
    quick: ["5", "4", "3", "2", "1"],
    state: { ask: "review", apptId: a.id, draft: { name: p.name, contact: p.phone } },
  });
}

export async function sendWinback(ws: Workspace, p: PatientRow, s?: Service): Promise<boolean> {
  const about = s ? s.name : ws.cfg.hinglish ? "treatment" : "a treatment";
  const body = ws.cfg.hinglish
    ? `Namaste ${firstName(p)}, ${ws.cfg.shortName} se Aria. Aapne ${about} ke baare mein poocha tha. Is hafte aane par ${ws.cfg.offerPct}% off hai. Time dekhoon? (Band karne ke liye STOP)`
    : `Hi ${firstName(p)}, it's Aria from ${ws.cfg.shortName}. You asked us about ${about} a while back and we never got you in. Come in this week and take ${ws.cfg.offerPct}% off. Shall I find you a time? Reply STOP to opt out.`;
  return sendOutbound(ws, p, body, {
    campaign: "winback",
    quick: ws.cfg.hinglish ? ["Haan ji", "Kitna lagega?", "Nahi, rehne do"] : ["Yes please", "How much is it?", "No thanks"],
    state: { ask: "nudge", source: "winback", draft: { serviceId: s?.id, name: p.name, contact: p.phone } },
  });
}

export async function sendRecall(ws: Workspace, p: PatientRow, s: Service): Promise<boolean> {
  const body = ws.cfg.hinglish
    ? `Namaste ${firstName(p)}, aapke pichhle ${s.name} ko kaafi time ho gaya. Agla session book kar doon? (Band karne ke liye STOP)`
    : `Hi ${firstName(p)}, it's about time for your next ${s.name}. Want me to find you a slot that suits? Reply STOP to opt out.`;
  return sendOutbound(ws, p, body, {
    campaign: "recall",
    quick: ws.cfg.hinglish ? ["Haan ji", "Nahi, rehne do"] : ["Yes please", "Not yet"],
    state: { ask: "nudge", source: "recall", draft: { serviceId: s.id, name: p.name, contact: p.phone } },
  });
}

export async function sendMissedCall(ws: Workspace, p: PatientRow): Promise<boolean> {
  const body = ws.cfg.hinglish
    ? `Namaste, ${ws.cfg.shortName} ko call karne ke liye dhanyavaad. Abhi phone nahi utha paaye. Main Aria hoon, yahin message karke booking ya sawaal pooch sakte hain.`
    : `Hi, sorry we missed your call at ${ws.cfg.shortName}. I'm Aria, the front desk assistant. Can I book you in or answer a question right here?`;
  return sendOutbound(ws, p, body, {
    campaign: "missed_call",
    quick: ws.cfg.hinglish ? ["Appointment book karna hai", "Services aur price", "Call back chahiye"] : ["Book a visit", "Treatments and prices", "Call me back"],
    state: { ask: "nudge", source: "missed_call", draft: isPlaceholder(p.name) ? { contact: p.phone } : { name: p.name, contact: p.phone } },
  });
}
