import React from 'react';
import { formatImpactStatisticValue } from '../../lib/impact-statistics-format.ts';
import { getCounterTypographyClass } from '../../lib/impact-statistics-display.ts';
import type { VerifiedImpactStatistic } from '../../types/homepage.ts';
import { ImpactCounterValue } from './ImpactCounterValue.tsx';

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

function MetricCard({
  metric,
  cardCount,
}: {
  metric: VerifiedImpactStatistic;
  cardCount: number;
}) {
  const formattedValue = formatImpactStatisticValue(metric.value, metric.prefix, metric.suffix);
  const counterTypographyClass = getCounterTypographyClass(formattedValue, cardCount);
  const labelId = `metric-label-${metric.key}`;

  return (
    <div
      aria-labelledby={labelId}
      className="flex flex-col items-center justify-center rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-7 text-center shadow-sm transition-shadow hover:shadow-md min-w-0 w-full"
    >
      <span
        className={`w-full max-w-full leading-tight tabular-nums ${counterTypographyClass} font-extrabold text-[#7A0000] dark:text-[#F5B800] tracking-tight`}
      >
        <ImpactCounterValue
          value={metric.value}
          prefix={metric.prefix}
          suffix={metric.suffix}
          formattedValue={formattedValue}
        />
      </span>
      <div className="my-3 h-0.5 w-10 rounded-full bg-[#F5B800]" aria-hidden="true" />
      <h3
        id={labelId}
        className="text-sm sm:text-base font-bold text-slate-900 dark:text-white"
      >
        {metric.label}
      </h3>
      {metric.provenance.reportingPeriod && (
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
          {metric.provenance.reportingPeriod}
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
      className="w-full max-w-full overflow-x-hidden py-16 sm:py-20 bg-white dark:bg-[#0B1120] border-b border-slate-200 dark:border-slate-800 transition-colors"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2
            id="impact-heading"
            className="text-3xl sm:text-4xl font-extrabold text-[#7A0000] dark:text-white tracking-tight"
          >
            Verified Community Impact
          </h2>
          <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#F5B800]" aria-hidden="true" />
          <p className="mt-4 text-sm sm:text-base text-slate-600 dark:text-slate-400">
            Official club-verified figures reflecting documented humanitarian work across the
            Balangoda community.
          </p>
        </div>

        <div className={getGridClassForCount(metrics.length)}>
          {metrics.map((metric) => (
            <MetricCard key={metric.key} metric={metric} cardCount={metrics.length} />
          ))}
        </div>
      </div>
    </section>
  );
}
