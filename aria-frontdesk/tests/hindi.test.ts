import { describe, expect, it } from "vitest";
import { newState, respond, type BrainCtx } from "../lib/agent/brain";
import { DV, DVQ } from "../lib/agent/phrases.dv";
import { P, Q } from "../lib/agent/phrases";
import type { AgentReply, ApptLite, Region, Vertical } from "../lib/core/types";
import { buildClinic } from "../lib/packs";
import { CONCERNS } from "../lib/packs/concerns";
import { SERVICE_DV } from "../lib/packs/hindi";

const NOW = { date: "2026-11-23", min: 605 };
function ctx(v: Vertical = "skin", r: Region = "in", over: Partial<BrainCtx> = {}): BrainCtx {
  const { cfg, services, providers } = buildClinic({ clinicName: "Test Clinic", vertical: v, region: r, hinglish: true });
  return { cfg, services, providers, now: NOW, busy: {}, channel: "web", upcoming: [], ...over };
}
function talk(c: BrainCtx, lines: string[], start = newState("dv")): AgentReply {
  let state = start;
  let r!: AgentReply;
  for (const l of lines) {
    r = respond(c, state, l);
    state = r.state;
  }
  return r;
}
const patient = { id: "p", name: "Radha Sharma", phone: "0000011111", email: "", optedOut: false };
const appt: ApptLite = { id: "a1", code: "TES-4K2P7Q", serviceId: "laser", providerId: "p3", date: "2026-11-25", startMin: 660, endMin: 705, status: "booked" };

