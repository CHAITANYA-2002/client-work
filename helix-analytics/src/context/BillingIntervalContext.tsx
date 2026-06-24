import { createContext, useContext, useState, ReactNode } from 'react';

export type BillingInterval = 'all' | 'monthly' | 'half_yearly' | 'yearly';

interface BillingIntervalContextType {
  billingInterval: BillingInterval;
  setBillingInterval: (interval: BillingInterval) => void;
  getIntervalLabel: (interval: BillingInterval) => string;
}

const BillingIntervalContext = createContext<BillingIntervalContextType | undefined>(undefined);

const intervalLabels: Record<BillingInterval, string> = {
  all: 'All',
  monthly: 'Monthly',
  half_yearly: 'Half-Yearly',
  yearly: 'Yearly',
};

export function BillingIntervalProvider({ children }: { children: ReactNode }) {
  const [billingInterval, setBillingInterval] = useState<BillingInterval>('all');

  const getIntervalLabel = (interval: BillingInterval): string => {
    return intervalLabels[interval] || interval;
  };

  return (
    <BillingIntervalContext.Provider value={{ billingInterval, setBillingInterval, getIntervalLabel }}>
      {children}
    </BillingIntervalContext.Provider>
  );
}

export function useBillingInterval() {
  const context = useContext(BillingIntervalContext);
  if (context === undefined) {
    throw new Error('useBillingInterval must be used within a BillingIntervalProvider');
  }
  return context;
}
