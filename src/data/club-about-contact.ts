import { CLUB_CONTACT_INFO } from './navigation.ts';
import { CLUB_HISTORY } from './club-pillars.ts';
import type {
  ClubCharterSummary,
  DonationGuidance,
  EngagementChannel,
  SecretariatLocation,
} from '../types/about-contact.ts';

/**
 * Verified Club Charter Summary derived from club-pillars & navigation constants.
 */
export const VERIFIED_CHARTER_SUMMARY: ClubCharterSummary = {
  clubName: CLUB_CONTACT_INFO.clubName,
  district: CLUB_HISTORY.charterDistrict,
  motto: CLUB_CONTACT_INFO.motto,
  regionServed: CLUB_HISTORY.regionServed,
  establishedSummary: CLUB_HISTORY.establishedSummary,
  globalAffiliation:
    'Part of Lions Clubs International, a global humanitarian network of over 1.4 million members serving across 200+ countries and geographic areas.',
  keyCommitments: CLUB_HISTORY.keyCommitments,
};

/**
 * Verified Secretariat Location & Contact Coordinates (Asset D5).
 * Only club-verified details are included; unverified phone numbers or GPS pins are omitted.
 */
export const VERIFIED_SECRETARIAT_LOCATION: SecretariatLocation = {
  officeName: 'Lions Activity Centre & Secretariat, Balangoda',
  addressLine: CLUB_CONTACT_INFO.address,
  city: CLUB_CONTACT_INFO.city,
  country: CLUB_CONTACT_INFO.country,
  serviceRegion: CLUB_HISTORY.regionServed,
  email: CLUB_CONTACT_INFO.email,
  meetingSchedule:
    'Monthly general body & executive committee meetings held at the Balangoda Secretariat. Advance correspondence welcomed via official email.',
  mapSearchQuery: 'Balangoda, Sabaragamuwa Province, Sri Lanka',
  isVerified: true,
};

/**
 * Verified Public Engagement & Support Channels.
 */
export const VERIFIED_ENGAGEMENT_CHANNELS: readonly EngagementChannel[] = [
  {
    id: 'channel-volunteer',
    title: 'Volunteer With Us',
    description:
      'Join medical camps, school literacy drives, tree planting campaigns, and community relief efforts across Balangoda.',
    href: '/volunteer',
    ctaLabel: 'Open Volunteer Registration',
    kind: 'VOLUNTEER',
  },
  {
    id: 'channel-projects',
    title: 'Explore Service Projects',
    description:
      'Review our published community initiatives across healthcare, education, environment, and poverty relief.',
    href: '/projects',
    ctaLabel: 'View Community Projects',
    kind: 'PROJECTS',
  },
  {
    id: 'channel-board',
    title: 'Executive Board Directory',
    description:
      'Meet the elected club officers serving Balangoda for the current and past Lionistic terms.',
    href: '/board',
    ctaLabel: 'View Leadership Directory',
    kind: 'BOARD',
  },
  {
    id: 'channel-email',
    title: 'Direct Secretariat Correspondence',
    description:
      'Send partnership proposals, medical camp requests, or community assistance inquiries directly to our Club Secretary.',
    href: `mailto:${CLUB_CONTACT_INFO.email}?subject=Lions%20Club%20of%20Balangoda%20Inquiry`,
    ctaLabel: `Email ${CLUB_CONTACT_INFO.email}`,
    kind: 'EMAIL',
  },
] as const;

/**
 * Verified Donation & Sponsorship Guidance (MVP Scope: no direct card IPG; verified secretariat coordination).
 */
export const VERIFIED_DONATION_GUIDANCE: DonationGuidance = {
  title: 'Sponsorships & Community Contributions',
  summary:
    'In accordance with club governance, all project sponsorships and financial contributions are coordinated directly with the Club Treasurer and Secretariat to ensure 100% transparent allocation to verified local initiatives.',
  contactEmail: CLUB_CONTACT_INFO.email,
  treasurerLabel: 'Lion K.G. Wijeratne — Club Treasurer',
  isDirectGatewayEnabled: false,
};
