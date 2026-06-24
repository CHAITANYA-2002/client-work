import { useState, useEffect } from 'react';
import type { ContactDetail, ContactStatus, ContactSource } from '../../types';
import { updateContact } from '../../api/crm';

interface EditContactModalProps {
  open: boolean;
  contact: ContactDetail;
  onClose: () => void;
  onUpdated: () => void;
}

const STATUS_OPTIONS: { value: ContactStatus; label: string }[] = [
  { value: 'lead', label: 'Lead' },
  { value: 'prospect', label: 'Prospect' },
  { value: 'customer', label: 'Customer' },
  { value: 'churned', label: 'Churned' },
];

const SOURCE_LABELS: Record<ContactSource, string> = {
  stripe: 'Stripe',
  manual: 'Manual',
  live_chat: 'Live Chat',
  demo_request: 'Demo Request',
  referral: 'Referral',
  other: 'Other',
};

export default function EditContactModal({ open, contact, onClose, onUpdated }: EditContactModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneSecondary, setPhoneSecondary] = useState('');
  const [company, setCompany] = useState('');
  const [status, setStatus] = useState<ContactStatus>('lead');
  const [engagementScore, setEngagementScore] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [addressCity, setAddressCity] = useState('');
  const [addressState, setAddressState] = useState('');
  const [addressPostalCode, setAddressPostalCode] = useState('');
  const [addressCountry, setAddressCountry] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && contact) {
      setName(contact.name || '');
      setEmail(contact.email || '');
      setPhone(contact.phone || '');
      setPhoneSecondary(contact.phone_secondary || '');
      setCompany(contact.company || '');
      setStatus(contact.status);
      setEngagementScore(contact.engagement_score !== null ? String(contact.engagement_score) : '');
      setNotes(contact.notes || '');
      setAddressLine1(contact.billing_address_line1 || '');
      setAddressLine2(contact.billing_address_line2 || '');
      setAddressCity(contact.billing_address_city || '');
      setAddressState(contact.billing_address_state || '');
      setAddressPostalCode(contact.billing_address_postal_code || '');
      setAddressCountry(contact.billing_address_country || '');
      setLoading(false);
      setError('');
    }
  }, [open, contact]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await updateContact(contact.id, {
        name: name || undefined,
        email: email || undefined,
        phone: phone || undefined,
        phone_secondary: phoneSecondary || undefined,
        company: company || undefined,
        status,
        engagement_score: engagementScore ? Number(engagementScore) : null,
        notes: notes || undefined,
        billing_address_line1: addressLine1 || undefined,
        billing_address_line2: addressLine2 || undefined,
        billing_address_city: addressCity || undefined,
        billing_address_state: addressState || undefined,
        billing_address_postal_code: addressPostalCode || undefined,
        billing_address_country: addressCountry || undefined,
      });
      onUpdated();
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to update contact';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const inputClass = 'w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent';

  return (
    <>
      <div className="fixed inset-0 bg-black/40 z-50" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div
          className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <h3 className="text-lg font-semibold text-neutral-900 mb-4">Edit Contact</h3>

          {error && (
            <div className="mb-4 rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Name</label>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Email</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Phone</label>
                <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Phone (Secondary)</label>
                <input type="tel" value={phoneSecondary} onChange={(e) => setPhoneSecondary(e.target.value)} className={inputClass} />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1">Company</label>
              <input type="text" value={company} onChange={(e) => setCompany(e.target.value)} className={inputClass} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Status</label>
                <select value={status} onChange={(e) => setStatus(e.target.value as ContactStatus)} className={inputClass}>
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Engagement (1-5)</label>
                <select value={engagementScore} onChange={(e) => setEngagementScore(e.target.value)} className={inputClass}>
                  <option value="">Not scored</option>
                  <option value="1">1 - Cold</option>
                  <option value="2">2 - Low</option>
                  <option value="3">3 - Moderate</option>
                  <option value="4">4 - Engaged</option>
                  <option value="5">5 - Champion</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1">
                Source <span className="text-neutral-400 font-normal">(read-only)</span>
              </label>
              <input type="text" value={SOURCE_LABELS[contact.source] || contact.source} disabled className={`${inputClass} bg-neutral-50 text-neutral-500`} />
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1">Notes</label>
              <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
            </div>

            <details className="group">
              <summary className="text-sm font-medium text-neutral-700 cursor-pointer select-none">
                Billing Address
              </summary>
              <div className="space-y-3 mt-3">
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">Address Line 1</label>
                  <input type="text" value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="block text-xs text-neutral-500 mb-1">Address Line 2</label>
                  <input type="text" value={addressLine2} onChange={(e) => setAddressLine2(e.target.value)} className={inputClass} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-neutral-500 mb-1">City</label>
                    <input type="text" value={addressCity} onChange={(e) => setAddressCity(e.target.value)} className={inputClass} />
                  </div>
                  <div>
                    <label className="block text-xs text-neutral-500 mb-1">State</label>
                    <input type="text" value={addressState} onChange={(e) => setAddressState(e.target.value)} className={inputClass} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-neutral-500 mb-1">Postal Code</label>
                    <input type="text" value={addressPostalCode} onChange={(e) => setAddressPostalCode(e.target.value)} className={inputClass} />
                  </div>
                  <div>
                    <label className="block text-xs text-neutral-500 mb-1">Country</label>
                    <input type="text" value={addressCountry} onChange={(e) => setAddressCountry(e.target.value)} className={inputClass} placeholder="US, IN, etc." maxLength={2} />
                  </div>
                </div>
              </div>
            </details>

            <div className="flex gap-2 pt-4">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-2 bg-neutral-900 text-white rounded-lg text-sm font-medium hover:bg-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Saving...' : 'Save Changes'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-neutral-100 text-neutral-700 rounded-lg text-sm font-medium hover:bg-neutral-200"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
