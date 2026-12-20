/**
 * Pure validation, safe link-building, and missing-content guards
 * for the About & Contact pages (LBW-33).
 *
 * Ensures missing or unverified fields are explicitly blocked from display
 * and that mailto: / tel: links are only emitted when syntactically valid.
 */

import type {
  AboutViewModel,
  ClubAboutInput,
  ContactViewModel,
  VerifiedContactInput,
} from '../types/about-contact.ts';

const EMAIL_PATTERN = /^[^\s@<>()[\]\\.,;:"]+@[^\s@<>()[\]\\.,;:"]+\.[^\s@<>()[\]\\.,;:"]{2,}$/;
const PHONE_ALLOWED_CHARS_PATTERN = /^[+]?[\d\s\-().]+$/;

/**
 * Normalizes an optional text value: trims whitespace and returns null if empty.
 */
export function normalizeText(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Builds a safe mailto: href for a verified email address.
 * Rejects blank strings, whitespace, control characters, and malformed addresses.
 */
export function buildMailtoHref(email: string | null | undefined): string | null {
  if (typeof email !== 'string' || /[\r\n]/.test(email)) return null;
  const normalized = normalizeText(email);
  if (!normalized) return null;
  if (!EMAIL_PATTERN.test(normalized)) return null;
  return `mailto:${normalized}`;
}

/**
 * Builds a safe tel: href for a verified phone number.
 * Preserves a leading '+' if present, strips formatting separators, and
 * requires between 7 and 15 digits (ITU-T E.164 bounds).
 */
export function buildTelHref(phone: string | null | undefined): string | null {
  if (typeof phone !== 'string' || /[\r\n]/.test(phone)) return null;
  const normalized = normalizeText(phone);
  if (!normalized) return null;
  if (!PHONE_ALLOWED_CHARS_PATTERN.test(normalized)) return null;

  const hasLeadingPlus = normalized.startsWith('+');
  const digits = normalized.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;

  return `tel:${hasLeadingPlus ? '+' : ''}${digits}`;
}

/**
 * Validates optional latitude/longitude coordinates and returns an OpenStreetMap URL.
 */
export function buildMapsHref(
  coordinates: { latitude: number; longitude: number } | null | undefined
): string | null {
  if (!coordinates) return null;
  const { latitude, longitude } = coordinates;
  if (
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return null;
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return null;
  }
  return `https://www.openstreetmap.org/?mlat=${encodeURIComponent(latitude)}&mlon=${encodeURIComponent(longitude)}#map=16/${encodeURIComponent(latitude)}/${encodeURIComponent(longitude)}`;
}

/**
 * Resolves a verified contact object into a safe view model.
 * Any missing or invalid field is normalized to null and listed in missingFields
 * so UI components can omit it without fabricating placeholder values.
 */
export function resolveContactViewModel(input: VerifiedContactInput): ContactViewModel {
  const clubName = normalizeText(input.clubName);
  const district = normalizeText(input.district);
  const motto = normalizeText(input.motto);

  const rawEmail = normalizeText(input.email);
  const mailtoHref = buildMailtoHref(rawEmail);
  const email = mailtoHref ? rawEmail : null;

  const rawPhone = normalizeText(input.phone);
  const telHref = buildTelHref(rawPhone);
  const phone = telHref ? rawPhone : null;

  const address = normalizeText(input.address);
  const city = normalizeText(input.city);
  const country = normalizeText(input.country);
  const officeHours = normalizeText(input.officeHours);

  const mapsHref = buildMapsHref(input.coordinates);
  const coordinates = mapsHref && input.coordinates ? input.coordinates : null;

  const hasAddress = Boolean(address || city || country);
  const hasEmail = Boolean(email && mailtoHref);
  const hasPhone = Boolean(phone && telHref);
  const hasOfficeHours = Boolean(officeHours);
  const hasCoordinates = Boolean(coordinates && mapsHref);

  const missingFields: string[] = [];
  if (!hasAddress) missingFields.push('address');
  if (!hasEmail) missingFields.push('email');
  if (!hasPhone) missingFields.push('phone');
  if (!hasOfficeHours) missingFields.push('officeHours');
  if (!hasCoordinates) missingFields.push('coordinates');

  return {
    clubName,
    district,
    motto,
    email,
    mailtoHref,
    phone,
    telHref,
    address,
    city,
    country,
    officeHours,
    coordinates,
    mapsHref,
    hasAddress,
    hasEmail,
    hasPhone,
    hasOfficeHours,
    hasCoordinates,
    missingFields,
  };
}

/**
 * Resolves verified About-page club content into a safe view model.
 * Tracks optional club-supplied fields that are not yet approved for publication.
 */
export function resolveAboutViewModel(input: ClubAboutInput): AboutViewModel {
  const clubName = normalizeText(input.clubName);
  const district = normalizeText(input.district);
  const motto = normalizeText(input.missionVision.motto);
  const mission = normalizeText(input.missionVision.mission);
  const vision = normalizeText(input.missionVision.vision);
  const purpose = normalizeText(input.missionVision.purpose);
  const charterDistrict = normalizeText(input.history.charterDistrict);
  const regionServed = normalizeText(input.history.regionServed);
  const establishedSummary = normalizeText(input.history.establishedSummary);
  const keyCommitments = (input.history.keyCommitments ?? [])
    .map((item) => normalizeText(item))
    .filter((item): item is string => item !== null);
  const charterDate = normalizeText(input.charterDate);
  const charterPresident = normalizeText(input.charterPresident);
  const extendedHistory = normalizeText(input.extendedHistory);

  const missingFields: string[] = [];
  if (!mission) missingFields.push('mission');
  if (!vision) missingFields.push('vision');
  if (!establishedSummary) missingFields.push('establishedSummary');
  if (!charterDate) missingFields.push('charterDate');
  if (!charterPresident) missingFields.push('charterPresident');
  if (!extendedHistory) missingFields.push('extendedHistory');

  return {
    clubName,
    district,
    motto,
    mission,
    vision,
    purpose,
    charterDistrict,
    regionServed,
    establishedSummary,
    keyCommitments,
    servicePillars: input.servicePillars,
    charterDate,
    charterPresident,
    extendedHistory,
    missingFields,
  };
}
