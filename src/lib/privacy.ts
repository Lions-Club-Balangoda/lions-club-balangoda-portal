/**
 * src/lib/privacy.ts
 * Shared Privacy Notice, Consent Versioning & Validation Helper
 *
 * Story: LBW-64 (Add privacy notice and consent text to public forms)
 * Security Standard: SEC-01 (Privacy & Data Protection)
 *
 * NOTE: Draft notice wording and retention periods below are prepared for review
 *       and formal confirmation by the Lions Club of Balangoda contact officer.
 */

export type PrivacyFormContext = 'volunteer' | 'inquiry';

export const PRIVACY_NOTICE_VERSION = '2026-12-draft-v1';
export const PRIVACY_NOTICE_APPROVED = false; // Flip to true after club contact confirms wording
export const PRIVACY_CONTACT_EMAIL = 'secretary@lionsclubbalangoda.org';

export const PRIVACY_CONSENT_ERROR_MESSAGE =
  'Please read the privacy notice and confirm your consent before submitting.';

export interface PrivacyNoticeContent {
  heading: string;
  whatWeCollect: string;
  whyWeCollect: string;
  whoCanSeeIt: string;
  retentionAndRemoval: string;
  checkboxLabel: string;
}

const CONTEXT_DETAILS: Record<
  PrivacyFormContext,
  { whatWeCollect: string; whyWeCollect: string; retentionPeriod: string }
> = {
  volunteer: {
    whatWeCollect:
      'Your full name, email address, phone number, selected area of service interest, and any optional motivation or skills message you share.',
    whyWeCollect:
      'To review your volunteer application and contact you about upcoming Lions Club of Balangoda community service activities.',
    retentionPeriod:
      'Up to 24 months after your last contact or completion of your volunteering interest (subject to final confirmation by the club committee).',
  },
  inquiry: {
    whatWeCollect:
      'Your name, email address, optional phone number or organization name, inquiry category, subject, and message.',
    whyWeCollect:
      'To respond to your inquiry, sponsorship request, partnership proposal, or feedback.',
    retentionPeriod:
      'Up to 12 months after your inquiry is resolved (subject to final confirmation by the club committee).',
  },
};

export function getPrivacyNoticeContent(context: PrivacyFormContext): PrivacyNoticeContent {
  const details = CONTEXT_DETAILS[context];
  return {
    heading: 'Privacy Notice',
    whatWeCollect: details.whatWeCollect,
    whyWeCollect: details.whyWeCollect,
    whoCanSeeIt:
      'Only authorized Lions Club of Balangoda administrators can view submissions through the secured CMS portal. We do not sell or publish your personal details.',
    retentionAndRemoval: `${details.retentionPeriod} To request access, correction, or removal of your data at any time, email ${PRIVACY_CONTACT_EMAIL}.`,
    checkboxLabel:
      'I have read the privacy notice above and consent to the Lions Club of Balangoda collecting and using my submitted information solely to respond to my request.',
  };
}

/**
 * Strictly validates that the submitter gave explicit affirmative consent (`true`).
 */
export function validatePrivacyConsent(rawConsent: unknown): {
  valid: boolean;
  error?: string;
} {
  if (rawConsent === true) {
    return { valid: true };
  }
  return {
    valid: false,
    error: PRIVACY_CONSENT_ERROR_MESSAGE,
  };
}
