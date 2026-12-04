import React from 'react';
import { formatImpactStatisticValue } from '../../lib/impact-statistics-format.ts';
import type { VerifiedImpactStatistic } from '../../types/homepage.ts';
import { ImpactCounterValue } from './ImpactCounterValue.tsx';

const ICON_EMOJI_MAP: Record<string, string> = {
  Users: '👥',
  Eye: '👁️',
  TreePine: '🌲',
  Trees: '🌲',
  HeartHandshake: '🤝',
  GraduationCap: '🎓',
  Award: '🏅',
  Heart: '❤️',
  Sparkles: '✨',
};

function getGridClassForCount(count: number): string {
  if (count === 1) {
    return 'grid grid-cols-1 max-w-sm mx-auto gap-6';
  }
  if (count === 2) {
    return 'grid grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto gap-6';
  }
  if (count === 3) {
    return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-5xl mx-auto gap-6';
  }
  return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6';
}

function MetricCard({ metric }: { metric: VerifiedImpactStatistic }) {
  const icon = (metric.iconName && ICON_EMOJI_MAP[metric.iconName]) || '✨';
  const formattedValue = formatImpactStatisticValue(metric.value, metric.prefix, metric.suffix);
  const labelId = `metric-label-${metric.key}`;

  return (
    <div
      aria-labelledby={labelId}
      className="flex flex-col items-center justify-center p-6 sm:p-8 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm text-center transition-all hover:shadow-md hover:border-amber-500/40 min-w-0"
    >
      <span className="text-3xl mb-3" aria-hidden="true">
        {icon}
      </span>
      <span className="text-3xl sm:text-4xl lg:text-5xl font-black text-blue-950 dark:text-amber-400 tracking-tight">
        <ImpactCounterValue
          value={metric.value}
          prefix={metric.prefix}
          suffix={metric.suffix}
          formattedValue={formattedValue}
        />
      </span>
      <h3
        id={labelId}
        className="mt-2 text-sm sm:text-base font-bold text-zinc-900 dark:text-white"
      >
        {metric.label}
      </h3>
      {metric.provenance.reportingPeriod && (
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 leading-normal max-w-xs">
          Reporting period: {metric.provenance.reportingPeriod}
        </p>
      )}
    </div>
  );
}

export interface ImpactMetricsSectionProps {
  metrics: readonly VerifiedImpactStatistic[];
}

export function ImpactMetricsSection({ metrics }: ImpactMetricsSectionProps) {
  if (!metrics || metrics.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="impact-heading"
      className="w-full max-w-full overflow-x-hidden py-16 sm:py-20 bg-gradient-to-b from-zinc-50 to-white dark:from-zinc-950 dark:to-black transition-colors"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <p className="text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Verified Community Impact
          </p>
          <h2
            id="impact-heading"
            className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-extrabold text-zinc-900 dark:text-white tracking-tight"
          >
            Verified Milestones of Humanitarian Service
          </h2>
          <p className="mt-3 text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
            Official club-verified figures reflecting documented humanitarian work across the
            Balangoda community.
          </p>
        </div>

        <div className={getGridClassForCount(metrics.length)}>
          {metrics.map((metric) => (
            <MetricCard key={metric.key} metric={metric} />
          ))}
        </div>
      </div>
    </section>
  );
}
