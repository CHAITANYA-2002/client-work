import type { PublicClinic } from "@/lib/server/ops/public";

export type Left = "site" | "phone";
export type StepAction = "cancel" | "reminder" | "winback" | "missed" | "callConfirm";

export interface Step {
  id: string;
  title: string;
  /** what the presenter says */
  say: string;
  left: Left;
  /** desk page shown on the right */
  desk: string;
  action?: { run: StepAction; label: string };
  lines: string[];
  hint: string;
}

/** The order a pitch is told in. Every step does something real. */
export function storyFor(c: PublicClinic): Step[] {
  const hi = c.hinglish;
  const paid = c.services.filter((s) => s.price > 0);
  const main = paid.find((s) => ["hydrafacial", "cleaning", "hydra"].includes(s.id)) ?? paid[0];
  const other = paid.find((s) => s.id !== main.id) ?? main;
  const emergency = c.vertical === "dental"
    ? hi ? "Mere bete ka daant toot gaya, bahut khoon nahi ruk raha" : "My son's tooth got knocked out"
    : hi ? "Treatment ke baad mera chehra bahut sooj gaya hai" : "My lip is turning white after filler";
  return [
    {
      id: "book", title: "Patient writes in", left: "site", desk: "/desk",
      say: "Someone messages your clinic. It could be a busy afternoon or 11 at night. Watch how fast they get an answer.",
      lines: hi
        ? [`${main.name} ka kitna lagega?`, "dard hoga kya?", `kal shaam ko ${main.name} book karna hai`]
        : [`How much is ${main.name}?`, "Does it hurt?", `Can I book ${main.name} tomorrow afternoon?`],
      hint: "Tap the lines in order, choose a time in the chat, then give any name and number.",
    },
    {
      id: "calendar", title: "In the calendar", left: "site", desk: "/desk/calendar",
      say: "Nobody typed that in. The slot is held, the confirmation is sent, and it can't be double booked.",
      lines: [], hint: "Go to the booked day. Blocks with ✦ were booked by Aria. Drag a block to move it.",
    },
    {
      id: "cancel", title: "Cancellation", left: "phone", desk: "/desk/waitlist",
      say: "This is the money you lose every week: a late cancellation. Aria offers it to your waitlist in seconds.",
      action: { run: "cancel", label: "Make a patient cancel" },
      lines: hi ? ["Haan ji", "Nahi, rehne do"] : ["Yes please", "How much is it?", "No thanks"],
      hint: "The phone switches to the person being offered the slot. Answer as them.",
    },
    {
      id: "reminder", title: "Reminders", left: "phone", desk: "/desk",
      say: "Let's jump a day ahead. Everyone due tomorrow is asked to confirm or move, so you find out before the chair is empty.",
      action: { run: "reminder", label: "Skip ahead and send reminders" },
      lines: hi ? ["C", "R"] : ["C", "R"],
      hint: "C confirms. R moves the visit, and the freed slot is offered out again.",
    },
    {
      id: "callConfirm", title: "Confirmation call", left: "phone", desk: "/desk/calls",
      say: hi
        ? "Har koi message ka jawab nahi deta. Jo confirm nahi karta, Aria use khud phone karti hai, Hindi mein. Doctor ka ek bhi appointment chupchaap miss nahi hota."
        : "Not everyone answers a message. Aria phones the ones who haven't confirmed, so no visit is lost without anyone noticing.",
      action: { run: "callConfirm", label: "Let Aria call a patient" },
      lines: [],
      hint: "The patient's phone rings. Pick up, then tap an answer or speak. The call and its result appear in Calls on the right.",
    },
    {
      id: "winback", title: "Old enquiries", left: "phone", desk: "/desk/automations",
      say: "You paid for these leads once already. Aria writes to the ones that went quiet.",
      action: { run: "winback", label: "Send win-back messages" },
      lines: hi ? ["Haan ji", "kal subah"] : ["Yes please", "How much is it?", "Tomorrow morning"],
      hint: "Book as the old enquiry. The discount and the source are tracked for the report.",
    },
    {
      id: "call", title: "Calls and voice", left: "phone", desk: "/desk/inbox",
      say: "Nobody could pick up. Aria texts back at once, or answers the call herself.",
      action: { run: "missed", label: "Miss a call" },
      lines: hi ? ["Appointment book karna hai", other.name] : ["Book a visit", other.name],
      hint: "Tap the green phone in the corner to talk to Aria out loud. Chrome or Edge, with a microphone.",
    },
    {
      id: "safe", title: "Safety", left: "site", desk: "/desk/inbox",
      say: "She never gives medical advice. Anything clinical or urgent goes to a person, flagged red.",
      lines: hi ? ["Main pregnant hoon, kya karwa sakti hoon?", emergency, "Insaan se baat karni hai"] : ["I'm pregnant, is this safe?", emergency, "Can I talk to a person?"],
      hint: "Open the red conversation on the right and reply as your team. The patient sees it in the same chat.",
    },
    {
      id: "money", title: "Results", left: "site", desk: "/desk/reports",
      say: "Only visits that would not have happened otherwise are counted here, and every rupee traces to a booking.".replace("rupee", c.currency === "INR" ? "rupee" : "dollar"),
      lines: [], hint: "Every number comes from the bookings in this demo, including the ones you just made.",
    },
  ];
}
