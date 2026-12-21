# Rasoi — corporate canteen system

Live demo: **https://canteen-os-demo.vercel.app** (sample data, demo mode on)

Ek system poore canteen ke liye: ordering, billing, KOT, payments, employees/wallet, menu + live availability, aur sales analytics. 24×7 office (BPO / call-centre) ke hisaab se banaya hai — menu shift ke saath badalta hai (breakfast → lunch → snacks → dinner → night shift).

## Screens aur demo logins

Demo me **do outlets** hain: Tower B Canteen (bada) aur Tower D Café (chhota, apna menu).

| Screen | Link | Login |
|---|---|---|
| Launcher (sab screens + app QR) | `/` | — |
| Owner / manager console | `/manage` | Owner PIN **1234** (har outlet pe chalta hai) |
| Billing counter (POS) | `/pos` | Tower B **1111** · Tower D **3333** |
| Kitchen display (KOT) | `/kitchen` | Tower B **2222** · Tower D **4444** |
| Token screen (TV) | `/tv?outlet=1` | koi login nahi (outlet chuno) |
| Employee app (phone) | `/app` | **E10001** / PIN **1234** |

Login page pe pehle **outlet** chuno, phir PIN. Device yaad rakhta hai kaunse outlet pe hai. "Tap to fill" se demo PIN bhar jaata hai.
**PIN hi screen decide karta hai:** counter PIN se POS, kitchen PIN se kitchen, owner PIN se sab. Ek outlet ka PIN doosre outlet pe nahi chalta. Galat PIN: ek outlet pe 10 baar ya saare outlets milaake 30 baar galat hone pe 15 min lock.

## Self-order kiosk (`/kiosk`)

Counter pe ek tablet: log khud order karte hain, cashier ki line nahi.
- Staff ek baar `/kiosk` khole → counter PIN (**1111**) ya manager PIN → kiosk chalu. Is tablet se POS/manager kabhi nahi khulta.
- Customer: "Touch to start" → menu (sirf abhi ki shift ka, bade cards) → Checkout → **Pay at the counter** (guest bhi; screen pe amount wala UPI QR aata hai) ya **Canteen wallet** (employee ID + PIN pad) → bada token → 30 sec me agla customer.
- 90 sec koi touch nahi toh adha order apne aap clear.
- Band karna: logo pe 5 baar tap → staff PIN.
- Kitchen, POS, Orders me "Kiosk" label ke saath dikhta hai. Pay-at-counter wale ko cashier POS → Orders → "Paid & handed".

## Client ko dikhane ka flow (5 min)

1. `/tv` ko ek alag window / TV pe kholo, `/kitchen` doosri window mein.
2. Phone pe `/` ka QR scan karo → employee app → Swiggy jaisa menu (search, veg/bestseller filters, categories, ratings) → kuch add karo → wallet ya "pay at pickup" → token mil jaata hai → ready hone pe phone buzz → counter se pickup.
3. Kitchen pe ticket turant aata hai (chime ke saath) → *Start cooking* → *Ready*. TV pe token green, phone pe "Ready · walk in now" + vibrate.
4. `/pos` pe counter bill: dish tap → employee search (E10001) → UPI QR / cash change / card / wallet → token + print bill (GST split ke saath).
5. Kitchen → **Availability**: koi dish sold out karo → counter aur app pe turant "Sold out". Batch count (e.g. biryani 14 left) khatam hote hi auto sold-out.
6. `/manage`: aaj vs last week same din, insights (rush hour, low-rated dish, trending), 30-din revenue, payment mix, dish performance + **kal kitna banana hai** (prep forecast), peak-hour heatmap, shift / category / department.
7. Reports: day close (cash/UPI/card match), **wallet spend per employee** CSV, GST summary, dish-wise sales CSV.

Demo mode mein har minute naye sample orders aate rehte hain (dashboard, kitchen, TV zinda dikhte hain). Jo order aap khud touch karte ho woh auto-move nahi hota. Demo ke baad: Manager → Settings → **Reset demo data**.

## Kya-kya hai

