/**
 * src/types/inquiry.ts
 * General Inquiry & Sponsorship Intake Types
 *
 * Story: LBW-52 (General inquiry & sponsorship intake form)
 * Schema Alignment: database/migrations/001_initial_schema.sql (general_inquiries)
 * Security Standards: SEC-01 (Data Privacy), SEC-02 (Input Validation & Sanitization)
 */

export const INQUIRY_TYPES = [
  'GENERAL',
  'SPONSORSHIP',
  'PARTNERSHIP',
  'DONATION',
  'FEEDBACK',
] as const;

export type InquiryType = (typeof INQUIRY_TYPES)[number];

export const INQUIRY_TYPE_LABELS: Record<InquiryType, string> = {
  GENERAL: 'General Inquiry',
  SPONSORSHIP: 'Sponsorship',
  PARTNERSHIP: 'Partnership',
  DONATION: 'Donation',
  FEEDBACK: 'Feedback',
};

export const INQUIRY_STATUSES = ['NEW', 'IN_PROGRESS', 'RESOLVED', 'SPAM'] as const;

export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

export const INQUIRY_STATUS_LABELS: Record<InquiryStatus, string> = {
  NEW: 'New',
  IN_PROGRESS: 'In Progress',
  RESOLVED: 'Resolved',
  SPAM: 'Spam',
};

/**
 * Formats canonical database status values for user-facing interfaces (e.g. 'NEW' -> 'New').
 */
export function formatInquiryStatus(status: InquiryStatus): string {
  return INQUIRY_STATUS_LABELS[status];
}

export interface InquirySubmissionInput {
  senderName: string;
  senderEmail: string;
  contactNumber?: string | null;
  organizationName?: string | null;
  inquiryType: InquiryType;
  subject?: string;
  messageContent: string;
}

export interface GeneralInquirySummary {
  inquiryId: string;
  senderName: string;
  inquiryType: InquiryType;
  subject: string;
  status: InquiryStatus;
  submittedAt: string;
}

export interface GeneralInquiryRecord extends GeneralInquirySummary {
  senderEmail: string;
  contactNumber: string | null;
  organizationName: string | null;
  messageContent: string;
  internalNotes: string | null;
  assignedTo: string | null;
  resolvedAt: string | null;
  updatedAt: string;
}

export interface InquiryValidationResult {
  isValid: boolean;
  isSpam?: boolean;
  errors: Record<string, string>;
  sanitizedData: {
    senderName: string;
    senderEmail: string;
    contactNumber: string | null;
    organizationName: string | null;
    inquiryType: InquiryType;
    subject: string;
    messageContent: string;
  };
}
