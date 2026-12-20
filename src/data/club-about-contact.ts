/**
 * Feature-scoped verified content adapter for About & Contact pages (LBW-33).
 *
 * Reuses existing single-source-of-truth exports from:
 *   - src/data/navigation.ts (CLUB_CONTACT_INFO)
 *   - src/data/club-pillars.ts (CLUB_MISSION_VISION, CLUB_HISTORY, SERVICE_PILLARS)
 *
 * Fields without club-approved values in the repository are explicitly set to null
 * so they cannot be published accidentally or filled with mock/student data.
 *
 * Explicitly EXCLUDED as unverified for public secretariat contact:
 *   - Student team mobile numbers in Docs/project-proposal.md Section 1.1
 *   - Sequential mock officer phones in src/data/mock-board.ts and src/lib/db.ts
 */

import { CLUB_CONTACT_INFO } from './navigation.ts';
import { CLUB_HISTORY, CLUB_MISSION_VISION, SERVICE_PILLARS } from './club-pillars.ts';
import type {
  ClubAboutInput,
  ContactFieldAuditEntry,
  VerifiedContactInput,
} from '../types/about-contact.ts';

export const VERIFIED_CLUB_CONTACT_INFO: VerifiedContactInput = {
  clubName: CLUB_CONTACT_INFO.clubName,
  district: CLUB_CONTACT_INFO.district,
  motto: CLUB_CONTACT_INFO.motto,
  email: CLUB_CONTACT_INFO.email,
  address: CLUB_CONTACT_INFO.address,
  city: CLUB_CONTACT_INFO.city,
  country: CLUB_CONTACT_INFO.country,
  // Missing / awaiting club-approved value (D5 handover artifact not committed in repo):
  phone: null,
  officeHours: null,
  coordinates: null,
};

export const VERIFIED_CLUB_ABOUT_CONTENT: ClubAboutInput = {
  clubName: CLUB_CONTACT_INFO.clubName,
  district: CLUB_CONTACT_INFO.district,
  missionVision: CLUB_MISSION_VISION,
  history: CLUB_HISTORY,
  servicePillars: SERVICE_PILLARS,
  // Missing / awaiting D1 handover artifact ("In Preparation" in Docs/club-data-handover-tracker.md):
  charterDate: null,
  charterPresident: null,
  extendedHistory: null,
};

export const VERIFIED_CONTENT_AUDIT: readonly ContactFieldAuditEntry[] = [
  {
    field: 'clubName',
    label: 'Club Name',
    status: 'VERIFIED',
    source: 'Docs/project-proposal.md (Ref. LCB/LEOSUSL1) & src/data/navigation.ts',
    notes: 'Approved official club name.',
  },
  {
    field: 'district',
    label: 'District Affiliation',
    status: 'VERIFIED',
    source: 'Docs/project-proposal.md & src/data/navigation.ts',
    notes: 'Lions Clubs International District 306.',
  },
  {
    field: 'motto',
    label: 'Club Motto',
    status: 'VERIFIED',
    source: 'src/data/navigation.ts & src/data/club-pillars.ts',
    notes: 'Verified by tests/homepage.test.mjs and tests/navigation-footer.test.mjs.',
  },
  {
    field: 'email',
    label: 'Official Club Email',
    status: 'VERIFIED',
    source:
      'Docs/club-data-handover-tracker.md (D5), Docs/requirements-validation-session-minutes.md §2.2, src/data/navigation.ts',
    notes: 'lionsbalangoda@gmail.com confirmed by Lion Secretary H.M. Bandara.',
  },
  {
    field: 'address',
    label: 'Secretariat Address',
    status: 'CODEBASE_SUMMARY_NEEDS_D1_SIGN_OFF',
    source: 'src/data/navigation.ts (used by Footer.tsx and tests/navigation-footer.test.mjs)',
    notes:
      'Meeting minutes cite "Lions Activity Centre & Secretariat, Balangoda"; exact street line "Main Street", street number, and postal code should be confirmed with Lion H.M. Bandara.',
  },
  {
    field: 'phone',
    label: 'Official Secretariat Phone Number',
    status: 'MISSING',
    source: 'Not found in Docs/ or verified data files',
    notes:
      'Blocked from publication. Sequential mock officer phones and student mobile numbers are explicitly excluded.',
  },
  {
    field: 'officeHours',
    label: 'Secretariat Office / Meeting Hours',
    status: 'MISSING',
    source: 'Not found in Docs/ or verified data files',
    notes: 'Blocked from publication pending officer confirmation.',
  },
  {
    field: 'coordinates',
    label: 'Secretariat GPS / Map Coordinates',
    status: 'MISSING',
    source: 'Listed under D5 in Docs/club-data-handover-tracker.md, values not committed',
    notes: 'Blocked from publication until coordinates are committed from D5 handover.',
  },
  {
    field: 'charterDate',
    label: 'Club Founding / Charter Date',
    status: 'MISSING',
    source: 'D1 marked "In Preparation" in Docs/club-data-handover-tracker.md',
    notes: 'Blocked from publication until D1 brief is delivered by Lion H.M. Bandara.',
  },
  {
    field: 'charterPresident',
    label: 'Charter President',
    status: 'MISSING',
    source: 'D1 marked "In Preparation" in Docs/club-data-handover-tracker.md',
    notes: 'Blocked from publication until D1 brief is delivered by Lion H.M. Bandara.',
  },
  {
    field: 'extendedHistory',
    label: 'Full 500-word Charter Historical Brief (D1)',
    status: 'MISSING',
    source: 'D1 marked "In Preparation" in Docs/club-data-handover-tracker.md',
    notes:
      'Existing summary from src/data/club-pillars.ts is shown; full D1 narrative is blocked until approved.',
  },
] as const;
