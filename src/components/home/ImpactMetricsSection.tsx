import React from 'react';
import { formatImpactStatisticValue } from '../../lib/impact-statistics-format.ts';
import { getCounterTypographyClass } from '../../lib/impact-statistics-display.ts';
import type { VerifiedImpactStatistic } from '../../types/homepage.ts';
import { ImpactCounterValue } from './ImpactCounterValue.tsx';

function getGridClassForCount(count: number): string {
  if (count === 1) {
    return 'grid grid-cols-1 max-w-sm mx-auto';
  }
  if (count === 2) {
    return 'grid grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto';
  }
  if (count === 3) {
    return 'grid grid-cols-1 sm:grid-cols-3';
  }
  return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';
}

function MetricCard({ metric, cardCount }: { metric: VerifiedImpactStatistic; cardCount: number }) {
  const formattedValue = formatImpactStatisticValue(metric.value, metric.prefix, metric.suffix);
  const counterTypographyClass = getCounterTypographyClass(formattedValue, cardCount);
  const labelId = `metric-label-${metric.key}`;

  return (
    <div
      aria-labelledby={labelId}
      className="flex flex-col items-start justify-between p-7 sm:p-8 bg-[#fffdfa] border-t border-l border-[#e2d8cb] min-w-0 w-full"
    >
      <span
        className={`w-full max-w-full font-serif font-medium tabular-nums leading-none ${counterTypographyClass} text-[#5a1822] tracking-tight`}
      >
        <ImpactCounterValue
          value={metric.value}
          prefix={metric.prefix}
          suffix={metric.suffix}
          formattedValue={formattedValue}
        />
      </span>
      <div className="mt-5 pt-4 border-t border-[#e2d8cb] w-full">
        <h3 id={labelId} className="font-sans text-sm font-bold uppercase tracking-[0.08em] text-[#1f1a1b]">
          {metric.label}
        </h3>
        {metric.provenance.reportingPeriod && (
          <p className="mt-1 text-xs text-[#5c5052]">
            {metric.provenance.reportingPeriod}
          </p>
        )}
      </div>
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
      className="w-full max-w-full overflow-x-hidden py-16 sm:py-24 bg-[#f8f4ee] border-b border-[#e2d8cb]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#b08a4e]">
              Verified Record
            </p>
            <h2
              id="impact-heading"
              className="mt-2 font-serif text-3xl sm:text-4xl font-medium text-[#3e0f16] tracking-[-0.015em]"
            >
              Milestones of Humanitarian Service
            </h2>
          </div>
          <p className="text-sm text-[#5c5052] max-w-sm leading-relaxed">
            Club-verified figures documenting community programs across the Balangoda region.
          </p>
        </div>

        <div className={`border-b border-r border-[#e2d8cb] ${getGridClassForCount(metrics.length)}`}>
          {metrics.map((metric) => (
            <MetricCard key={metric.key} metric={metric} cardCount={metrics.length} />
          ))}
        </div>
      </div>
    </section>
  );
}
