# Accrova

Revenue and customers in one place, for businesses that are paid every month. Accrova shows what you earn, what changed,
who to call, and gives the team one desk for leads, invoices, messages, chats and cases.

Live: https://chaitanya-2002.github.io/client-work/accrova/

![The Accrova overview](docs/assets/overview.jpg)

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test
npm run build
```

## Screens

| Group | Screens |
| --- | --- |
| Home | **Overview** with key figures, charts, a movement chart and month comparison. **Today** with tasks and everything due now. |
| Sales | **Pipeline** for enquiries, sign-ups, trials and win-back, as a drag-and-drop board or a table. **Inbox**, **Live chat** and **Activity**. |
| Customers | **Customers** with history, invoices, cases and messages for each. **Renewals** with who to call first. **Cases**. |
| Revenue | **Subscriptions**, **Invoices**, **Plans**, **Movements**, **Retention** and a 12-month **Forecast**. |
| Setup | **Rules** that open cases, **Data check**, **Team**, CSV **Import** and **Settings**. |

Everywhere: Ctrl+K search, rupees or dollars, light and dark mode, five colours, sortable tables with column choice,
bulk actions and CSV export.

## It is a demo

The company, shops and people are made up. Nothing is sent and no money moves: emails, chats, reminders and payments are
only recorded in your browser. The dollar rate is one you set in Settings, and there are no passwords. Settings can reset
the demo work.

## Your own data

One row for each change: `date,customer,plan,monthly`. Use `0` when someone leaves. The file is read in the browser and
kept there. Revenue, customers, subscriptions, plans, retention and forecast then use it. Leads, messages and cases start
empty, and renewals stay empty because the CSV has no renewal dates.

## Where things are

- `src/lib/` works out the money: months, key figures, retention and forecast.
- `src/desk/` holds the team's work: leads, invoices, cases, chats, the rules and every change to them.
- `src/pages/` has the revenue screens, and `src/pages/work/` the team screens.
- `src/ui/` has the table, side panel, charts and search. There is no backend, UI library or chart library.

Lead scores, next steps and worries come from fixed rules that are shown on screen, not from AI. The font is Hanken
Grotesk, under the SIL Open Font License.
