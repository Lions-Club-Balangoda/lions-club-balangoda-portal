/**
 * Type definitions for Homepage Content (LBW-31, LBW-57, FR-01)
 */

export interface ServicePillar {
  id: string;
  title: string;
  category: 'HEALTHCARE' | 'EDUCATION' | 'ENVIRONMENT' | 'RELIEF';
  icon: string;
  shortDescription: string;
  fullDescription: string;
  keyInitiatives: string[];
  impactHighlight: string;
}

export interface ClubMissionVision {
  motto: string;
  mission: string;
  vision: string;
  purpose: string;
}

export interface ClubHistory {
  charterDistrict: string;
  regionServed: string;
  establishedSummary: string;
  keyCommitments: string[];
}

/**
 * Legacy/compatibility homepage metric type preserved for Phase 1 components.
 */
export interface ImpactMetric {
  key: string;
  label: string;
  value: number;
  formattedValue: string;
  description: string;
  iconName: string;
}

/**
 * Full database record representation for impact_statistics (repository/internal use).
 */
export interface StoredImpactStatistic {
  statId: string;
  metricKey: string;
  label: string;
  metricValue: number;
  prefix: string | null;
  suffix: string | null;
  iconName: string | null;
  displayOrder: number;
  isActive: boolean;
  isVerified: boolean;
  sourceReference: string | null;
  reportingPeriod: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Verifiable origin metadata for a published club impact statistic.
 */
export interface ImpactStatisticProvenance {
  sourceReference: string;
  reportingPeriod: string | null;
}

/**
 * Public-facing verified impact statistic exposed to the homepage.
 * Excludes internal database IDs, editor user IDs, and internal audit timestamps.
 */
export interface VerifiedImpactStatistic {
  key: string;
  label: string;
  value: number;
  prefix: string | null;
  suffix: string | null;
  formattedValue: string;
  iconName: string | null;
  displayOrder: number;
  provenance: ImpactStatisticProvenance;
}

/**
 * Input payload for creating a homepage impact statistic via the Admin CMS (LBW-83).
 */
export interface ImpactStatisticCreateInput {
  metricKey?: string;
  label: string;
  metricValue: number;
  prefix?: string | null;
  suffix?: string | null;
  iconName?: string | null;
  displayOrder?: number;
  isActive?: boolean;
  isVerified?: boolean;
  sourceReference?: string | null;
  reportingPeriod?: string | null;
}

/**
 * Input payload for updating an existing homepage impact statistic via the Admin CMS (LBW-83).
 */
export interface ImpactStatisticUpdateInput {
  metricKey?: string;
  label?: string;
  metricValue?: number;
  prefix?: string | null;
  suffix?: string | null;
  iconName?: string | null;
  displayOrder?: number;
  isActive?: boolean;
  isVerified?: boolean;
  sourceReference?: string | null;
  reportingPeriod?: string | null;
}

/**
 * Input payload for reordering homepage impact statistics atomically (LBW-83).
 */
export interface ImpactStatisticReorderInput {
  orderedIds: string[];
}

export interface ImpactStatisticValidationResult<T> {
  isValid: boolean;
  errors: Record<string, string>;
  sanitizedData?: T;
}
