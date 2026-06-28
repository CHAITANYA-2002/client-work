import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import type { CustomerMovementData } from '../../types';
import { useTheme } from '../../context/ThemeContext';

interface MrrWaterfallChartProps {
  data?: CustomerMovementData | null;
  currency: string;
  formatAmount: (v: number) => string;
  loading?: boolean;
  height?: number;
}

const POSITIVE = '#10b981'; // emerald
const NEGATIVE = '#f43f5e'; // rose
const NET = '#6366f1';      // indigo

interface Step {
  name: string;
  base: number;
  delta: number;
  amount: number;
  fill: string;
  isTotal?: boolean;
}

interface WfTooltipItem { payload: Step }

function WaterfallTooltip({
  active, payload, isDark, formatAmount,
}: {
  active?: boolean; payload?: WfTooltipItem[]; isDark: boolean; formatAmount: (v: number) => string;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  const sign = d.amount > 0 ? '+' : d.amount < 0 ? '−' : '';
  const color = d.isTotal ? (d.amount >= 0 ? POSITIVE : NEGATIVE) : d.amount >= 0 ? POSITIVE : NEGATIVE;
  return (
    <div
      style={{
        background: isDark ? 'rgba(27,24,36,0.96)' : 'rgba(255,255,255,0.98)',
        border: `1px solid ${isDark ? '#3a3645' : '#ececf3'}`,
        borderRadius: 12,
        padding: '10px 12px',
        boxShadow: isDark ? '0 10px 30px rgba(0,0,0,0.5)' : '0 10px 30px rgba(2,6,23,0.12)',
      }}
    >
      <p style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: isDark ? '#918f96' : '#9ca3af', marginBottom: 4 }}>
        {d.isTotal ? 'Net MRR change' : d.name}
      </p>
      <p style={{ fontSize: 16, fontWeight: 700, color }}>
        {sign}{formatAmount(Math.abs(d.amount))}<span style={{ fontSize: 11, fontWeight: 500, color: isDark ? '#918f96' : '#9ca3af' }}> /mo</span>
      </p>
    </div>
  );
}

export function MrrWaterfallChart({ data, currency, formatAmount, loading = false, height = 240 }: MrrWaterfallChartProps) {
  const { isDark } = useTheme();
  const symbol = currency === 'INR' ? '₹' : '$';

  if (loading) {
    return (
      <div className="card-light p-5">
        <div className="animate-pulse">
          <div className="h-4 w-40 bg-neutral-200 dark:bg-neutral-700 rounded mb-4" />
          <div className="h-48 bg-neutral-100 dark:bg-neutral-800 rounded" />
        </div>
      </div>
    );
  }

  const newMrr = data?.fully_new.total_mrr ?? 0;
  const expansion = data?.upgraded.total_mrr_gain ?? 0;
  const contraction = data?.downgraded.total_mrr_loss ?? 0;
  const churn = data?.fully_gone.total_mrr_lost ?? 0;

  // Running-total waterfall: each step floats from the previous running total.
  const movements: { name: string; amount: number }[] = [
    { name: 'New', amount: newMrr },
    { name: 'Expansion', amount: expansion },
    { name: 'Contraction', amount: -contraction },
    { name: 'Churn', amount: -churn },
  ];
  let running = 0;
  const steps: Step[] = movements.map((m) => {
    const start = running;
    const end = running + m.amount;
    running = end;
    return {
      name: m.name,
      base: Math.min(start, end),
      delta: Math.abs(m.amount),
      amount: m.amount,
      fill: m.amount >= 0 ? POSITIVE : NEGATIVE,
    };
  });
  const net = running;
  steps.push({
    name: 'Net',
    base: Math.min(0, net),
    delta: Math.abs(net),
    amount: net,
    fill: NET,
    isTotal: true,
  });

  const gridColor = isDark ? '#2c2935' : '#f1f1f4';
  const tickColor = isDark ? '#7e7c86' : '#a3a3a3';
  const axisFmt = (v: number) => {
    const n = v / 100;
    const a = Math.abs(n);
    if (a >= 1000000) return `${n < 0 ? '-' : ''}${symbol}${(a / 1000000).toFixed(1)}M`;
    if (a >= 1000) return `${n < 0 ? '-' : ''}${symbol}${(a / 1000).toFixed(0)}K`;
    return `${n < 0 ? '-' : ''}${symbol}${a.toFixed(0)}`;
  };

  const netPct = newMrr + expansion > 0 ? Math.round((net / (newMrr + expansion)) * 100) : 0;

  return (
    <div className="card-light p-5">
      <div className="flex items-start justify-between mb-4 flex-wrap gap-2">
        <div>
          <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">MRR Movement Bridge</h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">How recurring revenue moved this period</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-bold tabular-nums" style={{ color: net >= 0 ? POSITIVE : NEGATIVE }}>
            {net >= 0 ? '+' : '−'}{formatAmount(Math.abs(net))}<span className="text-xs font-medium text-neutral-400">/mo</span>
          </p>
          <p className="text-[11px] text-neutral-400">net change · {netPct >= 0 ? '+' : ''}{netPct}% of gross new</p>
        </div>
      </div>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={steps} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
            <XAxis dataKey="name" tick={{ fill: tickColor, fontSize: 11 }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fill: tickColor, fontSize: 10 }} tickLine={false} axisLine={false} width={50} tickFormatter={axisFmt} />
            <ReferenceLine y={0} stroke={isDark ? '#46444e' : '#d4d4d8'} />
            <Tooltip cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)' }} content={<WaterfallTooltip isDark={isDark} formatAmount={formatAmount} />} />
            <Bar dataKey="base" stackId="wf" fill="transparent" isAnimationActive={false} />
            <Bar dataKey="delta" stackId="wf" radius={[4, 4, 0, 0]} animationDuration={800} animationEasing="ease-out">
              {steps.map((s) => (
                <Cell key={s.name} fill={s.fill} fillOpacity={s.isTotal ? 1 : 0.9} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* Legend */}
      <div className="flex items-center gap-4 mt-3 flex-wrap text-[11px] text-neutral-500 dark:text-neutral-400">
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: POSITIVE }} /> Gained (new + expansion)</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: NEGATIVE }} /> Lost (contraction + churn)</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: NET }} /> Net change</span>
      </div>
    </div>
  );
}