- **Ordering:** counter POS + employee mobile app (desk se order, Swiggy-style pickup app: search, filters, "Order again", category jump menu, live token tracking, ratings). Cart refresh ke baad bhi bacha rehta hai; order confirm screen pe bada token; kitchen start karne se pehle employee khud cancel kar sakta hai (wallet refund auto); shift badalne pe cart me galat item ho toh warning; phone pe "Add to Home screen" se app jaisa icon (PWA))
- **Billing:** GST-inclusive prices, CGST/SGST split, thermal-size printable bill, cancel = stock wapas + wallet refund
- **Payments:** UPI QR (amount ke saath), cash (change calculator), card, prepaid wallet, app pe "pay at pickup" (salary deduction nahi hai)
- **KOT / kitchen:** station-wise tickets (hot, tandoor, south, chinese, snacks, beverages), age timer (green/amber/red), item tick, recall
- **Customers:** employee ID, dept, wallet recharge + history, favourites, deactivate. Counter (POS) pe employee select karo → **Top up** → ₹200/500/1000/2000 → UPI/Cash/Card → turant wallet me.
- **Menu:** restaurant jaisa — 14 categories (Breakfast, Soups, Starters, Main Course, Breads, Rice & Biryani, Thalis, Chinese, South Indian, Snacks & Chaat, Sandwiches & Burgers, Hot/Cold drinks, Desserts), 88 dishes, badges (chef's special / spicy / healthy / new), auto Bestseller + rating. Add/edit dish, category, station, prep time, calories, veg/non-veg, kaunsi shift mein milta hai, batch count, live on/off
- **Analytics:** KPIs + insights + charts + dish table + next-day prep forecast
- **Security:** PIN lockout (10 galat = 15 min), signed httpOnly cookies, prices hamesha server se, CSV formula-injection safe

## Look

Ivory + deep emerald + brass, Playfair Display headings, cloche logo. Saare colours `src/app/globals.css` ke `@theme` me — client ka brand colour chahiye toh wahi badlo, poora system badal jayega.

## Tech

Next.js 15 + TypeScript + Tailwind 4, Postgres (local: PGlite in `.data/`, live: Neon `canteen-os-db`, sin1). Raw SQL, zod validation.

```
npm install
npm run dev        # http://localhost:5440 (pehli baar sample data banne mein ~15s)
npm test           # unit tests
npm run typecheck
```

Deploy: `npx vercel@latest deploy --prod --yes --scope chaitanya2002s-projects` (project `canteen-os-demo`). Env: `DATABASE_URL` (Neon integration), `SESSION_SECRET` (sensitive), `DEMO_MODE=1`.

## Multiple outlets (`/manage/outlets`)

- **Kya outlet ka apna hai:** menu aur daam, tokens (har outlet ka #1 se shuru), kitchen screen, kiosk, TV, grocery stock, supplier bills, counter/kitchen PIN, UPI aur FSSAI.
- **Kya sab ka ek hai:** employees aur unka **wallet** (Tower D pe recharge, Tower B pe kha lo), owner PIN, brand/GST settings.
- **Owner:** left me outlet switcher. "All outlets" pe dashboard, orders, reports sab outlets ka total (orders table me outlet column). Menu aur grocery edit ke liye ek outlet chunna padta hai.
- **Outlets page:** har outlet ki sales, avg bill, app %, rating, aaj ki sale, kitchen me kitne order, food cost %, waste, low stock, supplier udhaar. Ek table me.
- **Naya outlet:** naam, jagah, counter + kitchen PIN. Kisi purane outlet ka menu copy kar sakte ho, aur grocery list bhi (khaali shelves ke saath). 10–20 outlets bhi isi tarah.
- Employee app me upar outlet chuno ("Pickup from ▾"). Cart outlet badalne pe khaali hota hai (har outlet ka menu alag).

## Grocery stock (`/manage/inventory`)

- Har outlet ka raw material: atta, chawal, dal, tel, sabzi, doodh, chicken, boxes, gas cylinder.
- **Purchase bill:** supplier, date, bill no, paid ya udhaar. Har line me quantity aur rate ya amount (doosra apne aap bharta hai). Stock badhta hai, item last rate aur supplier yaad rakhta hai.
- **Update:** kitchen me kitna use hua, kitna waste hua, ya shelf gin ke stock sahi karo (count). Stock se zyada use mana hai.
- **Low stock:** minimum se neeche aate hi alert (dashboard pe bhi). Shopping list supplier ke hisaab se, WhatsApp pe bhejo ya "Bought these" se seedha bill.
- **Bills & suppliers:** month/supplier filter, "mark paid", galat bill delete (jo stock use ho chuka ho uska nahi). Purchase register CSV accountant ke liye.
- **Numbers:** stock value, mahine ki kharidari, kitchen me use (cost pe), **food cost %** (use ÷ sale), waste, supplier dues. Har item ka "kitne din chalega".

## Go-live checklist (real canteen)

- `DEMO_MODE` hatao (demo PINs, sample traffic aur Reset button band ho jaate hain), naya Neon DB, `SESSION_SECRET` naya
- Settings mein brand name, GST %, **GSTIN**; owner PIN badlo. Outlets page pe har outlet ka naam, jagah, UPI, **FSSAI**, counter aur kitchen PIN
- Employees import (HRMS CSV / SSO se login — next phase), sample data hatana
- Thermal printer (80 mm) pe bill print test; TV ke liye `/tv` full-screen
- Har outlet ka opening grocery stock (Count) aur minimums daalo
- Optional next: payment gateway se app me wallet recharge, recipe se automatic stock kam hona

## Dish photos

Saari 88 dishes ki photos Wikimedia Commons se hain (free licences: CC BY / BY-SA / CC0). Map `src/lib/dish-photos.ts` me hai, credits `/credits` page pe (home footer me link). Client ki apni photos aayen to us file me `src` badal do; jis dish ki entry nahi hai uska emoji dikhta hai.

## Hindi / English, combos, ready notifications

- **हिंदी / English:** app, kiosk, POS aur kitchen ke header me button. Choice cookie `co_lang` me save hoti hai (har device apni). Hindi `src/lib/i18n.ts` me hai; English text hi key hai, jo string wahan nahi hai woh English me dikhti hai. Dish ke naam English hi rehte hain.
- **Order again:** app me "Your last order" card + Past orders me har order pe button. Jo dish abhi nahi mil rahi woh skip hoti hai aur cart me message aata hai.
- **Quick combos:** `src/lib/combos.ts` (jaise Chai + Samosa). Normal daam ka total, koi discount nahi, isliye billing/GST same. Sirf woh combo dikhta hai jiski har dish abhi shift me aur stock me ho. App + kiosk me.
- **Ready notification (Web Push):** kitchen "Ready" dabaye to employee ke phone pe notification, app band ho tab bhi. Env: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (Vercel production me set), optional `VAPID_SUBJECT`. Local ke liye `.env.development.local` (git me nahi). Android/desktop Chrome pe seedha; iPhone pe pehle "Add to Home Screen", phir wahan se app kholna padta hai (iOS 16.4+). Server sirf asli push services (Google/Mozilla/Apple/Microsoft) pe bhejta hai.
- Kitchen me naye order pe awaaz pehle se thi (bell button se on/off).
