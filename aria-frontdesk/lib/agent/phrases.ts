/** Everything Aria says, in English and Hinglish. {name} style placeholders. */
import type { Lang } from "../core/types";
import { DV, DVQ } from "./phrases.dv";

type Pair = { en: string; hi: string };

export const P = {
  hello: {
    en: "Hi, I'm {agent}, the front desk assistant at {clinic}. I can answer questions, book you in, or change a booking, any time of day. How can I help?",
    hi: "Namaste, main {agent} hoon, {clinic} ki front desk assistant. Main sawaalon ke jawab de sakti hoon, appointment book ya change kar sakti hoon, kabhi bhi. Kaise madad karoon?",
  },
  helloAgain: { en: "Hi{first}! What can I do for you?", hi: "Namaste{first}! Bataiye, kaise madad karoon?" },
  stopped: {
    en: "You won't get any more messages from {clinic}. Reply START if you change your mind.",
    hi: "Ab aapko {clinic} se koi message nahi aayega. Wapas chahiye to START likhiye.",
  },
  started: { en: "You're back on the list. How can I help?", hi: "Aap wapas list mein hain. Kaise madad karoon?" },
  emergency: {
    en: "This needs a person right now, not a chat. Please call {clinic} on {phone}. If it's severe or getting worse, call {emergency} immediately. I've alerted our clinical team and they can see this message.",
    hi: "Iske liye abhi turant kisi se baat karna zaroori hai. Please {clinic} ko {phone} par call karein. Agar haalat gambhir hai to turant {emergency} par call karein. Maine hamari clinical team ko alert kar diya hai.",
  },
  emergencyContact: {
    en: "What number can they reach you on?",
    hi: "Team aapko kis number par call kare?",
  },
  medical: {
    en: "That's one for our clinician, so I won't guess. I've passed your question to the team and they'll reply here. If you'd like, I can also book you a visit to talk it through in person.",
    hi: "Iska jawab doctor hi de sakte hain, isliye main andaza nahi lagaungi. Aapka sawaal team ko bhej diya hai, woh yahin jawab denge. Chahein to main doctor se milne ka time bhi book kar sakti hoon.",
  },
  complaint: {
    en: "I'm sorry to hear that. I've flagged this for the clinic manager so a person follows up with you.",
    hi: "Yeh sunkar mujhe dukh hua. Maine manager ko bata diya hai, koi aapse khud baat karega.",
  },
  human: { en: "Of course. I'll get a team member to contact you.", hi: "Bilkul. Main team ke kisi sadasya se aapki baat karwati hoon." },
  humanKnown: {
    en: "Of course. A team member will pick this up here or call you on {contact}.",
    hi: "Bilkul. Team aapse yahin baat karegi ya {contact} par call karegi.",
  },
  askHandoffContact: {
    en: "What's the best number to reach you on?",
    hi: "Aapko kis number par call karein?",
  },
  handoffThanks: {
    en: "Thanks{first}, I've passed that on. Someone will be in touch soon. I'm still here if you want to book in the meantime.",
    hi: "Dhanyavaad{first}, maine team ko bata diya hai. Jaldi hi koi sampark karega. Tab tak booking karni ho to main yahin hoon.",
  },
  bot: {
    en: "I'm {agent}, an AI assistant for {clinic}. I can book, change and answer most questions, and I'll bring in a person whenever you ask.",
    hi: "Main {agent} hoon, {clinic} ki AI assistant. Booking aur zyadatar sawaal main sambhal leti hoon, aur jab chahein kisi insaan se baat karwa doongi.",
  },
  needCode: {
    en: "I can do that. To keep your booking safe, what's your booking code? It looks like {sample} and it's in your confirmation.",
    hi: "Zaroor. Aapki booking surakshit rakhne ke liye booking code bataiye. Woh {sample} jaisa hota hai aur confirmation mein likha hai.",
  },
  badCode: {
    en: "I can't find an upcoming booking with that code. Could you check it, or shall I get a team member to look it up?",
    hi: "Is code se koi booking nahi mili. Ek baar check karenge, ya team se dikhwaoon?",
  },
  noUpcoming: {
    en: "I don't see an upcoming booking for you. Would you like to make one?",
    hi: "Aapki koi aane wali booking nahi dikh rahi. Nayi booking karein?",
  },
  apptInfo: {
    en: "You're booked for {service} with {provider}, {when}. Code {code}.",
    hi: "Aapki booking hai: {service}, {provider} ke saath, {when}. Code {code}.",
  },
  which: { en: "You have more than one booking. Which one?", hi: "Aapki ek se zyada booking hain. Kaun si?" },
  cancelAsk: {
    en: "Your {service} is {when}. Would you rather move it to another time, or cancel it?",
    hi: "Aapka {service} {when} hai. Kisi aur time par shift karein, ya cancel karein?",
  },
  cancelDone: {
    en: "Done, your {service} {when} is cancelled. Whenever you're ready to rebook, just message me.",
    hi: "Ho gaya, aapka {service} ({when}) cancel hai. Jab dobara aana ho, bas message kar dijiye.",
  },
  cancelKeep: { en: "No problem, I've kept your booking as it is.", hi: "Theek hai, booking waise hi rakhi hai." },
  reschedStart: {
    en: "Sure, let's move your {service}. What day suits you?",
    hi: "Zaroor, {service} shift karte hain. Kaun sa din theek rahega?",
  },
  reschedDone: {
    en: "All set. Your {service} is now {when} with {provider}. Same code, {code}.",
    hi: "Ho gaya. Aapka {service} ab {when}, {provider} ke saath hai. Code wahi hai, {code}.",
  },
  confirmDone: {
    en: "Thank you, you're confirmed for {when}. See you then!",
    hi: "Dhanyavaad, {when} ke liye confirm hai. Milte hain!",
  },
  lateDone: {
    en: "Thanks for telling us. I've let {provider} know. If you'd be more than 15 minutes late, we may need to move you.",
    hi: "Batane ke liye dhanyavaad. Maine {provider} ko bata diya hai. 15 minute se zyada der ho to time badalna pad sakta hai.",
  },
  offerNo: {
    en: "No problem, thanks for letting me know. I'll keep you on the waitlist for another time.",
    hi: "Koi baat nahi. Main aapko waitlist mein rakhti hoon.",
  },
  offerGone: {
    en: "That slot has just been taken, sorry. Shall I look for another time?",
    hi: "Woh slot abhi kisi ne le liya. Koi aur time dekhoon?",
  },
  offerYes: {
    en: "It's yours. {service} {when} with {provider}. Your code is {code}.",
    hi: "Slot aapka hua. {service}, {when}, {provider} ke saath. Code {code}.",
  },
  ratingHigh: {
    en: "Thank you, that's lovely to hear! If you have a minute, a Google review helps other patients find us.",
    hi: "Bahut dhanyavaad! Ek minute ho to Google par review likh dijiye, doosre patients ko madad milti hai.",
  },
  ratingLow: {
    en: "Thank you for being honest, and I'm sorry we fell short. The clinic manager will read this and follow up with you.",
    hi: "Sach batane ke liye dhanyavaad, kami ke liye maafi. Manager yeh padhkar aapse khud baat karenge.",
  },
  priceOne: { en: "{service} is {price}. {blurb}", hi: "{service} ka charge {price} hai. {blurb}" },
  priceNudge: { en: "Would you like me to find you a time?", hi: "Kya main aapke liye time dekhoon?" },
  menu: { en: "Here's what we do:\n{lines}\n\nWhich one are you interested in?", hi: "Hamari services:\n{lines}\n\nAap kis mein interested hain?" },
  duration: { en: "{service} takes about {mins} minutes.", hi: "{service} mein lagbhag {mins} minute lagte hain." },
  downtime: { en: "After {service}: {downtime}", hi: "{service} ke baad: {downtime}" },
  hours: { en: "We're open {hours}. You can book with me any time.", hi: "Hamara time hai: {hours}. Mujhse kabhi bhi book kar sakte hain." },
  objPrice: {
    en: "I understand, it's good to know the options. {payment} {offer}",
    hi: "Main samajhti hoon. {payment} {offer}",
  },
  objPriceNudge: {
    en: "Want me to book a {consult} so you get an exact price first?",
    hi: "Pehle exact price jaanne ke liye {consult} book karoon?",
  },
  objThink: {
    en: "Of course, take your time. I can hold a slot for you, free to move or cancel, so you don't lose the day you want.",
    hi: "Zaroor, aaram se sochiye. Chahein to main ek slot hold kar doon, free mein change ya cancel ho jayega.",
  },
  unsure: {
    en: "Best place to start is a {consult}: {price}, {mins} minutes, and you leave with a clear plan.",
    hi: "Shuruaat {consult} se karna sabse achha hai: {price}, {mins} minute, aur aapko clear plan mil jayega.",
  },
  askService: { en: "Happy to. What would you like to come in for?", hi: "Zaroor. Aapko kis cheez ke liye aana hai?" },
  askDate: { en: "{service}, great. What day suits you?", hi: "{service}, badhiya. Kaun sa din theek rahega?" },
  askDateShort: { en: "What day suits you?", hi: "Kaun sa din theek rahega?" },
  askTime: { en: "{day}: these times are open. Which works?", hi: "{day}: yeh time khaali hain. Kaun sa theek hai?" },
  moreTimes: { en: "{day}: here's everything that's open.", hi: "{day} ko yeh time bhi khaali hain:" },
  closed: { en: "{day}: we're closed. The next days with space are:", hi: "{day} ko clinic band hai. Agle khaali din:" },
  past: { en: "That day has already gone. Which upcoming day works?", hi: "Woh din nikal gaya. Aage ka kaun sa din theek hai?" },
  tooFar: { en: "I can book up to 45 days ahead. Which day in that window works?", hi: "Main 45 din aage tak book kar sakti hoon. Kaun sa din theek hai?" },
  full: {
    en: "{day} is full for {service}. I can do one of these days, or put you on the waitlist.",
    hi: "{day} ko {service} ke liye jagah nahi hai. In dino mein ho sakta hai, ya waitlist mein daal doon.",
  },
  windowNone: { en: "{day}: nothing is open then, but these are:", hi: "{day} ko us time khaali nahi hai, par yeh hain:" },
  taken: { en: "{day}: {time} isn't free. The closest I have:", hi: "{day} ko {time} khaali nahi hai. Sabse paas ke time:" },
  justTaken: { en: "Someone booked that slot a moment ago. {day}, these are still open:", hi: "Woh slot abhi kisi ne book kar liya. {day} ko yeh khaali hain:" },
  askName: { en: "{when} is free. What name should I put it under?", hi: "{when} khaali hai. Kis naam se book karoon?" },
  askNameAgain: { en: "What name should I put the booking under?", hi: "Booking kis naam se karoon?" },
  askContact: {
    en: "Thanks {first}. What mobile number or email should I send the confirmation to?",
    hi: "Dhanyavaad {first}. Confirmation kis mobile number ya email par bhejoon?",
  },
  badContact: {
    en: "That doesn't look like a full number or email. Could you send it again, with all 10 digits?",
    hi: "Number ya email poora nahi lag raha. Poore 10 digit dobara bhejenge?",
  },
  summary: {
    en: "Please check this:\n{service} with {provider}\n{when}\n{name}, {contact}\nPrice: {price}{offer}\n\nShall I book it?",
    hi: "Ek baar dekh lijiye:\n{service}, {provider} ke saath\n{when}\n{name}, {contact}\nCharge: {price}{offer}\n\nBook kar doon?",
  },
  booked: {
    en: "You're booked: {service} with {provider}, {when}. Your code is {code}.",
    hi: "Booking ho gayi: {service}, {provider} ke saath, {when}. Aapka code {code} hai.",
  },
  bookedNext: {
    en: "I'll send a reminder before your visit. To move or cancel, message me or open this link: {link}",
    hi: "Visit se pehle reminder bhejoongi. Change ya cancel karna ho to mujhe message karein ya yeh link kholein: {link}",
  },
  bookedNextEmail: {
    en: "Please keep your code. To move or cancel, message me or open this link: {link}",
    hi: "Apna code sambhal kar rakhiye. Change ya cancel ke liye message karein ya yeh link kholein: {link}",
  },
  changeWhat: { en: "Sure, what should I change?", hi: "Zaroor, kya badalna hai?" },
  waitlisted: {
    en: "You're on the waitlist for {service}. If a slot opens I'll message you first.",
    hi: "Aap {service} ki waitlist mein hain. Slot khulte hi sabse pehle aapko message karoongi.",
  },
  closing: { en: "You're welcome{first}. Have a good day!", hi: "Dhanyavaad{first}. Aapka din shubh ho!" },
  fallback1: {
    en: "Sorry, I didn't quite get that. I can book or change a visit, share prices, or bring in a person.",
    hi: "Maaf kijiye, main samajh nahi paayi. Main booking, price ya kisi se baat karwane mein madad kar sakti hoon.",
  },
  fallback2: {
    en: "I don't want to keep guessing, so I've passed this to our team. They'll reply here.",
    hi: "Main andaza nahi lagana chahti, isliye team ko bhej diya hai. Woh yahin jawab denge.",
  },
  callReminder: {
    en: "Hi {first}, this is {agent} calling from {clinic}. You have {service} {when}. Will you be there? You can say yes, move it, or cancel.",
    hi: "Namaste {first}, main {clinic} se {agent} bol rahi hoon. {when} aapka {service} hai. Kya aap aa rahe hain? Haan, time badalna hai, ya cancel, bata dijiye.",
  },
  callGreeting: {
    en: "Hello, thanks for calling {clinic}. This is {agent}. What can I help you with today?",
    hi: "Namaste, {clinic} mein aapka swagat hai. Main {agent} bol rahi hoon. Bataiye, kya madad karoon?",
  },
  callBye: { en: "Thank you, have a good day.", hi: "Dhanyavaad, aapka din shubh ho." },
  anythingElse: { en: "Anything else I can help with?", hi: "Aur kuch madad chahiye?" },
} satisfies Record<string, Pair>;

