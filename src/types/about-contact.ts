import type {
  ClubMissionVision,
  ImpactMetric,
  ServicePillar,
} from './homepage.ts';

export interface ClubCharterSummary {
  clubName: string;
  district: string;
  motto: string;
  regionServed: string;
  establishedSummary: string;
  globalAffiliation: string;
  keyCommitments: readonly string[];
}

export interface SecretariatLocation {
  officeName: string;
  addressLine: string;
  city: string;
  country: string;
  serviceRegion: string;
  email: string;
  meetingSchedule: string;
  mapSearchQuery: string;
  isVerified: boolean;
}

export interface OfficerContactSummary {
  id: string;
  displayName: string;
  designation: string;
  contactEmail: string | null;
  isVerified: boolean;
}

export interface EngagementChannel {
  id: string;
  title: string;
  description: string;
  href: string;
  ctaLabel: string;
  kind: 'VOLUNTEER' | 'PROJECTS' | 'BOARD' | 'EMAIL';
}

export interface DonationGuidance {
  title: string;
  summary: string;
  contactEmail: string;
  treasurerLabel: string;
  isDirectGatewayEnabled: boolean;
}

export interface VerifiedAboutData {
  charter: ClubCharterSummary;
  missionVision: ClubMissionVision;
  pillars: readonly ServicePillar[];
  impactMetrics: readonly ImpactMetric[];
  officers: readonly OfficerContactSummary[];
}

export interface VerifiedContactData {
  secretariat: SecretariatLocation;
  officers: readonly OfficerContactSummary[];
  channels: readonly EngagementChannel[];
  donationGuidance: DonationGuidance;
}
