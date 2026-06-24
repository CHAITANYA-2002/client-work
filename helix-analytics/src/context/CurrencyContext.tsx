import { createContext, useContext, useState, ReactNode } from 'react';

type Currency = 'USD' | 'INR';

interface CurrencyContextType {
  currency: Currency;
  currencyLower: 'usd' | 'inr';
  setCurrency: (currency: Currency) => void;
  formatAmount: (amountInSmallestUnit: number) => string;
}

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined);

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrency] = useState<Currency>('USD');

  const currencyLower = currency.toLowerCase() as 'usd' | 'inr';

  // Format amount in the selected currency's locale — NO conversion
  // The amount must already be in the correct currency's smallest unit (cents for USD, paisa for INR)
  const formatAmount = (amountInSmallestUnit: number): string => {
    const amount = amountInSmallestUnit / 100;

    if (currency === 'USD') {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(amount);
    } else {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(amount);
    }
  };

  return (
    <CurrencyContext.Provider value={{ currency, currencyLower, setCurrency, formatAmount }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  const context = useContext(CurrencyContext);
  if (context === undefined) {
    throw new Error('useCurrency must be used within a CurrencyProvider');
  }
  return context;
}
