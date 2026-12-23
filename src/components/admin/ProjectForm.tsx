'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  Project,
  ServicePillar,
  ContentStatus,
  ProjectImpactMetric,
} from '../../types/project';
import { SERVICE_PILLAR_LABELS } from '../../lib/projects';
import type { UserRole } from '../../types/rbac';

export interface ProjectFormProps {
  mode: 'create' | 'edit';
  initialData?: Partial<Project> | null;
  projectId?: string;
  currentUser?: {
    userId: string;
    username: string;
    fullName: string;
    role: UserRole;
  } | null;
  onSuccessRedirect?: string;
}

const TECHNICAL_ERROR_PATTERN =
  /sqlite|foreign key|unique constraint|constraint failed|sql|syntax error|stack|enoent|econn/i;

function getSafeClientErrorMessage(status: number, serverError: unknown): string {
  const fallback =
    status >= 500
      ? 'Unable to save the project right now. Please try again later.'
      : 'Failed to save project. Please check your inputs and try again.';

  if (status >= 500 || typeof serverError !== 'string' || !serverError.trim()) {
    return fallback;
  }

  if (TECHNICAL_ERROR_PATTERN.test(serverError)) {
    return fallback;
  }

  return serverError;
}

function isSimulatedStagingUrl(url: string): boolean {
  return url.includes('res.cloudinary.com/lions-balangoda-staging/');
}

