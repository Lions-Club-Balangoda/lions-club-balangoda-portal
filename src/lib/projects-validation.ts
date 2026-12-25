/**
 * src/lib/projects-validation.ts
 * Server-Side Validation and Sanitization for Projects CMS (LBW-44)
 *
 * Story: LBW-44 (Create and Edit Projects with Validated Forms)
 * Acceptance Criteria Covered:
 *   - AC1: Authorized users can create and edit projects
 *   - AC2: Fields include title, slug, summary, description, category, date, location, impact metrics, cover image and status
 *   - AC3: Server-side validation and structured field-level error messages
 *   - AC6: Duplicate slugs rejected clearly
 *
 * Security Standards: SEC-02 (Input Validation), SEC-03 (Sanitization & Stored XSS Defense)
 */

import type { DatabaseSync } from 'node:sqlite';
import type {
  ServicePillar,
  ContentStatus,
  ProjectImpactMetric,
  ProjectGalleryImage,
} from '../types/project.ts';
import { sanitizeProjectDescription } from './projects.ts';
import { sanitizeSlug, sanitizeText } from './security/sanitization.ts';
import { checkProjectSlugExists, verifyMediaAssetExists } from './projects-repository.ts';

export const VALID_PROJECT_CATEGORIES: readonly ServicePillar[] = [
  'HEALTHCARE',
  'EDUCATION',
  'ENVIRONMENT',
  'POVERTY_RELIEF',
  'OTHER',
] as const;

export const VALID_CONTENT_STATUSES: readonly ContentStatus[] = [
  'DRAFT',
  'PUBLISHED',
  'ARCHIVED',
] as const;

export interface ProjectValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
  sanitizedData: {
    title: string;
    slug: string;
    category: ServicePillar;
    summary: string;
    description: string;
    eventDate: string;
    location: string;
    status: ContentStatus;
    coverImageUrl: string | null;
    coverAssetId?: string | null;
    impactMetrics?: ProjectImpactMetric[];
    gallery?: ProjectGalleryImage[];
    photos?: string[];
  };
}

export interface ProjectUpdateValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
  sanitizedData: Partial<ProjectValidationResult['sanitizedData']>;
}

export interface ValidationOptions {
  db?: DatabaseSync;
  excludeProjectId?: string;
  checkDuplicateSlug?: boolean;
  checkMediaAssetExists?: boolean;
}

function validateCoverAssetIdField(
  rawValue: unknown,
  options: ValidationOptions
): { value: string | null; error?: string } {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return { value: null };
  }

  if (typeof rawValue !== 'string') {
    return { value: null, error: 'Cover asset ID must be a valid string or null.' };
  }

  const trimmedId = rawValue.trim();
  if (!trimmedId) {
    return { value: null };
  }

  if (trimmedId.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(trimmedId)) {
    return { value: null, error: 'Cover asset ID contains invalid characters.' };
  }

  if (options.checkMediaAssetExists !== false && !verifyMediaAssetExists(trimmedId, options.db)) {
    return {
      value: null,
      error: 'The referenced cover image asset does not exist. Please upload the image again.',
    };
  }

  return { value: trimmedId };
}

/**
 * Validates an incoming project creation payload (LBW-44 AC-2, AC-3, AC-6).
 */
const MAX_GALLERY_ITEMS = 20;

