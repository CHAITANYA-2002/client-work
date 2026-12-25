import type { Page } from './route'

export interface NavItem {
  page: Page
  label: string
  hint: string
}

export const NAV: { group: string; items: NavItem[] }[] = [
  { group: 'Home', items: [
    { page: 'overview', label: 'Overview', hint: 'Key figures and charts' },
    { page: 'today', label: 'Today', hint: 'What needs someone now' },
  ] },
  { group: 'Sales', items: [
    { page: 'pipeline', label: 'Pipeline', hint: 'Enquiries, sign-ups, trials, win-back' },
    { page: 'inbox', label: 'Inbox', hint: 'Email' },
    { page: 'chats', label: 'Live chat', hint: 'Chats and ratings' },
    { page: 'activity', label: 'Activity', hint: 'Calls, notes and replies' },
  ] },
  { group: 'Customers', items: [
    { page: 'customers', label: 'Customers', hint: 'Who pays what' },
    { page: 'renewals', label: 'Renewals', hint: 'Who to call first' },
    { page: 'cases', label: 'Cases', hint: 'Problems to solve' },
  ] },
  { group: 'Revenue', items: [
    { page: 'subscriptions', label: 'Subscriptions', hint: 'Plans, status and next bill' },
    { page: 'invoices', label: 'Invoices', hint: 'Paid, open and late' },
    { page: 'plans', label: 'Plans', hint: 'What each plan brings in' },
    { page: 'movements', label: 'Movements', hint: 'Every change, month by month' },
    { page: 'retention', label: 'Retention', hint: 'Who stayed' },
    { page: 'forecast', label: 'Forecast', hint: 'The next 12 months' },
  ] },
  { group: 'Setup', items: [
    { page: 'rules', label: 'Rules', hint: 'When to open a case' },
    { page: 'check', label: 'Data check', hint: 'Does everything add up' },
    { page: 'team', label: 'Team', hint: 'People and roles' },
    { page: 'import', label: 'Import', hint: 'Use your own data' },
    { page: 'settings', label: 'Settings', hint: 'Colour, currency and reset' },
  ] },
]

export const PAGES_IN_NAV: NavItem[] = NAV.flatMap((g) => g.items)
