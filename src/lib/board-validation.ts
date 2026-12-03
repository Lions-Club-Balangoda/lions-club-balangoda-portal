import { validateLionisticYearFormat, sanitizeMemberText } from './board.ts';
import type { MemberStatus } from '../types/board.ts';

export interface BoardMemberValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
  sanitizedData?: Record<string, unknown>;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidImageUrl(url: string): boolean {
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateBoardMemberCreateInput(rawBody: unknown): BoardMemberValidationResult {
  const errors: Record<string, string> = {};
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;

  const fullName = sanitizeMemberText(typeof body.fullName === 'string' ? body.fullName : '');
  if (!fullName || fullName.length < 2) {
    errors.fullName = 'Full name is required (minimum 2 characters).';
  } else if (fullName.length > 150) {
    errors.fullName = 'Full name must not exceed 150 characters.';
  }

  const designation = sanitizeMemberText(
    typeof body.designation === 'string' ? body.designation : ''
  );
  if (!designation || designation.length < 2) {
    errors.designation = 'Designation is required (minimum 2 characters).';
  } else if (designation.length > 100) {
    errors.designation = 'Designation must not exceed 100 characters.';
  }

  const termId = typeof body.termId === 'string' ? body.termId.trim() : '';
  if (!termId || !validateLionisticYearFormat(termId)) {
    errors.termId = 'Valid Lionistic Year is required (e.g., 2025-2026).';
  }

  const lionTitle =
    typeof body.lionTitle === 'string' && body.lionTitle.trim()
      ? sanitizeMemberText(body.lionTitle)
      : null;
  if (lionTitle && lionTitle.length > 50) {
    errors.lionTitle = 'Lion title must not exceed 50 characters.';
  }

  const bio =
    typeof body.bio === 'string' && body.bio.trim() ? sanitizeMemberText(body.bio) : null;
  if (bio && bio.length > 2000) {
    errors.bio = 'Bio must not exceed 2000 characters.';
  }

  const profileImageUrl =
    typeof body.profileImageUrl === 'string' && body.profileImageUrl.trim()
      ? body.profileImageUrl.trim()
      : null;
  if (profileImageUrl) {
    if (profileImageUrl.length > 1024) {
      errors.profileImageUrl = 'Photo URL must not exceed 1024 characters.';
    } else if (!isValidImageUrl(profileImageUrl)) {
      errors.profileImageUrl = 'Photo URL must be a valid relative path or http(s) URL.';
    }
  }

  const contactEmail =
    typeof body.contactEmail === 'string' && body.contactEmail.trim()
      ? body.contactEmail.trim()
      : null;
  if (contactEmail) {
    if (contactEmail.length > 255 || !EMAIL_REGEX.test(contactEmail)) {
      errors.contactEmail = 'Please enter a valid email address.';
    }
  }

  const contactPhone =
    typeof body.contactPhone === 'string' && body.contactPhone.trim()
      ? sanitizeMemberText(body.contactPhone)
      : null;
  if (contactPhone && contactPhone.length > 50) {
    errors.contactPhone = 'Contact phone must not exceed 50 characters.';
  }

  let displayOrder = 0;
  if (body.displayOrder !== undefined && body.displayOrder !== null && body.displayOrder !== '') {
    const parsed = Number(body.displayOrder);
    if (!Number.isInteger(parsed) || parsed < 0) {
      errors.displayOrder = 'Display order must be a non-negative integer.';
    } else {
      displayOrder = parsed;
    }
  }

  let status: MemberStatus = 'ACTIVE';
  if (body.status !== undefined) {
    if (body.status === 'ACTIVE' || body.status === 'INACTIVE') {
      status = body.status;
    } else {
      errors.status = 'Status must be ACTIVE or INACTIVE.';
    }
  }

  if (Object.keys(errors).length > 0) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    errors: {},
    sanitizedData: {
      fullName,
      designation,
      termId,
      lionTitle,
      bio,
      profileImageUrl,
      contactEmail,
      contactPhone,
      displayOrder,
      status,
    },
  };
}

