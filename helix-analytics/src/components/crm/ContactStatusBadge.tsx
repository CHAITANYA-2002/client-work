import type { ContactStatus } from '../../types';

const STATUS_STYLES: Record<ContactStatus, string> = {
  lead: 'bg-blue-100 text-blue-700',
  prospect: 'bg-purple-100 text-purple-700',
  customer: 'bg-emerald-100 text-emerald-700',
  churned: 'bg-neutral-100 text-neutral-600',
};

const STATUS_LABELS: Record<ContactStatus, string> = {
  lead: 'Lead',
  prospect: 'Prospect',
  customer: 'Customer',
  churned: 'Churned',
};

export default function ContactStatusBadge({ status }: { status: ContactStatus }) {
  return (
    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLES[status] || STATUS_STYLES.lead}`}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}
