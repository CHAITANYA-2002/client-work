import type { ContactSource } from '../../types';

const SOURCE_STYLES: Record<ContactSource, string> = {
  stripe: 'bg-violet-100 text-violet-700',
  manual: 'bg-neutral-100 text-neutral-600',
  live_chat: 'bg-cyan-100 text-cyan-700',
  demo_request: 'bg-primary-100 text-primary-700',
  referral: 'bg-emerald-100 text-emerald-700',
  other: 'bg-neutral-100 text-neutral-600',
};

const SOURCE_LABELS: Record<ContactSource, string> = {
  stripe: 'Stripe',
  manual: 'Manual',
  live_chat: 'Live Chat',
  demo_request: 'Demo',
  referral: 'Referral',
  other: 'Other',
};

export default function SourceBadge({ source }: { source: ContactSource }) {
  return (
    <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${SOURCE_STYLES[source] || SOURCE_STYLES.other}`}>
      {SOURCE_LABELS[source] || source}
    </span>
  );
}