function validateGalleryField(rawGallery: unknown): {
  gallery?: ProjectGalleryImage[];
  error?: string;
} {
  if (rawGallery === undefined) return {};
  if (rawGallery === null) return { gallery: [] };
  if (!Array.isArray(rawGallery)) {
    return { error: 'Gallery must be an array of image items.' };
  }
  if (rawGallery.length > MAX_GALLERY_ITEMS) {
    return { error: `Gallery cannot exceed ${MAX_GALLERY_ITEMS} images.` };
  }

  const normalizedItems: ProjectGalleryImage[] = [];
  const seenUrls = new Set<string>();

  for (let i = 0; i < rawGallery.length; i++) {
    const item = rawGallery[i];
    if (!item || typeof item !== 'object') {
      return { error: `Gallery item #${i + 1} must be an object.` };
    }
    const g = item as Record<string, unknown>;
    const rawUrl = typeof g.imageUrl === 'string' ? g.imageUrl.trim() : '';
    if (!rawUrl) {
      return { error: `Gallery item #${i + 1} is missing an image URL.` };
    }
    if (rawUrl.length > 2048 || (!/^https?:\/\//i.test(rawUrl) && !rawUrl.startsWith('/'))) {
      return {
        error: `Gallery item #${i + 1} must have a valid HTTP/HTTPS URL or root-relative path.`,
      };
    }

    if (seenUrls.has(rawUrl)) continue;
    seenUrls.add(rawUrl);

    const rawCaption = typeof g.caption === 'string' ? sanitizeText(g.caption.trim(), 300) : '';
    const caption = rawCaption.length > 0 ? rawCaption : null;
    const displayOrder =
      typeof g.displayOrder === 'number' && Number.isFinite(g.displayOrder)
        ? g.displayOrder
        : normalizedItems.length;

    normalizedItems.push({
      id: typeof g.id === 'string' && g.id.trim() ? g.id.trim() : undefined,
      imageUrl: rawUrl,
      caption,
      displayOrder,
    });
  }

  normalizedItems.sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  const ordered = normalizedItems.map((item, idx) => ({
    ...item,
    displayOrder: idx,
  }));

  return { gallery: ordered };
}

export function validateProjectCreateInput(
  raw: unknown,
  options: ValidationOptions = {}
): ProjectValidationResult {
  const errors: Record<string, string> = {};

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      isValid: false,
      errors: { form: 'Invalid request body. Form data is required.' },
      sanitizedData: {
        title: '',
        slug: '',
        category: 'OTHER',
        summary: '',
        description: '',
        eventDate: '',
        location: '',
        status: 'DRAFT',
        coverImageUrl: null,
      },
    };
  }

  const data = raw as Record<string, unknown>;

  // 1. Title validation (Required, 5-200 characters)
  let rawTitle = '';
  if (typeof data.title === 'string') {
    rawTitle = data.title.trim();
  }
  if (!rawTitle) {
    errors.title = 'Project title is required.';
  } else if (rawTitle.length < 5) {
    errors.title = 'Title must be at least 5 characters long.';
  } else if (rawTitle.length > 200) {
    errors.title = 'Title must not exceed 200 characters.';
  }

  // 2. Category validation (Required, must be one of VALID_PROJECT_CATEGORIES)
  const rawCategory = typeof data.category === 'string' ? data.category.trim().toUpperCase() : '';
  if (!rawCategory) {
    errors.category = 'Project category is required.';
  } else if (!VALID_PROJECT_CATEGORIES.includes(rawCategory as ServicePillar)) {
    errors.category = `Invalid category. Allowed categories: ${VALID_PROJECT_CATEGORIES.join(', ')}.`;
  }

  // 3. Summary validation (Required, 10-500 characters)
  let rawSummary = '';
  if (typeof data.summary === 'string') {
    rawSummary = data.summary.trim();
  }
  if (!rawSummary) {
    errors.summary = 'Project summary is required.';
  } else if (rawSummary.length < 10) {
    errors.summary = 'Summary must be at least 10 characters long.';
  } else if (rawSummary.length > 500) {
    errors.summary = 'Summary must not exceed 500 characters.';
  }

  // 4. Description (content/narrative) validation (Required, non-empty text, XSS sanitized)
  let rawDescription = '';
  if (typeof data.description === 'string') {
    rawDescription = data.description;
  }
  const sanitizedDescription = sanitizeProjectDescription(rawDescription);
  const plainTextDescription = sanitizedDescription.replace(/<[^>]*>/g, '').trim();
  if (!plainTextDescription) {
    errors.description = 'Project description is required.';
  }

  // 5. Event Date validation (Required, YYYY-MM-DD format)
  let validEventDate = '';
  if (typeof data.eventDate === 'string' && data.eventDate.trim()) {
    const trimmedDate = data.eventDate.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
      errors.eventDate = 'Event date must be in YYYY-MM-DD format.';
    } else {
      const parsedDate = new Date(trimmedDate);
      if (isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== trimmedDate) {
        errors.eventDate = 'Invalid event calendar date.';
      } else {
        validEventDate = trimmedDate;
      }
    }
  } else {
    errors.eventDate = 'Event date is required.';
  }

  // 6. Location validation (Required, 2-200 characters)
  let rawLocation = '';
  if (typeof data.location === 'string') {
    rawLocation = data.location.trim();
  }
  if (!rawLocation) {
    errors.location = 'Project location is required.';
  } else if (rawLocation.length < 2) {
    errors.location = 'Location must be at least 2 characters long.';
  } else if (rawLocation.length > 200) {
    errors.location = 'Location must not exceed 200 characters.';
  }

  // 7. Status validation (Optional, default DRAFT)
  let status: ContentStatus = 'DRAFT';
  if (data.status !== undefined && data.status !== null) {
    const rawStatus = String(data.status).trim().toUpperCase();
    if (!VALID_CONTENT_STATUSES.includes(rawStatus as ContentStatus)) {
      errors.status = `Invalid content status. Allowed statuses: ${VALID_CONTENT_STATUSES.join(', ')}.`;
    } else {
      status = rawStatus as ContentStatus;
    }
  }

  // 8. Cover Image URL validation (Optional, valid URL format, max 2048 chars)
  let coverImageUrl: string | null = null;
  if (
    data.coverImageUrl !== undefined &&
    data.coverImageUrl !== null &&
    data.coverImageUrl !== ''
  ) {
    if (typeof data.coverImageUrl === 'string' && data.coverImageUrl.trim()) {
      const trimmedUrl = data.coverImageUrl.trim();
      if (trimmedUrl.length > 2048) {
        errors.coverImageUrl = 'Cover image URL must not exceed 2048 characters.';
      } else if (!/^https?:\/\//i.test(trimmedUrl) && !trimmedUrl.startsWith('/')) {
        errors.coverImageUrl =
          'Cover image URL must be a valid HTTP/HTTPS URL or root-relative path.';
      } else {
        coverImageUrl = trimmedUrl;
      }
    } else {
      errors.coverImageUrl = 'Cover image URL must be a string.';
    }
  }

  // 8b. Cover Asset ID validation (Optional link to media_assets)
  const assetValidation = validateCoverAssetIdField(data.coverAssetId, options);
  if (assetValidation.error) {
    errors.coverAssetId = assetValidation.error;
  }
  const coverAssetId = coverImageUrl === null ? null : assetValidation.value;

  // 9. Slug validation & Duplicate check (AC-6)
  let slug = '';
  if (typeof data.slug === 'string' && data.slug.trim()) {
    slug = sanitizeSlug(data.slug.trim());
    if (!slug) {
      errors.slug =
        'Slug contains invalid characters. Use lowercase letters, numbers, and hyphens.';
    } else if (slug.length > 100) {
      errors.slug = 'Slug must not exceed 100 characters.';
    }
  } else if (rawTitle) {
    slug = sanitizeSlug(rawTitle);
  }

  if (slug && options.checkDuplicateSlug !== false) {
    const isDuplicate = checkProjectSlugExists(slug, options.excludeProjectId, options.db);
    if (isDuplicate) {
      errors.slug = 'A project with this slug already exists. Please choose a unique slug.';
    }
  }

  // 10. Impact Metrics validation (Optional, structured array)
  let impactMetrics: ProjectImpactMetric[] | undefined = undefined;
  if (data.impactMetrics !== undefined && data.impactMetrics !== null) {
    if (!Array.isArray(data.impactMetrics)) {
      errors.impactMetrics = 'Impact metrics must be an array of metric items.';
    } else {
      const validatedMetrics: ProjectImpactMetric[] = [];
      for (let i = 0; i < data.impactMetrics.length; i++) {
        const item = data.impactMetrics[i];
        if (!item || typeof item !== 'object') {
          errors.impactMetrics = `Impact metric item #${i + 1} must be an object.`;
          break;
        }

        const m = item as Record<string, unknown>;
        const label = typeof m.label === 'string' ? sanitizeText(m.label.trim(), 100) : '';
        const rawVal = m.value;
        const value =
          typeof rawVal === 'number'
            ? String(rawVal)
            : typeof rawVal === 'string'
              ? sanitizeText(rawVal.trim(), 50)
              : '';

        if (!label) {
          errors.impactMetrics = `Impact metric item #${i + 1} must have a non-empty label.`;
          break;
        }
        if (!value) {
          errors.impactMetrics = `Impact metric item #${i + 1} must have a non-empty value.`;
          break;
        }

        const prefix =
          typeof m.prefix === 'string' && m.prefix.length > 0 ? m.prefix.slice(0, 20) : null;
        const suffix =
          typeof m.suffix === 'string' && m.suffix.length > 0 ? m.suffix.slice(0, 20) : null;

        validatedMetrics.push({
          label,
          value,
          prefix,
          suffix,
        });
      }

      if (!errors.impactMetrics) {
        impactMetrics = validatedMetrics;
      }
    }
  }

  // 11. Photos / Gallery URLs validation (Optional array)
  const galleryResult = validateGalleryField(data.gallery);
  if (galleryResult.error) {
    errors.gallery = galleryResult.error;
  }

  let photos: string[] | undefined = undefined;
  if (data.photos !== undefined && data.photos !== null) {
    if (!Array.isArray(data.photos)) {
      errors.photos = 'Photos must be an array of image URL strings.';
    } else {
      const validatedPhotos: string[] = [];
      for (const p of data.photos) {
        if (typeof p === 'string' && p.trim()) {
          const cleanPhoto = p.trim();
          if (cleanPhoto.length <= 2048) {
            validatedPhotos.push(cleanPhoto);
          }
        }
      }
      photos = validatedPhotos;
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    sanitizedData: {
      title: rawTitle,
      slug: slug || sanitizeSlug(rawTitle),
      category: (rawCategory as ServicePillar) || 'OTHER',
      summary: rawSummary,
      description: sanitizedDescription,
      eventDate: validEventDate,
      location: rawLocation,
      status,
      coverImageUrl,
      coverAssetId,
      impactMetrics,
      gallery: galleryResult.gallery,
      photos,
    },
  };
}