export function validateBoardMemberUpdateInput(rawBody: unknown): BoardMemberValidationResult {
  const errors: Record<string, string> = {};
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const sanitizedData: Record<string, unknown> = {};

  if (body.fullName !== undefined) {
    const fullName = sanitizeMemberText(typeof body.fullName === 'string' ? body.fullName : '');
    if (!fullName || fullName.length < 2) {
      errors.fullName = 'Full name must be at least 2 characters.';
    } else if (fullName.length > 150) {
      errors.fullName = 'Full name must not exceed 150 characters.';
    } else {
      sanitizedData.fullName = fullName;
    }
  }

  if (body.designation !== undefined) {
    const designation = sanitizeMemberText(
      typeof body.designation === 'string' ? body.designation : ''
    );
    if (!designation || designation.length < 2) {
      errors.designation = 'Designation must be at least 2 characters.';
    } else if (designation.length > 100) {
      errors.designation = 'Designation must not exceed 100 characters.';
    } else {
      sanitizedData.designation = designation;
    }
  }

  if (body.termId !== undefined) {
    const termId = typeof body.termId === 'string' ? body.termId.trim() : '';
    if (!termId || !validateLionisticYearFormat(termId)) {
      errors.termId = 'Valid Lionistic Year is required (e.g., 2025-2026).';
    } else {
      sanitizedData.termId = termId;
    }
  }

  if (body.lionTitle !== undefined) {
    const lionTitle =
      typeof body.lionTitle === 'string' && body.lionTitle.trim()
        ? sanitizeMemberText(body.lionTitle)
        : null;
    if (lionTitle && lionTitle.length > 50) {
      errors.lionTitle = 'Lion title must not exceed 50 characters.';
    } else {
      sanitizedData.lionTitle = lionTitle;
    }
  }

  if (body.bio !== undefined) {
    const bio =
      typeof body.bio === 'string' && body.bio.trim() ? sanitizeMemberText(body.bio) : null;
    if (bio && bio.length > 2000) {
      errors.bio = 'Bio must not exceed 2000 characters.';
    } else {
      sanitizedData.bio = bio;
    }
  }

  if (body.profileImageUrl !== undefined) {
    const profileImageUrl =
      typeof body.profileImageUrl === 'string' && body.profileImageUrl.trim()
        ? body.profileImageUrl.trim()
        : null;
    if (profileImageUrl) {
      if (profileImageUrl.length > 1024) {
        errors.profileImageUrl = 'Photo URL must not exceed 1024 characters.';
      } else if (!isValidImageUrl(profileImageUrl)) {
        errors.profileImageUrl = 'Photo URL must be a valid relative path or http(s) URL.';
      } else {
        sanitizedData.profileImageUrl = profileImageUrl;
      }
    } else {
      sanitizedData.profileImageUrl = null;
    }
  }

  if (body.contactEmail !== undefined) {
    const contactEmail =
      typeof body.contactEmail === 'string' && body.contactEmail.trim()
        ? body.contactEmail.trim()
        : null;
    if (contactEmail && (contactEmail.length > 255 || !EMAIL_REGEX.test(contactEmail))) {
      errors.contactEmail = 'Please enter a valid email address.';
    } else {
      sanitizedData.contactEmail = contactEmail;
    }
  }

  if (body.contactPhone !== undefined) {
    const contactPhone =
      typeof body.contactPhone === 'string' && body.contactPhone.trim()
        ? sanitizeMemberText(body.contactPhone)
        : null;
    if (contactPhone && contactPhone.length > 50) {
      errors.contactPhone = 'Contact phone must not exceed 50 characters.';
    } else {
      sanitizedData.contactPhone = contactPhone;
    }
  }

  if (body.displayOrder !== undefined) {
    const parsed = Number(body.displayOrder);
    if (!Number.isInteger(parsed) || parsed < 0) {
      errors.displayOrder = 'Display order must be a non-negative integer.';
    } else {
      sanitizedData.displayOrder = parsed;
    }
  }

  if (body.status !== undefined) {
    if (body.status === 'ACTIVE' || body.status === 'INACTIVE') {
      sanitizedData.status = body.status;
    } else {
      errors.status = 'Status must be ACTIVE or INACTIVE.';
    }
  }

  if (Object.keys(errors).length > 0) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    errors: {},
    sanitizedData,
  };
}