describe("Hindi script", () => {
  it("has every phrase and chip, with the same blanks", () => {
    const blanks = (s: string) => Array.from(new Set(s.match(/\{\w+\}/g) ?? [])).sort();
    for (const k of Object.keys(P) as (keyof typeof P)[]) {
      expect(DV[k], k).toBeTruthy();
      for (const b of blanks(DV[k])) expect(blanks(P[k].en), `${k} ${b}`).toContain(b);
    }
    for (const k of Object.keys(Q) as (keyof typeof Q)[]) expect(DVQ[k], k).toBeTruthy();
  });
  it("names every treatment in Hindi", () => {
    for (const v of ["skin", "dental", "medspa"] as Vertical[]) for (const s of buildClinic({ clinicName: "X", vertical: v, region: "in" }).services) expect(SERVICE_DV[v][s.id], s.id).toBeTruthy();
  });
  it("books end to end, by voice-like sentences", () => {
    const r = talk(ctx(), ["मुझे मुँहासों के लिए दिखाना है", "कल", "शाम को", "शाम 5:00", "मेरा नाम राधा शर्मा है", "98290 12345", "हाँ, बुक कर दो"]);
    expect(r.actions[0]).toMatchObject({ type: "book", serviceId: "acne", date: "2026-11-24", min: 1020, name: "राधा शर्मा", contact: "9829012345" });
    expect(r.messages[0]).toMatch(/बुकिंग हो गई/);
  });
  it.each([
    ["कल पाँच बजे लेज़र", 1020],
    ["कल साढ़े पाँच बजे लेज़र", 1050],
    ["कल सुबह ग्यारह बजे लेज़र", 660],
    ["कल 11:30 बजे लेज़र", 690],
  ])("hears the time in %s", (line, min) => {
    expect(talk(ctx(), [line]).state.draft).toMatchObject({ date: "2026-11-24", min, serviceId: "laser" });
  });
  it("reads its own chips back", () => {
    const c = ctx();
    const days = talk(c, ["लेज़र बाल हटाना"]);
    expect(days.state.draft.serviceId).toBe("laser");
    const day = days.quick[2];
    const times = respond(c, days.state, day);
    expect(times.state.ask).toBe("time");
    const picked = respond(c, times.state, times.quick[1]);
    expect(picked.state.ask).toBe("name");
  });
  it("a name is taken, a day inside a word is not", () => {
    expect(talk(ctx(), ["कल 5 बजे लेज़र", "सीता देवी"]).state.draft.name).toBe("सीता देवी");
    expect(talk(ctx(), ["दाग निकल आए हैं"]).state.draft.date).toBeUndefined();
  });
  it("prices, questions and objections answer in Hindi", () => {
    expect(talk(ctx(), ["लेज़र का कितना लगेगा?"]).messages[0]).toMatch(/₹3,000 से शुरू/);
    expect(talk(ctx(), ["दर्द होगा क्या?"]).messages[0]).toMatch(/सुन्न/);
    expect(talk(ctx(), ["आपका पता क्या है?"]).messages[0]).toMatch(/Malviya Nagar/);
    expect(talk(ctx(), ["सेवाएँ और दाम"]).messages[0]).toMatch(/हमारी सेवाएँ/);
    expect(talk(ctx(), ["बहुत महंगा है"]).trace.intent).toBe("price_objection");
  });
  it.each(["मेरा चेहरा बहुत सूज गया है", "सांस नहीं आ रही", "खून बंद नहीं हो रहा"])("emergency: %s", (line) => {
    const r = talk(ctx(), [line]);
    expect(r.actions[0]).toMatchObject({ type: "handoff", urgent: true });
    expect(r.messages[0]).toMatch(/112/);
  });
  it("medical questions and people", () => {
    expect(talk(ctx(), ["मैं गर्भवती हूँ, लेज़र करवा सकती हूँ?"]).trace.intent).toBe("medical_question");
    expect(talk(ctx(), ["किसी से बात करनी है"]).trace.intent).toBe("human");
  });
  it("moves and cancels", () => {
    const c = ctx("skin", "in", { channel: "phone", patient, upcoming: [appt] });
    expect(talk(c, ["मेरी बुकिंग बदलनी है", "शुक्रवार सुबह 11:30"]).actions[0]).toMatchObject({ type: "reschedule", date: "2026-11-27", min: 690 });
    expect(talk(c, ["अपॉइंटमेंट कैंसिल करना है", "कैंसिल कर दो"]).actions[0]).toEqual({ type: "cancel", apptId: "a1" });
    expect(talk(c, ["अपॉइंटमेंट कैंसिल करना है", "कैंसिल मत करो"]).actions).toEqual([]);
  });
  it("answers a confirmation call", () => {
    const c = ctx("skin", "in", { channel: "phone", patient, upcoming: [appt] });
    const start = { ...newState("dv"), ask: "reminder" as const, apptId: "a1" };
    for (const yes of ["हाँ", "हाँ जी आ रहा हूँ", "जी बिल्कुल", "हाँ, आ रहा हूँ"]) expect(talk(c, [yes], start).actions[0], yes).toEqual({ type: "confirm", apptId: "a1" });
    expect(talk(c, ["समय बदलना है"], start).state.mode).toBe("reschedule");
    expect(talk(c, ["नहीं आ पाऊँगी"], start).state.ask).toBe("cancel_confirm");
    // the three buttons on the call screen
    expect(talk(c, ["हाँ, आऊँगा"], start).actions[0]).toEqual({ type: "confirm", apptId: "a1" });
    expect(talk(c, ["कैंसिल करना है"], start).state.ask).toBe("cancel_confirm");
  });
  it("every chip keeps the conversation moving", () => {
    for (const t of [DVQ.book, DVQ.prices, DVQ.unsure, DVQ.person]) expect(talk(ctx(), [t]).trace.intent, t).not.toBe("not_understood");
  });
});

describe("concern tiles reach the right treatment in both languages", () => {
  for (const v of ["skin", "dental", "medspa"] as Vertical[]) {
    for (const k of CONCERNS[v]) {
      it(`${v}: ${k.en}`, () => {
        for (const [line, lang] of [[k.sayEn, "en"], [k.sayDv, "dv"]] as const) {
          const r = talk(ctx(v), [line], newState(lang));
          expect(r.state.draft.serviceId, line).toBe(k.serviceId);
          expect(r.state.ask, line).toBe("date");
          expect(r.state.lang).toBe(lang);
          expect(r.actions, line).toEqual([]);
        }
      });
    }
  }
});