/**
 * Validates a partial project update payload (LBW-44 AC-2, AC-3, AC-6).
 */
export function validateProjectUpdateInput(
  raw: unknown,
  options: ValidationOptions = {}
): ProjectUpdateValidationResult {
  const errors: Record<string, string> = {};

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      isValid: false,
      errors: { form: 'Invalid request body. Form data is required.' },
      sanitizedData: {},
    };
  }

  const data = raw as Record<string, unknown>;
  const sanitized: Partial<ProjectValidationResult['sanitizedData']> = {};

  // Title
  if (data.title !== undefined) {
    if (typeof data.title !== 'string') {
      errors.title = 'Title must be a text string.';
    } else {
      const rawTitle = data.title.trim();
      if (!rawTitle) {
        errors.title = 'Project title cannot be empty.';
      } else if (rawTitle.length < 5) {
        errors.title = 'Title must be at least 5 characters long.';
      } else if (rawTitle.length > 200) {
        errors.title = 'Title must not exceed 200 characters.';
      } else {
        sanitized.title = rawTitle;
      }
    }
  }

  // Category
  if (data.category !== undefined) {
    if (typeof data.category !== 'string') {
      errors.category = 'Category must be a text string.';
    } else {
      const rawCategory = data.category.trim().toUpperCase();
      if (!VALID_PROJECT_CATEGORIES.includes(rawCategory as ServicePillar)) {
        errors.category = `Invalid category. Allowed categories: ${VALID_PROJECT_CATEGORIES.join(', ')}.`;
      } else {
        sanitized.category = rawCategory as ServicePillar;
      }
    }
  }

  // Summary
  if (data.summary !== undefined) {
    if (typeof data.summary !== 'string') {
      errors.summary = 'Summary must be a text string.';
    } else {
      const rawSummary = data.summary.trim();
      if (!rawSummary) {
        errors.summary = 'Summary cannot be empty.';
      } else if (rawSummary.length < 10) {
        errors.summary = 'Summary must be at least 10 characters long.';
      } else if (rawSummary.length > 500) {
        errors.summary = 'Summary must not exceed 500 characters.';
      } else {
        sanitized.summary = rawSummary;
      }
    }
  }

  // Description
  if (data.description !== undefined) {
    if (typeof data.description !== 'string') {
      errors.description = 'Description must be a text string.';
    } else {
      const sanitizedDescription = sanitizeProjectDescription(data.description);
      const plainText = sanitizedDescription.replace(/<[^>]*>/g, '').trim();
      if (!plainText) {
        errors.description = 'Description cannot be empty.';
      } else {
        sanitized.description = sanitizedDescription;
      }
    }
  }

  // Event Date
  if (data.eventDate !== undefined) {
    if (typeof data.eventDate !== 'string') {
      errors.eventDate = 'Event date must be a string in YYYY-MM-DD format.';
    } else {
      const trimmedDate = data.eventDate.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
        errors.eventDate = 'Event date must be in YYYY-MM-DD format.';
      } else {
        const parsedDate = new Date(trimmedDate);
        if (isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== trimmedDate) {
          errors.eventDate = 'Invalid event calendar date.';
        } else {
          sanitized.eventDate = trimmedDate;
        }
      }
    }
  }

  // Location
  if (data.location !== undefined) {
    if (typeof data.location !== 'string') {
      errors.location = 'Location must be a text string.';
    } else {
      const rawLocation = data.location.trim();
      if (!rawLocation) {
        errors.location = 'Location cannot be empty.';
      } else if (rawLocation.length < 2) {
        errors.location = 'Location must be at least 2 characters long.';
      } else if (rawLocation.length > 200) {
        errors.location = 'Location must not exceed 200 characters.';
      } else {
        sanitized.location = rawLocation;
      }
    }
  }

  // Status
  if (data.status !== undefined) {
    const rawStatus = String(data.status).trim().toUpperCase();
    if (!VALID_CONTENT_STATUSES.includes(rawStatus as ContentStatus)) {
      errors.status = `Invalid content status. Allowed statuses: ${VALID_CONTENT_STATUSES.join(', ')}.`;
    } else {
      sanitized.status = rawStatus as ContentStatus;
    }
  }

  // Cover Image URL
  if (data.coverImageUrl !== undefined) {
    if (data.coverImageUrl === null || data.coverImageUrl === '') {
      sanitized.coverImageUrl = null;
    } else if (typeof data.coverImageUrl === 'string') {
      const trimmed = data.coverImageUrl.trim();
      if (trimmed.length > 2048) {
        errors.coverImageUrl = 'Cover image URL must not exceed 2048 characters.';
      } else if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/')) {
        errors.coverImageUrl =
          'Cover image URL must be a valid HTTP/HTTPS URL or root-relative path.';
      } else {
        sanitized.coverImageUrl = trimmed;
      }
    } else {
      errors.coverImageUrl = 'Cover image URL must be a string or null.';
    }
  }

  // Cover Asset ID (optional; preserved when omitted, cleared when coverImageUrl is cleared)
  if (data.coverAssetId !== undefined) {
    const assetValidation = validateCoverAssetIdField(data.coverAssetId, options);
    if (assetValidation.error) {
      errors.coverAssetId = assetValidation.error;
    } else {
      sanitized.coverAssetId = sanitized.coverImageUrl === null ? null : assetValidation.value;
    }
  } else if (sanitized.coverImageUrl === null) {
    sanitized.coverAssetId = null;
  }

  // Slug & Duplicate check (AC-6)
  if (data.slug !== undefined) {
    if (typeof data.slug !== 'string') {
      errors.slug = 'Slug must be a text string.';
    } else {
      const cleanSlug = sanitizeSlug(data.slug.trim());
      if (!cleanSlug) {
        errors.slug = 'Slug cannot be empty.';
      } else if (cleanSlug.length > 100) {
        errors.slug = 'Slug must not exceed 100 characters.';
      } else {
        if (options.checkDuplicateSlug !== false) {
          const isDuplicate = checkProjectSlugExists(
            cleanSlug,
            options.excludeProjectId,
            options.db
          );
          if (isDuplicate) {
            errors.slug = 'A project with this slug already exists. Please choose a unique slug.';
          }
        }
        sanitized.slug = cleanSlug;
      }
    }
  }

  // Impact Metrics
  if (data.impactMetrics !== undefined) {
    if (data.impactMetrics === null) {
      sanitized.impactMetrics = [];
    } else if (!Array.isArray(data.impactMetrics)) {
      errors.impactMetrics = 'Impact metrics must be an array of metric items.';
    } else {
      const validatedMetrics: ProjectImpactMetric[] = [];
      for (let i = 0; i < data.impactMetrics.length; i++) {
        const item = data.impactMetrics[i];
        if (!item || typeof item !== 'object') {
          errors.impactMetrics = `Impact metric item #${i + 1} must be an object.`;
          break;
        }

        const m = item as Record<string, unknown>;
        const label = typeof m.label === 'string' ? sanitizeText(m.label.trim(), 100) : '';
        const rawVal = m.value;
        const value =
          typeof rawVal === 'number'
            ? String(rawVal)
            : typeof rawVal === 'string'
              ? sanitizeText(rawVal.trim(), 50)
              : '';

        if (!label) {
          errors.impactMetrics = `Impact metric item #${i + 1} must have a non-empty label.`;
          break;
        }
        if (!value) {
          errors.impactMetrics = `Impact metric item #${i + 1} must have a non-empty value.`;
          break;
        }

        const prefix =
          typeof m.prefix === 'string' && m.prefix.length > 0 ? m.prefix.slice(0, 20) : null;
        const suffix =
          typeof m.suffix === 'string' && m.suffix.length > 0 ? m.suffix.slice(0, 20) : null;

        validatedMetrics.push({
          label,
          value,
          prefix,
          suffix,
        });
      }

      if (!errors.impactMetrics) {
        sanitized.impactMetrics = validatedMetrics;
      }
    }
  }

  // Gallery (structured with captions and displayOrder)
  const galleryResult = validateGalleryField(data.gallery);
  if (galleryResult.error) {
    errors.gallery = galleryResult.error;
  } else if (galleryResult.gallery !== undefined) {
    sanitized.gallery = galleryResult.gallery;
  }

  // Photos
  if (data.photos !== undefined) {
    if (data.photos === null) {
      sanitized.photos = [];
    } else if (!Array.isArray(data.photos)) {
      errors.photos = 'Photos must be an array of image URL strings.';
    } else {
      const validatedPhotos: string[] = [];
      for (const p of data.photos) {
        if (typeof p === 'string' && p.trim()) {
          const cleanPhoto = p.trim();
          if (cleanPhoto.length <= 2048) {
            validatedPhotos.push(cleanPhoto);
          }
        }
      }
      sanitized.photos = validatedPhotos;
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    sanitizedData: sanitized,
  };
}
