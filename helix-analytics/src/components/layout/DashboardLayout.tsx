import React from 'react';
import type { HealthStatus } from '../../types';

interface DashboardLayoutProps {
  children: React.ReactNode;
  health: HealthStatus | null;
}

export function DashboardLayout({
  children,
  health: _health,
}: DashboardLayoutProps) {
  return (
    <div className="p-6">
      {children}
    </div>
  );
}
