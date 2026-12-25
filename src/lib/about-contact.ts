import { VERIFIED_BOARD_MEMBERS } from '../data/board-members.ts';
import { CLUB_MISSION_VISION, SERVICE_PILLARS } from '../data/club-pillars.ts';
import {
  VERIFIED_CHARTER_SUMMARY,
  VERIFIED_DONATION_GUIDANCE,
  VERIFIED_ENGAGEMENT_CHANNELS,
  VERIFIED_SECRETARIAT_LOCATION,
} from '../data/club-about-contact.ts';
import type { ExecutiveMember } from '../types/board.ts';
import type { ImpactMetric } from '../types/homepage.ts';
import type {
  OfficerContactSummary,
  VerifiedAboutData,
  VerifiedContactData,
} from '../types/about-contact.ts';

const PLACEHOLDER_PATTERNS: readonly RegExp[] = [
  /\btbd\b/i,
  /\btodo\b/i,
  /lorem\s+ipsum/i,
  /\bplaceholder\b/i,
  /example\.com/i,
  /000[-.\s]?000/,
  /\bxxx+\b/i,
];

/**
 * Detects common placeholder or unverified template text.
 */
export function isPlaceholderText(value: string | null | undefined): boolean {
  if (!value) return false;
  return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(value));
}

/**
 * Formats verified, active executive officers in display order.
 */
export function getVerifiedOfficers(
  members: readonly ExecutiveMember[] = VERIFIED_BOARD_MEMBERS
): OfficerContactSummary[] {
  return members
    .filter((member) => member.status === 'ACTIVE' && member.isVerified === true)
    .slice()
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((member) => ({
      id:
        member.id ??
        member.memberId ??
        `${member.termId}-${member.displayOrder}-${member.fullName}`,
      displayName: [member.lionTitle, member.fullName].filter(Boolean).join(' ').trim(),
      designation: member.designation,
      contactEmail: member.contactEmail ?? null,
      isVerified: Boolean(member.isVerified),
    }));
}

/**
 * Returns verified data payload for the /about page.
 */
export function getVerifiedAboutData(
  impactMetrics: readonly ImpactMetric[] = []
): VerifiedAboutData {
  return {
    charter: VERIFIED_CHARTER_SUMMARY,
    missionVision: CLUB_MISSION_VISION,
    pillars: SERVICE_PILLARS,
    impactMetrics,
    officers: getVerifiedOfficers(),
  };
}

/**
 * Returns verified data payload for the /contact page.
 */
export function getVerifiedContactData(): VerifiedContactData {
  return {
    secretariat: VERIFIED_SECRETARIAT_LOCATION,
    officers: getVerifiedOfficers(),
    channels: VERIFIED_ENGAGEMENT_CHANNELS,
    donationGuidance: VERIFIED_DONATION_GUIDANCE,
  };
}

/**
 * Builds a safe mailto: URI with an optional pre-filled subject line.
 */
export function buildMailtoHref(email: string, subject?: string): string {
  const cleanEmail = email.trim();
  if (!subject || !subject.trim()) {
    return `mailto:${cleanEmail}`;
  }
  return `mailto:${cleanEmail}?subject=${encodeURIComponent(subject.trim())}`;
}

/**
 * Builds a Google Maps search URL for a verified physical location query.
 */
export function buildGoogleMapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query.trim())}`;
}

/**
 * Validates that About & Contact datasets contain only verified, non-placeholder content.
 */
export function validateVerifiedAboutContactData(
  about: VerifiedAboutData,
  contact: VerifiedContactData
): { valid: boolean; issues: string[] } {
  const issues: string[] = [];

  const textFields: Array<[string, string]> = [
    ['charter.clubName', about.charter.clubName],
    ['charter.district', about.charter.district],
    ['charter.establishedSummary', about.charter.establishedSummary],
    ['missionVision.mission', about.missionVision.mission],
    ['missionVision.vision', about.missionVision.vision],
    ['secretariat.officeName', contact.secretariat.officeName],
    ['secretariat.addressLine', contact.secretariat.addressLine],
    ['secretariat.city', contact.secretariat.city],
    ['secretariat.email', contact.secretariat.email],
    ['donationGuidance.summary', contact.donationGuidance.summary],
  ];

  for (const [label, value] of textFields) {
    if (!value || !value.trim()) {
      issues.push(`Missing required field: ${label}`);
    } else if (isPlaceholderText(value)) {
      issues.push(`Placeholder text detected in: ${label}`);
    }
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.secretariat.email)) {
    issues.push('Invalid secretariat email address');
  }

  if (!contact.secretariat.isVerified) {
    issues.push('Secretariat location is not marked verified');
  }

  if (about.pillars.length === 0) {
    issues.push('At least one service pillar is required');
  }

  if (about.officers.length === 0 || contact.officers.length === 0) {
    issues.push('At least one verified executive officer is required');
  }

  for (const officer of [...about.officers, ...contact.officers]) {
    if (!officer.isVerified) {
      issues.push(`Unverified officer present: ${officer.displayName}`);
    }
    if (isPlaceholderText(officer.displayName) || isPlaceholderText(officer.designation)) {
      issues.push(`Placeholder text detected in officer: ${officer.id}`);
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}