export type PhraseKey = keyof typeof P;

export function say(lang: Lang, key: PhraseKey, vars: Record<string, string | number> = {}): string {
  const text = lang === "dv" ? DV[key] : P[key][lang];
  return text.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/** Quick-reply labels. */
export const Q = {
  book: { en: "Book a visit", hi: "Appointment book karna hai" },
  prices: { en: "Treatments and prices", hi: "Services aur price" },
  unsure: { en: "I'm not sure what I need", hi: "Samajh nahi aa raha kya karwaoon" },
  manage: { en: "Change my booking", hi: "Meri booking change karni hai" },
  person: { en: "Talk to a person", hi: "Kisi se baat karni hai" },
  yesBook: { en: "Yes, book it", hi: "Haan, book kar do" },
  change: { en: "Change something", hi: "Kuch badalna hai" },
  changeDay: { en: "Different day", hi: "Dusra din" },
  changeTime: { en: "Different time", hi: "Dusra time" },
  changeService: { en: "Different treatment", hi: "Dusri service" },
  move: { en: "Move it", hi: "Shift karo" },
  cancel: { en: "Cancel it", hi: "Cancel karo" },
  keep: { en: "Keep it", hi: "Rehne do" },
  more: { en: "Other times", hi: "Aur time" },
  otherDay: { en: "Another day", hi: "Dusre din" },
  waitlist: { en: "Join the waitlist", hi: "Waitlist mein daal do" },
  yes: { en: "Yes please", hi: "Haan ji" },
  no: { en: "No thanks", hi: "Nahi, rehne do" },
  thanks: { en: "That's all, thanks", hi: "Bas itna hi, dhanyavaad" },
  confirm: { en: "Confirm", hi: "Confirm" },
  resched: { en: "Reschedule", hi: "Reschedule" },
  bookService: { en: "Book {service}", hi: "{service} book karo" },
  holdSlot: { en: "Hold a slot for me", hi: "Slot book kar do" },
} satisfies Record<string, Pair>;

export function chip(lang: Lang, key: keyof typeof Q, vars: Record<string, string> = {}): string {
  const text = lang === "dv" ? DVQ[key] : Q[key][lang];
  return text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
}