export function ProjectForm({
  mode,
  initialData,
  projectId,
  onSuccessRedirect = '/admin',
}: ProjectFormProps) {
  const router = useRouter();

  // Core Form Fields
  const [title, setTitle] = useState(initialData?.title || '');
  const [slug, setSlug] = useState(initialData?.slug || '');
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(
    Boolean(mode === 'edit' || (initialData?.slug && initialData.slug !== ''))
  );
  const [category, setCategory] = useState<ServicePillar>(initialData?.category || 'HEALTHCARE');
  const [summary, setSummary] = useState(initialData?.summary || '');
  const [description, setDescription] = useState(initialData?.description || '');
  const [eventDate, setEventDate] = useState(
    initialData?.eventDate || new Date().toISOString().split('T')[0]
  );
  const [location, setLocation] = useState(initialData?.location || 'Balangoda');
  const [status, setStatus] = useState<ContentStatus>(initialData?.status || 'DRAFT');
  const [coverImageUrl, setCoverImageUrl] = useState(initialData?.coverImageUrl || '');
  const [coverAssetId, setCoverAssetId] = useState<string | null>(
    initialData?.coverAssetId ?? null
  );
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [previewLoadError, setPreviewLoadError] = useState(false);
  const [isSimulatedUpload, setIsSimulatedUpload] = useState(
    Boolean(initialData?.coverImageUrl && isSimulatedStagingUrl(initialData.coverImageUrl))
  );
  const localPreviewUrlRef = useRef<string | null>(null);

  const revokeLocalPreview = useCallback(() => {
    if (localPreviewUrlRef.current) {
      URL.revokeObjectURL(localPreviewUrlRef.current);
      localPreviewUrlRef.current = null;
    }
    setLocalPreviewUrl(null);
  }, []);

  useEffect(() => {
    return () => {
      if (localPreviewUrlRef.current) {
        URL.revokeObjectURL(localPreviewUrlRef.current);
        localPreviewUrlRef.current = null;
      }
    };
  }, []);

  // Impact Metrics
  const [impactMetrics, setImpactMetrics] = useState<ProjectImpactMetric[]>(
    initialData?.impactMetrics && Array.isArray(initialData.impactMetrics)
      ? initialData.impactMetrics.map((m) => ({
          label: m.label || '',
          value: m.value !== undefined ? String(m.value) : '',
          prefix: m.prefix || null,
          suffix: m.suffix || null,
        }))
      : []
  );

  // Submission & UI States
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Auto-generate slug from title unless manually edited
  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTitle = e.target.value;
    setTitle(newTitle);
    if (!isSlugManuallyEdited) {
      const generated = newTitle
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-');
      setSlug(generated);
    }
  };

  const handleSlugChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSlug(e.target.value);
    setIsSlugManuallyEdited(true);
  };

  const handleRegenerateSlug = () => {
    const generated = title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-');
    setSlug(generated);
    setIsSlugManuallyEdited(false);
  };

  // Image Upload Handler integrating with LBW-42 Cloudinary API
  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.coverImageUrl;
      delete next.coverAssetId;
      return next;
    });

    if (file.size > 5 * 1024 * 1024) {
      setFieldErrors((prev) => ({
        ...prev,
        coverImageUrl: 'File size exceeds the maximum allowed limit of 5.0MB.',
      }));
      return;
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setFieldErrors((prev) => ({
        ...prev,
        coverImageUrl: 'Only JPEG, PNG, and WebP images are supported.',
      }));
      return;
    }

    // Immediate local blob preview (CSP img-src permits blob:)
    revokeLocalPreview();
    const objectUrl = URL.createObjectURL(file);
    localPreviewUrlRef.current = objectUrl;
    setLocalPreviewUrl(objectUrl);
    setPreviewLoadError(false);

    setIsUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', 'lions-balangoda/projects');
      formData.append('altText', title.trim() || 'Project Cover Image');

      const res = await fetch('/api/media/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        const uploadedUrl = data.secureUrl || data.data?.secureUrl;
        const uploadedAssetId =
          typeof data.data?.assetId === 'string' && data.data.assetId.trim()
            ? data.data.assetId.trim()
            : null;
        if (uploadedUrl) {
          setCoverImageUrl(uploadedUrl);
          setCoverAssetId(uploadedAssetId);
          setIsSimulatedUpload(isSimulatedStagingUrl(uploadedUrl));
        } else {
          throw new Error('Image URL missing in upload response.');
        }
      } else {
        revokeLocalPreview();
        setIsSimulatedUpload(false);
        setFieldErrors((prev) => ({
          ...prev,
          coverImageUrl: data?.error || 'Failed to upload image. Please try again.',
        }));
      }
    } catch {
      revokeLocalPreview();
      setIsSimulatedUpload(false);
      setFieldErrors((prev) => ({
        ...prev,
        coverImageUrl: 'Network error occurred during image upload.',
      }));
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleCoverUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newUrl = e.target.value;
    revokeLocalPreview();
    setCoverImageUrl(newUrl);
    setCoverAssetId(null);
    setPreviewLoadError(false);
    setIsSimulatedUpload(isSimulatedStagingUrl(newUrl));
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.coverImageUrl;
      delete next.coverAssetId;
      return next;
    });
  };

  const handleRemoveCoverImage = () => {
    revokeLocalPreview();
    setCoverImageUrl('');
    setCoverAssetId(null);
    setPreviewLoadError(false);
    setIsSimulatedUpload(false);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.coverImageUrl;
      delete next.coverAssetId;
      return next;
    });
  };

  // Impact Metrics List Handlers
  const handleAddMetric = () => {
    setImpactMetrics((prev) => [...prev, { label: '', value: '', prefix: null, suffix: null }]);
  };

  const handleRemoveMetric = (index: number) => {
    setImpactMetrics((prev) => prev.filter((_, i) => i !== index));
  };

  const handleMetricChange = (index: number, field: keyof ProjectImpactMetric, val: string) => {
    setImpactMetrics((prev) => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        [field]: val === '' ? (field === 'prefix' || field === 'suffix' ? null : '') : val,
      };
      return updated;
    });
  };

  // Client-Side Quick Form Validation
  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (!title.trim()) {
      errors.title = 'Project title is required.';
    } else if (title.trim().length < 5) {
      errors.title = 'Title must be at least 5 characters long.';
    } else if (title.trim().length > 200) {
      errors.title = 'Title must not exceed 200 characters.';
    }

    if (!summary.trim()) {
      errors.summary = 'Project summary is required.';
    } else if (summary.trim().length < 10) {
      errors.summary = 'Summary must be at least 10 characters long.';
    } else if (summary.trim().length > 500) {
      errors.summary = 'Summary must not exceed 500 characters.';
    }

    const cleanDescription = description.replace(/<[^>]*>/g, '').trim();
    if (!cleanDescription) {
      errors.description = 'Project narrative description is required.';
    }

    if (!eventDate || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
      errors.eventDate = 'Valid event date in YYYY-MM-DD format is required.';
    }

    if (!location.trim()) {
      errors.location = 'Project location is required.';
    } else if (location.trim().length < 2) {
      errors.location = 'Location must be at least 2 characters long.';
    } else if (location.trim().length > 200) {
      errors.location = 'Location must not exceed 200 characters.';
    }

    if (slug.trim() && slug.trim().length > 100) {
      errors.slug = 'Slug must not exceed 100 characters.';
    }

    // Impact metrics row validation
    for (let i = 0; i < impactMetrics.length; i++) {
      const m = impactMetrics[i];
      if (!m.label?.trim() || m.value === undefined || String(m.value).trim() === '') {
        errors.impactMetrics = `Impact metric #${i + 1} must have both a label and a value.`;
        break;
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Form Submit Handler
  const handleSubmit = async (targetStatus?: ContentStatus) => {
    setGeneralError(null);
    setSuccessMessage(null);

    const effectiveStatus = targetStatus || status;

    if (!validateForm()) {
      setGeneralError('Please correct the highlighted form errors before saving.');
      return;
    }

    setIsSubmitting(true);

    try {
      // Filter out completely blank metric rows if any
      const cleanedMetrics = impactMetrics
        .filter((m) => m.label?.trim() && String(m.value).trim() !== '')
        .map((m) => ({
          label: m.label.trim(),
          value: String(m.value).trim(),
          prefix: m.prefix ? m.prefix.slice(0, 20) : null,
          suffix: m.suffix ? m.suffix.slice(0, 20) : null,
        }));

      const trimmedCoverUrl = coverImageUrl.trim();
      const payload = {
        title: title.trim(),
        slug: slug.trim() || undefined,
        category,
        summary: summary.trim(),
        description,
        eventDate,
        location: location.trim(),
        status: effectiveStatus,
        coverImageUrl: trimmedCoverUrl || null,
        coverAssetId: trimmedCoverUrl ? coverAssetId : null,
        impactMetrics: cleanedMetrics,
      };

      const endpoint =
        mode === 'create' ? '/api/admin/projects' : `/api/admin/projects/${projectId}`;
      const method = mode === 'create' ? 'POST' : 'PUT';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => null);

      if (res.ok && data?.success) {
        setSuccessMessage(
          data.message ||
            (mode === 'create' ? 'Project created successfully!' : 'Project updated successfully!')
        );
        // Navigate after brief confirmation
        setTimeout(() => {
          router.push(onSuccessRedirect);
          router.refresh();
        }, 1200);
      } else {
        if (data?.errors && typeof data.errors === 'object') {
          setFieldErrors(data.errors);
        }
        setGeneralError(getSafeClientErrorMessage(res.status, data?.error));
      }
    } catch {
      setGeneralError('A network error occurred while submitting the project.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 shadow-xs">
      {/* General Alert / Error Banner */}
      {generalError && (
        <div
          role="alert"
          aria-live="assertive"
          className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-300 text-sm font-semibold flex items-center justify-between"
        >
          <span>{generalError}</span>
          <button
            type="button"
            onClick={() => setGeneralError(null)}
            className="text-xs font-bold opacity-75 hover:opacity-100 ml-3"
            aria-label="Dismiss error"
          >
            ✕
          </button>
        </div>
      )}

      {/* Success Notification Banner */}
      {successMessage && (
        <div
          role="status"
          aria-live="polite"
          className="mb-6 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300 text-sm font-semibold flex items-center justify-between"
        >
          <div className="flex items-center gap-2">
            <span>✓</span>
            <span>{successMessage}</span>
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
        className="space-y-6"
        noValidate
      >
        {/* 1. Title & Category Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="sm:col-span-2">
            <label
              htmlFor="project-title"
              className="block text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 mb-2"
            >
              Project Title <span className="text-red-500">*</span>
            </label>
            <input
              id="project-title"
              type="text"
              required
              maxLength={200}
              value={title}
              onChange={handleTitleChange}
              placeholder="e.g. Free Eye Screening & Cataract Surgery Camp"
              data-testid="project-title-input"
              className={`w-full px-4 py-2.5 rounded-xl text-sm bg-zinc-50 dark:bg-zinc-800 border ${
                fieldErrors.title
                  ? 'border-red-500 focus:ring-red-500'
                  : 'border-zinc-200 dark:border-zinc-700 focus:ring-amber-500'
              } text-zinc-900 dark:text-white focus:outline-none focus:ring-2`}
            />
            {fieldErrors.title && (
              <p className="mt-1 text-xs text-red-600 font-semibold" data-testid="error-title">
                {fieldErrors.title}
              </p>
            )}
            <p className="mt-1 text-[11px] text-zinc-400">Must be 5 to 200 characters.</p>
          </div>

          <div>
            <label
              htmlFor="project-category"
              className="block text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 mb-2"
            >
              Service Pillar Category <span className="text-red-500">*</span>
            </label>
            <select
              id="project-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ServicePillar)}
              data-testid="project-category-select"
              className="w-full px-4 py-2.5 rounded-xl text-sm bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              {Object.entries(SERVICE_PILLAR_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            {fieldErrors.category && (
              <p className="mt-1 text-xs text-red-600 font-semibold" data-testid="error-category">
                {fieldErrors.category}
              </p>
            )}
          </div>
        </div>

        {/* 2. URL Slug & Regeneration Controls */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label
              htmlFor="project-slug"
              className="block text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300"
            >
              URL Slug
            </label>
            {isSlugManuallyEdited && (
              <button
                type="button"
                onClick={handleRegenerateSlug}
                className="text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline"
              >
                ↻ Reset to Title
              </button>
            )}
          </div>
          <input
            id="project-slug"
            type="text"
            value={slug}
            onChange={handleSlugChange}
            placeholder="free-eye-screening-cataract-surgery-camp"
            data-testid="project-slug-input"
            className={`w-full px-4 py-2.5 rounded-xl text-sm bg-zinc-50 dark:bg-zinc-800 border ${
              fieldErrors.slug
                ? 'border-red-500 focus:ring-red-500'
                : 'border-zinc-200 dark:border-zinc-700 focus:ring-amber-500'
            } text-zinc-900 dark:text-white focus:outline-none focus:ring-2`}
          />
          {fieldErrors.slug && (
            <p className="mt-1 text-xs text-red-600 font-semibold" data-testid="error-slug">
              {fieldErrors.slug}
            </p>
          )}
          <p className="mt-1 text-[11px] text-zinc-400">Public link: /projects/{slug || '...'}</p>
        </div>

        {/* 3. Event Date, Location & Status Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div>
            <label
              htmlFor="project-date"
              className="block text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 mb-2"
            >
              Event Date <span className="text-red-500">*</span>
            </label>
            <input
              id="project-date"
              type="date"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              data-testid="project-date-input"
              className={`w-full px-4 py-2.5 rounded-xl text-sm bg-zinc-50 dark:bg-zinc-800 border ${
                fieldErrors.eventDate
                  ? 'border-red-500 focus:ring-red-500'
                  : 'border-zinc-200 dark:border-zinc-700 focus:ring-amber-500'
              } text-zinc-900 dark:text-white focus:outline-none focus:ring-2`}
            />
            {fieldErrors.eventDate && (
              <p className="mt-1 text-xs text-red-600 font-semibold" data-testid="error-event-date">
                {fieldErrors.eventDate}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="project-location"
              className="block text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 mb-2"
            >
              Location <span className="text-red-500">*</span>
            </label>
            <input
              id="project-location"
              type="text"
              required
              maxLength={200}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Base Hospital Auditorium, Balangoda"
              data-testid="project-location-input"
              className={`w-full px-4 py-2.5 rounded-xl text-sm bg-zinc-50 dark:bg-zinc-800 border ${
                fieldErrors.location
                  ? 'border-red-500 focus:ring-red-500'
                  : 'border-zinc-200 dark:border-zinc-700 focus:ring-amber-500'
              } text-zinc-900 dark:text-white focus:outline-none focus:ring-2`}
            />
            {fieldErrors.location && (
              <p className="mt-1 text-xs text-red-600 font-semibold" data-testid="error-location">
                {fieldErrors.location}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="project-status"
              className="block text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 mb-2"
            >
              Publication Status
            </label>
            <select
              id="project-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ContentStatus)}
              data-testid="project-status-select"
              className="w-full px-4 py-2.5 rounded-xl text-sm bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="DRAFT">Draft (Hidden from public site)</option>
              <option value="PUBLISHED">Published (Visible publicly)</option>
              {mode === 'edit' && <option value="ARCHIVED">Archived (Retired from public)</option>}
            </select>
            {fieldErrors.status && (
              <p className="mt-1 text-xs text-red-600 font-semibold" data-testid="error-status">
                {fieldErrors.status}
              </p>
            )}
          </div>
        </div>

        {/* 4. Cover Image: File Upload & URL Preview */}
        <div className="p-5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700/80 space-y-4">
          <div>
            <label
              htmlFor="project-cover-upload"
              className="block text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 mb-1"
            >
              Featured Cover Image
            </label>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-3">
              Upload a high-quality photo (JPEG, PNG, or WebP up to 5MB) via Cloudinary or enter an
              image URL.
            </p>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <input
                id="project-cover-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageFileChange}
                disabled={isUploadingImage}
                data-testid="project-cover-file-input"
                className="text-xs text-zinc-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-amber-50 file:text-amber-700 hover:file:bg-amber-100 dark:file:bg-zinc-800 dark:file:text-zinc-200 cursor-pointer"
              />
              {isUploadingImage && (
                <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-2">
                  <span className="w-3.5 h-3.5 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
                  Uploading image to Cloudinary...
                </span>
              )}
            </div>

            {(fieldErrors.coverImageUrl || fieldErrors.coverAssetId) && (
              <p
                className="mt-2 text-xs text-red-600 font-semibold"
                data-testid="error-cover-image"
              >
                {fieldErrors.coverImageUrl || fieldErrors.coverAssetId}
              </p>
            )}
          </div>

          {/* URL text input & Live Preview */}
          <div className="pt-2">
            <input
              id="project-cover-url"
              type="text"
              value={coverImageUrl}
              onChange={handleCoverUrlChange}
              placeholder="Or enter image URL: https://res.cloudinary.com/.../photo.jpg"
              data-testid="project-cover-url-input"
              className="w-full px-4 py-2 rounded-xl text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {(localPreviewUrl || coverImageUrl) && (
            <div className="space-y-2 pt-2">
              <div className="flex items-center gap-4">
                <div className="relative w-36 h-24 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 shadow-xs flex items-center justify-center">
                  {previewLoadError ? (
                    <div
                      data-testid="cover-preview-fallback"
                      className="p-2 text-center text-[11px] font-medium text-zinc-600 dark:text-zinc-300"
                    >
                      Preview unavailable — saved image URL could not be loaded.
                    </div>
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={localPreviewUrl || coverImageUrl}
                      alt="Cover Preview"
                      onError={() => setPreviewLoadError(true)}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="flex flex-col items-start gap-1">
                  <button
                    type="button"
                    onClick={handleRemoveCoverImage}
                    data-testid="remove-cover-image-button"
                    className="text-xs font-semibold text-red-600 hover:text-red-700 hover:underline"
                  >
                    Remove Cover Image
                  </button>
                  {localPreviewUrl && (
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Showing immediate local preview for selected file.
                    </span>
                  )}
                </div>
              </div>

              {(isSimulatedUpload || isSimulatedStagingUrl(coverImageUrl)) && (
                <p
                  data-testid="simulated-upload-notice"
                  className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-1.5"
                >
                  Simulated development upload: metadata is saved locally, but this image file is
                  not permanently stored on Cloudinary.
                </p>
              )}
            </div>
          )}
        </div>

        {/* 5. Short Summary */}
        <div>
          <div className="flex justify-between items-center mb-2">
            <label
              htmlFor="project-summary"
              className="block text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300"
            >
              Summary / Teaser <span className="text-red-500">*</span>
            </label>
            <span className="text-[11px] text-zinc-400">{summary.length}/500</span>
          </div>
          <textarea
            id="project-summary"
            rows={2}
            required
            maxLength={500}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="A brief 1-2 sentence overview of the project shown on the public directory cards and search index..."
            data-testid="project-summary-textarea"
            className={`w-full px-4 py-2.5 rounded-xl text-sm bg-zinc-50 dark:bg-zinc-800 border ${
              fieldErrors.summary
                ? 'border-red-500 focus:ring-red-500'
                : 'border-zinc-200 dark:border-zinc-700 focus:ring-amber-500'
            } text-zinc-900 dark:text-white focus:outline-none focus:ring-2`}
          />
          {fieldErrors.summary && (
            <p className="mt-1 text-xs text-red-600 font-semibold" data-testid="error-summary">
              {fieldErrors.summary}
            </p>
          )}
          <p className="mt-1 text-[11px] text-zinc-400">Must be 10 to 500 characters.</p>
        </div>

        {/* 6. Narrative Description */}
        <div>
          <label
            htmlFor="project-description"
            className="block text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 mb-2"
          >
            Project Narrative / Full Story <span className="text-red-500">*</span>
          </label>
          <textarea
            id="project-description"
            rows={8}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Full detailed project report. Basic semantic HTML tags (<p>, <strong>, <em>, <ul>, <ol>, <li>) are supported and sanitized against XSS."
            data-testid="project-description-textarea"
            className={`w-full px-4 py-3 rounded-xl text-sm font-mono bg-zinc-50 dark:bg-zinc-800 border ${
              fieldErrors.description
                ? 'border-red-500 focus:ring-red-500'
                : 'border-zinc-200 dark:border-zinc-700 focus:ring-amber-500'
            } text-zinc-900 dark:text-white focus:outline-none focus:ring-2 leading-relaxed`}
          />
          {fieldErrors.description && (
            <p className="mt-1 text-xs text-red-600 font-semibold" data-testid="error-description">
              {fieldErrors.description}
            </p>
          )}
          <p className="mt-1 text-[11px] text-zinc-400">
            Stored and rendered safely; malicious tags and scripts are automatically stripped
            (SEC-02, SEC-03).
          </p>
        </div>

        {/* 7. Dynamic Impact Metrics Builder */}
        <div className="p-5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700/80 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="block text-sm font-bold text-zinc-900 dark:text-white">
                Project Impact Metrics
              </span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Key measurable achievements displayed prominently on the project detail page.
              </span>
            </div>
            <button
              type="button"
              onClick={handleAddMetric}
              data-testid="add-impact-metric-button"
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-blue-900 bg-amber-400 hover:bg-amber-300 transition-colors shadow-xs"
            >
              + Add Metric
            </button>
          </div>

          {fieldErrors.impactMetrics && (
            <p className="text-xs text-red-600 font-semibold" data-testid="error-impact-metrics">
              {fieldErrors.impactMetrics}
            </p>
          )}

          {impactMetrics.length === 0 ? (
            <p className="text-xs italic text-zinc-400 py-2">
              No metrics added yet. Click &quot;+ Add Metric&quot; to showcase numbers such as
              beneficiaries, surgeries, or trees planted.
            </p>
          ) : (
            <div className="space-y-3">
              {impactMetrics.map((m, idx) => (
                <div
                  key={idx}
                  data-testid={`metric-row-${idx}`}
                  className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
                >
                  <div className="sm:col-span-2">
                    <label
                      htmlFor={`metric-prefix-${idx}`}
                      className="block text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1"
                    >
                      Prefix
                    </label>
                    <input
                      id={`metric-prefix-${idx}`}
                      type="text"
                      maxLength={20}
                      value={m.prefix || ''}
                      onChange={(e) => handleMetricChange(idx, 'prefix', e.target.value)}
                      placeholder="e.g. Rs. / $"
                      data-testid={`metric-prefix-input-${idx}`}
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor={`metric-value-${idx}`}
                      className="block text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1"
                    >
                      Value <span className="text-red-500">*</span>
                    </label>
                    <input
                      id={`metric-value-${idx}`}
                      type="text"
                      required
                      maxLength={50}
                      value={m.value}
                      onChange={(e) => handleMetricChange(idx, 'value', e.target.value)}
                      placeholder="e.g. 50"
                      data-testid={`metric-value-input-${idx}`}
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor={`metric-suffix-${idx}`}
                      className="block text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1"
                    >
                      Suffix
                    </label>
                    <input
                      id={`metric-suffix-${idx}`}
                      type="text"
                      maxLength={20}
                      value={m.suffix || ''}
                      onChange={(e) => handleMetricChange(idx, 'suffix', e.target.value)}
                      placeholder="e.g. + / pairs"
                      data-testid={`metric-suffix-input-${idx}`}
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <label
                      htmlFor={`metric-label-${idx}`}
                      className="block text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1"
                    >
                      Metric Label <span className="text-red-500">*</span>
                    </label>
                    <input
                      id={`metric-label-${idx}`}
                      type="text"
                      required
                      maxLength={100}
                      value={m.label}
                      onChange={(e) => handleMetricChange(idx, 'label', e.target.value)}
                      placeholder="e.g. Cataract Surgeries Completed"
                      data-testid={`metric-label-input-${idx}`}
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-1 flex items-end justify-center pt-2 sm:pt-4">
                    <button
                      type="button"
                      onClick={() => handleRemoveMetric(idx)}
                      data-testid={`remove-metric-button-${idx}`}
                      className="text-xs text-red-500 hover:text-red-700 p-1"
                      title="Remove this metric"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 8. Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-zinc-200 dark:border-zinc-800">
          <Link
            href="/admin"
            className="px-5 py-2.5 rounded-xl text-sm font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors w-full sm:w-auto text-center"
          >
            Cancel
          </Link>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            {mode === 'create' ? (
              <>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleSubmit('DRAFT')}
                  data-testid="save-draft-button"
                  className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl text-sm font-bold text-zinc-800 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors disabled:opacity-50"
                >
                  Save as Draft
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleSubmit('PUBLISHED')}
                  data-testid="publish-now-button"
                  className="flex-1 sm:flex-initial px-6 py-2.5 rounded-xl text-sm font-bold text-blue-950 bg-amber-500 hover:bg-amber-400 shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <span className="w-4 h-4 border-2 border-blue-950/30 border-t-blue-950 rounded-full animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Publish Now'
                  )}
                </button>
              </>
            ) : (
              <button
                type="submit"
                disabled={isSubmitting}
                data-testid="save-changes-button"
                className="w-full sm:w-auto px-7 py-2.5 rounded-xl text-sm font-bold text-blue-950 bg-amber-500 hover:bg-amber-400 shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <span className="w-4 h-4 border-2 border-blue-950/30 border-t-blue-950 rounded-full animate-spin" />
                    Saving Changes...
                  </>
                ) : (
                  'Save Changes'
                )}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
