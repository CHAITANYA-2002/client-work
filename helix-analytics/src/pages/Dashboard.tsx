import { useState } from 'react';
import { CustomerMovementTable } from '../components/metrics/CustomerMovementTable';
import { MrrWaterfallChart } from '../components/metrics/MrrWaterfallChart';
import { MetricLineChart } from '../components/metrics/MetricLineChart';
import { StatusBreakdownCard } from '../components/metrics/StatusBreakdownCard';
import { TopCustomersList } from '../components/metrics/TopCustomersList';
import { SummaryCard } from '../components/metrics/SummaryCard';
import { TrialFunnelChart } from '../components/metrics/TrialFunnelChart';
import {
  useRevenueSummary,
  useCustomerMovement,
  useGrossVolume,
  useNetVolume,
  useNewCustomers,
  useActiveSubscribers,
  useSuccessfulPayments,
  useSpendPerCustomer,
  usePaymentsSummary,
  useInvoicesSummary,
  useTopCustomers,
  useTrialFunnel,
} from '../hooks/useDashboardMetrics';
import { useCurrency } from '../context/CurrencyContext';
import { useBillingInterval } from '../context/BillingIntervalContext';
import { useDashboardFilters } from '../context/DashboardFiltersContext';
import type { CustomerMovementEntry } from '../types';

// ─── Helpers ──────────────────────────────────────────────────────

function pctChange(current: number, previous: number): number | undefined {
  if (!previous && !current) return undefined;
  if (previous === 0) return current > 0 ? 100 : -100;
  return ((current - previous) / Math.abs(previous)) * 100;
}

// ─── Dashboard ────────────────────────────────────────────────────

