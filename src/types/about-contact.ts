/**
 * Type definitions for About & Contact feature (LBW-33).
 *
 * Designed to separate verified, club-approved content from optional fields
 * awaiting formal officer sign-off so unverified details are never published.
 */

import type { ClubHistory, ClubMissionVision, ServicePillar } from './homepage.ts';

export type VerificationStatus = 'VERIFIED' | 'CODEBASE_SUMMARY_NEEDS_D1_SIGN_OFF' | 'MISSING';

export interface VerifiedContactInput {
  clubName?: string | null;
  district?: string | null;
  motto?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  officeHours?: string | null;
  coordinates?: {
    latitude: number;
    longitude: number;
  } | null;
}

export interface ContactFieldAuditEntry {
  field: keyof VerifiedContactInput | 'charterDate' | 'charterPresident' | 'extendedHistory';
  label: string;
  status: VerificationStatus;
  source: string;
  notes: string;
}

export interface ContactViewModel {
  clubName: string | null;
  district: string | null;
  motto: string | null;
  email: string | null;
  mailtoHref: string | null;
  phone: string | null;
  telHref: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  officeHours: string | null;
  coordinates: { latitude: number; longitude: number } | null;
  mapsHref: string | null;
  hasAddress: boolean;
  hasEmail: boolean;
  hasPhone: boolean;
  hasOfficeHours: boolean;
  hasCoordinates: boolean;
  missingFields: string[];
}

export interface ClubAboutInput {
  clubName?: string | null;
  district?: string | null;
  missionVision: Partial<ClubMissionVision>;
  history: Partial<ClubHistory>;
  servicePillars: readonly ServicePillar[];
  charterDate?: string | null;
  charterPresident?: string | null;
  extendedHistory?: string | null;
}

export interface AboutViewModel {
  clubName: string | null;
  district: string | null;
  motto: string | null;
  mission: string | null;
  vision: string | null;
  purpose: string | null;
  charterDistrict: string | null;
  regionServed: string | null;
  establishedSummary: string | null;
  keyCommitments: readonly string[];
  servicePillars: readonly ServicePillar[];
  charterDate: string | null;
  charterPresident: string | null;
  extendedHistory: string | null;
  missingFields: string[];
}