export default function Dashboard() {
  const { formatAmount, currencyLower, currency } = useCurrency();
  const { billingInterval } = useBillingInterval();
  const {
    granularity,
    dateFrom,
    dateTo,
    compareMode,
    comparisonDateFrom,
    comparisonDateTo,
  } = useDashboardFilters();

  const [topCustPeriodMode, setTopCustPeriodMode] = useState<'all_time' | 'this_period'>('this_period');

  // ── Params ──
  const dashboardParams = {
    dateFrom,
    dateTo,
    currency: currencyLower,
    granularity,
    billingInterval,
  };

  const comparisonParams =
    compareMode !== 'none' && comparisonDateFrom && comparisonDateTo
      ? {
          dateFrom: comparisonDateFrom,
          dateTo: comparisonDateTo,
          currency: currencyLower,
          granularity,
          billingInterval,
        }
      : null;

  const isComparing = comparisonParams !== null;
  const compParams = comparisonParams ?? dashboardParams;

  const changeLabel =
    compareMode === 'same_period_last_year' ? 'vs last year' : 'vs prev period';

  // ── Primary Data ──
  const { data: grossVolume, loading: gvLoading } = useGrossVolume(dashboardParams);
  const { data: netVolume, loading: nvLoading } = useNetVolume(dashboardParams);
  const { data: newCustomers, loading: ncLoading } = useNewCustomers(dashboardParams);
  const { data: activeSubscribers, loading: asLoading } = useActiveSubscribers(dashboardParams);
  const { data: successfulPayments, loading: spLoading } = useSuccessfulPayments(dashboardParams);
  const { data: spendPerCustomer, loading: spcLoading } = useSpendPerCustomer(dashboardParams);
  const { data: paymentsSummary, loading: paymentsLoading } = usePaymentsSummary(dashboardParams);
  const { data: invoicesSummary, loading: invoicesLoading } = useInvoicesSummary(dashboardParams);
  const { data: topCustomers, loading: topCustLoading } = useTopCustomers(dashboardParams, topCustPeriodMode);
  const { data: revenue, loading: revLoading } = useRevenueSummary(dashboardParams);
  const { data: movement, loading: movLoading } = useCustomerMovement(dashboardParams);
  const { data: trialFunnel, loading: tfLoading } = useTrialFunnel(dashboardParams);

  // ── Comparison Data (always called — React rules; params fallback to primary when not comparing) ──
  const { data: grossVolumeComp } = useGrossVolume(compParams);
  const { data: netVolumeComp } = useNetVolume(compParams);
  const { data: newCustomersComp } = useNewCustomers(compParams);
  const { data: activeSubscribersComp } = useActiveSubscribers(compParams);
  const { data: successfulPaymentsComp } = useSuccessfulPayments(compParams);
  const { data: spendPerCustomerComp } = useSpendPerCustomer(compParams);
  const { data: revenueComp } = useRevenueSummary(compParams);
  const { data: movementComp } = useCustomerMovement(compParams);

  // ── Computed MRR Aggregates ──
  const newMrr = (movement?.fully_new.total_mrr || 0) + (movement?.upgraded.total_mrr_gain || 0);
  const lostMrr =
    (movement?.fully_gone.total_mrr_lost || 0) +
    (movement?.downgraded.total_mrr_loss || 0) +
    (movement?.came_and_left.total_mrr || 0);
  const netMrr = newMrr - lostMrr;

  const prevNewMrr = isComparing
    ? (movementComp?.fully_new.total_mrr || 0) + (movementComp?.upgraded.total_mrr_gain || 0)
    : 0;
  const prevLostMrr = isComparing
    ? (movementComp?.fully_gone.total_mrr_lost || 0) +
      (movementComp?.downgraded.total_mrr_loss || 0) +
      (movementComp?.came_and_left.total_mrr || 0)
    : 0;
  const prevNetMrr = prevNewMrr - prevLostMrr;

  // ── Formatters ──
  const fmtMrr = (val: number) => formatAmount(val);
  const fmtDate = (d: string) => {
    const date = new Date(d);
    return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
  };

  // ── Column definitions for customer movement tables ──
  const nameCol = {
    key: 'name',
    label: 'Customer',
    render: (e: CustomerMovementEntry) => (
      <div>
        <div className="font-medium text-neutral-900 dark:text-neutral-100 truncate max-w-[200px]">
          {e.name || 'Unknown'}
        </div>
        <div className="text-xs text-neutral-400 dark:text-neutral-500 truncate max-w-[200px]">
          {e.email}
        </div>
      </div>
    ),
  };

  const mrrCol = (label: string) => ({
    key: 'mrr',
    label,
    align: 'right' as const,
    render: (e: CustomerMovementEntry) => (
      <span className="font-medium text-neutral-900 dark:text-neutral-100 tabular-nums">
        {fmtMrr(e.mrr)}
      </span>
    ),
  });

  const planChangeCol = {
    key: 'plan_change',
    label: 'Plan Change',
    align: 'right' as const,
    render: (e: CustomerMovementEntry) => (
      <div className="text-right tabular-nums">
        <span className="text-neutral-400 dark:text-neutral-500">{fmtMrr(e.mrr)}</span>
        <span className="text-neutral-300 dark:text-neutral-600 mx-1">&rarr;</span>
        <span className="font-medium text-neutral-900 dark:text-neutral-100">
          {fmtMrr(e.new_mrr || 0)}
        </span>
      </div>
    ),
  };

  const mrrDiffCol = (isGain: boolean) => ({
    key: 'mrr_diff',
    label: isGain ? 'MRR Gain' : 'MRR Loss',
    align: 'right' as const,
    render: (e: CustomerMovementEntry) => {
      const diff = Math.abs((e.new_mrr || 0) - e.mrr);
      return (
        <span
          className={`font-medium tabular-nums ${
            isGain
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-rose-600 dark:text-rose-400'
          }`}
        >
          {isGain ? '+' : '-'}
          {fmtMrr(diff)}
        </span>
      );
    },
  });

  const dateCol = (label: string) => ({
    key: 'date',
    label,
    align: 'right' as const,
    render: (e: CustomerMovementEntry) => (
      <span className="text-neutral-500 dark:text-neutral-400 text-xs tabular-nums">
        {fmtDate(e.date)}
      </span>
    ),
  });

  return (
    <div className="p-6 space-y-6">
      {/* Page header */}
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-100">Overview</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">Revenue, payments and customer health at a glance</p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 border border-primary-100 dark:border-primary-800">
          <span className="w-1.5 h-1.5 rounded-full bg-primary-500" />
          {currency} pool
        </span>
      </div>

      {/* ═══════════════════════════════════════════════════════════
          SECTION A — KPI Summary Cards
          ═══════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <SummaryCard
          title="Gross Volume"
          value={grossVolume?.total ?? 0}
          change={isComparing ? pctChange(grossVolume?.total ?? 0, grossVolumeComp?.total ?? 0) : undefined}
          changeLabel={changeLabel}
          format="currency"
          currency={currency}
          loading={gvLoading}
          series={grossVolume?.series}
          tooltip="Total payments collected (before refunds) in this period"
        />
        <SummaryCard
          title="Net Volume"
          value={netVolume?.total ?? 0}
          change={isComparing ? pctChange(netVolume?.total ?? 0, netVolumeComp?.total ?? 0) : undefined}
          changeLabel={changeLabel}
          format="currency"
          currency={currency}
          loading={nvLoading}
          series={netVolume?.series}
          tooltip="Total payments minus refunds in this period"
        />
        <SummaryCard
          title="Successful Payments"
          value={successfulPayments?.total ?? 0}
          change={isComparing ? pctChange(successfulPayments?.total ?? 0, successfulPaymentsComp?.total ?? 0) : undefined}
          changeLabel={changeLabel}
          format="number"
          loading={spLoading}
          series={successfulPayments?.series}
          tooltip="Number of paid invoices in this period"
        />
        <SummaryCard
          title="New Customers"
          value={newCustomers?.total ?? 0}
          change={isComparing ? pctChange(newCustomers?.total ?? 0, newCustomersComp?.total ?? 0) : undefined}
          changeLabel={changeLabel}
          format="number"
          loading={ncLoading}
          series={newCustomers?.series}
          tooltip="Customers who started a subscription in this period"
        />
        <SummaryCard
          title="Active Subscribers"
          value={activeSubscribers?.total ?? 0}
          change={isComparing ? pctChange(activeSubscribers?.total ?? 0, activeSubscribersComp?.total ?? 0) : undefined}
          changeLabel={changeLabel}
          format="number"
          loading={asLoading}
          series={activeSubscribers?.series}
          tooltip="Total active and trialing subscriptions"
        />
        <SummaryCard
          title="Avg Spend / Customer"
          value={spendPerCustomer?.average ?? 0}
          change={isComparing ? pctChange(spendPerCustomer?.average ?? 0, spendPerCustomerComp?.average ?? 0) : undefined}
          changeLabel={changeLabel}
          format="currency"
          currency={currency}
          loading={spcLoading}
          series={spendPerCustomer?.series}
          tooltip="Average revenue per unique paying customer"
        />
      </div>

      {/* ═══════════════════════════════════════════════════════════
          SECTION B — Revenue Charts
          ═══════════════════════════════════════════════════════════ */}
      <SectionLabel label="Revenue Trends" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <MetricLineChart
          title="Gross Volume"
          value={formatAmount(grossVolume?.total ?? 0)}
          percentChange={isComparing ? pctChange(grossVolume?.total ?? 0, grossVolumeComp?.total ?? 0) : undefined}
          previousValue={isComparing ? formatAmount(grossVolumeComp?.total ?? 0) : undefined}
          data={grossVolume?.series ?? []}
          comparisonData={isComparing ? grossVolumeComp?.series : undefined}
          loading={gvLoading}
          formatValue={(v) => formatAmount(v)}
          color="#10b981"
          height={200}
        />
        <MetricLineChart
          title="Net Volume"
          value={formatAmount(netVolume?.total ?? 0)}
          percentChange={isComparing ? pctChange(netVolume?.total ?? 0, netVolumeComp?.total ?? 0) : undefined}
          previousValue={isComparing ? formatAmount(netVolumeComp?.total ?? 0) : undefined}
          data={netVolume?.series ?? []}
          comparisonData={isComparing ? netVolumeComp?.series : undefined}
          loading={nvLoading}
          formatValue={(v) => formatAmount(v)}
          color="#7c3aed"
          height={200}
        />
      </div>

      {/* ═══════════════════════════════════════════════════════════
          SECTION C — Key Metrics Mini Charts
          ═══════════════════════════════════════════════════════════ */}
      <SectionLabel label="Key Metrics" />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <MetricLineChart
          title="Successful Payments"
          value={(successfulPayments?.total ?? 0).toLocaleString()}
          percentChange={isComparing ? pctChange(successfulPayments?.total ?? 0, successfulPaymentsComp?.total ?? 0) : undefined}
          previousValue={isComparing ? (successfulPaymentsComp?.total ?? 0).toLocaleString() : undefined}
          data={successfulPayments?.series ?? []}
          comparisonData={isComparing ? successfulPaymentsComp?.series : undefined}
          loading={spLoading}
          formatValue={(v) => v.toLocaleString()}
          color="#f59e0b"
          height={140}
        />
        <MetricLineChart
          title="New Customers"
          value={(newCustomers?.total ?? 0).toLocaleString()}
          percentChange={isComparing ? pctChange(newCustomers?.total ?? 0, newCustomersComp?.total ?? 0) : undefined}
          previousValue={isComparing ? (newCustomersComp?.total ?? 0).toLocaleString() : undefined}
          data={newCustomers?.series ?? []}
          comparisonData={isComparing ? newCustomersComp?.series : undefined}
          loading={ncLoading}
          formatValue={(v) => v.toLocaleString()}
          color="#3b82f6"
          height={140}
        />
        <MetricLineChart
          title="Active Subscribers"
          value={(activeSubscribers?.total ?? 0).toLocaleString()}
          percentChange={isComparing ? pctChange(activeSubscribers?.total ?? 0, activeSubscribersComp?.total ?? 0) : undefined}
          previousValue={isComparing ? (activeSubscribersComp?.total ?? 0).toLocaleString() : undefined}
          data={activeSubscribers?.series ?? []}
          comparisonData={isComparing ? activeSubscribersComp?.series : undefined}
          loading={asLoading}
          formatValue={(v) => v.toLocaleString()}
          color="#8b5cf6"
          height={140}
        />
        <MetricLineChart
          title="Avg Spend / Customer"
          value={formatAmount(spendPerCustomer?.average ?? 0)}
          percentChange={isComparing ? pctChange(spendPerCustomer?.average ?? 0, spendPerCustomerComp?.average ?? 0) : undefined}
          previousValue={isComparing ? formatAmount(spendPerCustomerComp?.average ?? 0) : undefined}
          data={spendPerCustomer?.series ?? []}
          comparisonData={isComparing ? spendPerCustomerComp?.series : undefined}
          loading={spcLoading}
          formatValue={(v) => formatAmount(v)}
          color="#10b981"
          height={140}
        />
      </div>

      {/* ═══════════════════════════════════════════════════════════
          SECTION D — Breakdowns + Top Customers
          ═══════════════════════════════════════════════════════════ */}
      <SectionLabel label="Breakdowns" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatusBreakdownCard
          title="Payment Status"
          loading={paymentsLoading}
          formatAmount={(n) => n.toLocaleString()}
          items={[
            { label: 'Succeeded', amount: paymentsSummary?.succeeded ?? 0, color: 'bg-emerald-500' },
            { label: 'Refunded', amount: paymentsSummary?.refunded ?? 0, color: 'bg-amber-500' },
            { label: 'Failed', amount: paymentsSummary?.failed ?? 0, color: 'bg-rose-500' },
            { label: 'Uncaptured', amount: paymentsSummary?.uncaptured ?? 0, color: 'bg-neutral-400' },
            { label: 'Blocked', amount: paymentsSummary?.blocked ?? 0, color: 'bg-neutral-300' },
          ]}
        />
        <StatusBreakdownCard
          title="Invoice Status"
          loading={invoicesLoading}
          formatAmount={(n) => n.toLocaleString()}
          items={[
            { label: 'Paid', amount: invoicesSummary?.paid ?? 0, color: 'bg-emerald-500' },
            { label: 'Open', amount: invoicesSummary?.open ?? 0, color: 'bg-blue-500' },
            { label: 'Draft', amount: invoicesSummary?.draft ?? 0, color: 'bg-neutral-400' },
            { label: 'Uncollectible', amount: invoicesSummary?.uncollectible ?? 0, color: 'bg-rose-500' },
            { label: 'Void', amount: invoicesSummary?.void ?? 0, color: 'bg-neutral-300' },
          ]}
        />
        <TopCustomersList
          customers={(topCustomers ?? []).map((c) => ({
            customer_id: c.id,
            customer_name: c.name,
            customer_email: c.email,
            total_spend: c.total_spend,
          }))}
          loading={topCustLoading}
          formatAmount={formatAmount}
          periodMode={topCustPeriodMode}
          onPeriodToggle={setTopCustPeriodMode}
        />
      </div>

      {/* ═══════════════════════════════════════════════════════════
          SECTION E — Trial Funnel
          ═══════════════════════════════════════════════════════════ */}
      <SectionLabel label="Trial Funnel" />
      <TrialFunnelChart data={trialFunnel ?? []} loading={tfLoading} />

      {/* ═══════════════════════════════════════════════════════════
          SECTION F — MRR Movement Summary Cards
          ═══════════════════════════════════════════════════════════ */}
      <SectionLabel label="MRR Movement" />
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <SummaryCard
          title="Revenue Collected"
          value={revenue?.revenue_collected ?? 0}
          change={isComparing ? pctChange(revenue?.revenue_collected ?? 0, revenueComp?.revenue_collected ?? 0) : undefined}
          changeLabel={changeLabel}
          format="currency"
          currency={currency}
          loading={revLoading}
          tooltip="Total paid invoices in this period (by payment date)"
        />
        <SummaryCard
          title="Outstanding"
          value={revenue?.outstanding_amount ?? 0}
          change={isComparing ? pctChange(revenue?.outstanding_amount ?? 0, revenueComp?.outstanding_amount ?? 0) : undefined}
          changeLabel={changeLabel}
          format="currency"
          currency={currency}
          loading={revLoading}
          tooltip="Open and uncollectible invoices from this period"
        />
        <SummaryCard
          title="New MRR"
          value={newMrr}
          change={isComparing ? pctChange(newMrr, prevNewMrr) : undefined}
          changeLabel={changeLabel}
          format="currency"
          currency={currency}
          loading={movLoading}
          tooltip="Monthly recurring revenue gained from new customers and upgrades"
        />
        <SummaryCard
          title="Lost MRR"
          value={lostMrr}
          change={isComparing ? pctChange(lostMrr, prevLostMrr) : undefined}
          changeLabel={changeLabel}
          format="currency"
          currency={currency}
          loading={movLoading}
          tooltip="Monthly recurring revenue lost from churned customers and downgrades"
        />
        <SummaryCard
          title="Net MRR Change"
          value={Math.abs(netMrr)}
          change={isComparing ? pctChange(netMrr, prevNetMrr) : undefined}
          changeLabel={changeLabel}
          format="currency"
          currency={currency}
          loading={movLoading}
          tooltip="Net change in MRR: new + upgrades - churns - downgrades"
        />
      </div>

      <MrrWaterfallChart
        data={movement}
        currency={currency}
        formatAmount={formatAmount}
        loading={movLoading}
      />

      {/* ═══════════════════════════════════════════════════════════
          SECTION F — Customer Movement Tables
          ═══════════════════════════════════════════════════════════ */}
      <CustomerMovementTable
        title="Fully New"
        subtitle={
          movLoading
            ? ''
            : `${movement?.fully_new.count || 0} customers, +${fmtMrr(movement?.fully_new.total_mrr || 0)}/mo`
        }
        customers={movement?.fully_new.customers || []}
        columns={[nameCol, mrrCol('Current MRR'), dateCol('Joined')]}
        loading={movLoading}
        accentColor="emerald"
        emptyMessage="No new customers with active subscriptions in this period"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <CustomerMovementTable
          title="Upgraded"
          subtitle={
            movLoading
              ? ''
              : `${movement?.upgraded.count || 0} customers, +${fmtMrr(movement?.upgraded.total_mrr_gain || 0)}/mo`
          }
          customers={movement?.upgraded.customers || []}
          columns={[nameCol, planChangeCol, mrrDiffCol(true)]}
          loading={movLoading}
          accentColor="emerald"
          emptyMessage="No upgrades in this period"
        />
        <CustomerMovementTable
          title="Downgraded"
          subtitle={
            movLoading
              ? ''
              : `${movement?.downgraded.count || 0} customers, -${fmtMrr(movement?.downgraded.total_mrr_loss || 0)}/mo`
          }
          customers={movement?.downgraded.customers || []}
          columns={[nameCol, planChangeCol, mrrDiffCol(false)]}
          loading={movLoading}
          accentColor="rose"
          emptyMessage="No downgrades in this period"
        />
      </div>

      <CustomerMovementTable
        title="Fully Gone"
        subtitle={
          movLoading
            ? ''
            : `${movement?.fully_gone.count || 0} subscriptions, -${fmtMrr(movement?.fully_gone.total_mrr_lost || 0)}/mo lost`
        }
        customers={movement?.fully_gone.customers || []}
        columns={[nameCol, mrrCol('Lost MRR'), dateCol('Canceled')]}
        loading={movLoading}
        accentColor="rose"
        emptyMessage="No fully churned customers in this period"
      />

      <CustomerMovementTable
        title="Came & Left"
        subtitle={
          movLoading
            ? ''
            : `${movement?.came_and_left.count || 0} subscriptions, ${fmtMrr(movement?.came_and_left.total_mrr || 0)} MRR`
        }
        customers={movement?.came_and_left.customers || []}
        columns={[nameCol, mrrCol('Had MRR'), dateCol('Canceled')]}
        loading={movLoading}
        accentColor="amber"
        emptyMessage="No customers who joined and left in this period"
      />

      <CustomerMovementTable
        title="Same Plan"
        subtitle={
          movLoading
            ? ''
            : `${movement?.same_plan.count || 0} customers re-subscribed at same price`
        }
        customers={movement?.same_plan.customers || []}
        columns={[nameCol, mrrCol('MRR'), dateCol('Date')]}
        loading={movLoading}
        accentColor="neutral"
        emptyMessage="No customers re-subscribed at the same plan"
      />
    </div>
  );
}

// ─── Section Label ────────────────────────────────────────────────

function SectionLabel({ label }: { label: string }) {
  return (
    <div className="pt-2">
      <h2 className="text-sm font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
        {label}
      </h2>
    </div>
  );
}
