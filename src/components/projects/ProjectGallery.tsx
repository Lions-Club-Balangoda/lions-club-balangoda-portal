'use client';

/* eslint-disable @next/next/no-img-element */
import React, { useState, useEffect, useCallback, useRef, useId } from 'react';
import { buildCloudinaryGalleryVariantUrl, getGalleryImageAlt } from '../../lib/gallery-media.ts';
import type { ProjectGalleryImage } from '../../types/project.ts';

interface ProjectGalleryProps {
  photos?: ProjectGalleryImage[];
  projectTitle: string;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const ProjectGallery: React.FC<ProjectGalleryProps> = ({ photos = [], projectTitle }) => {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const triggerButtonRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);

  const counterId = useId();
  const captionId = useId();

  const validPhotos = React.useMemo(() => {
    if (!photos || !Array.isArray(photos)) return [];
    return photos.filter((p) => p && p.imageUrl && p.imageUrl.trim().length > 0);
  }, [photos]);

  const numPhotos = validPhotos.length;
  const isOpen = lightboxIndex !== null && lightboxIndex >= 0 && lightboxIndex < numPhotos;
  const currentPhoto = isOpen ? validPhotos[lightboxIndex] : null;
  const currentCaption =
    currentPhoto && typeof currentPhoto.caption === 'string' ? currentPhoto.caption.trim() : '';
  const currentPhotoAlt =
    isOpen && currentPhoto && lightboxIndex !== null
      ? getGalleryImageAlt(currentPhoto, projectTitle, lightboxIndex, numPhotos)
      : '';

  const openLightbox = useCallback((idx: number, triggerEl: HTMLButtonElement | null) => {
    triggerButtonRef.current = triggerEl;
    setLightboxIndex(idx);
  }, []);

  const handleClose = useCallback(() => {
    setLightboxIndex(null);
  }, []);

  const handlePrev = useCallback(() => {
    setLightboxIndex((prev) => {
      if (prev === null) return null;
      return prev > 0 ? prev - 1 : numPhotos - 1;
    });
  }, [numPhotos]);

  const handleNext = useCallback(() => {
    setLightboxIndex((prev) => {
      if (prev === null) return null;
      return prev < numPhotos - 1 ? prev + 1 : 0;
    });
  }, [numPhotos]);

  // Body scroll lock, initial modal focus, and focus restoration on close (AC-7, AC-8)
  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      closeButtonRef.current?.focus();

      return () => {
        document.body.style.overflow = previousOverflow;
      };
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const trigger = triggerButtonRef.current;
      triggerButtonRef.current = null;
      if (trigger && trigger.isConnected) {
        trigger.focus();
      }
    }
  }, [isOpen]);

  // Keyboard navigation & Tab focus trap while Lightbox is open (ESC, Arrows, Tab/Shift+Tab)
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      } else if (e.key === 'ArrowLeft') {
        if (numPhotos > 1) {
          e.preventDefault();
          handlePrev();
        }
      } else if (e.key === 'ArrowRight') {
        if (numPhotos > 1) {
          e.preventDefault();
          handleNext();
        }
      } else if (e.key === 'Tab') {
        const dialogEl = dialogRef.current;
        if (!dialogEl) return;

        const focusables = Array.from(
          dialogEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.getAttribute('aria-hidden') !== 'true');

        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }

        const firstEl = focusables[0];
        const lastEl = focusables[focusables.length - 1];
        const activeEl = document.activeElement as HTMLElement | null;

        if (!dialogEl.contains(activeEl)) {
          e.preventDefault();
          firstEl.focus();
        } else if (e.shiftKey && activeEl === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && activeEl === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, numPhotos, handleClose, handlePrev, handleNext]);

  // AC-2: Missing optional data (photos) is handled without empty boxes or errors.
  if (numPhotos === 0) {
    return null;
  }

  return (
    <section
      aria-label="Project Photo Gallery"
      data-testid="project-gallery-section"
      className="w-full max-w-full space-y-4"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xl" aria-hidden="true">
            📷
          </span>
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Project Photographs & Activity Gallery
          </h2>
        </div>
        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          {validPhotos.length} {validPhotos.length === 1 ? 'photo' : 'photos'}
        </span>
      </div>

      {/* Responsive Gallery Grid: 1 col on mobile 360px, 2 col on sm, 3 col on lg */}
      <div
        data-testid="project-gallery-grid"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 w-full max-w-full min-w-0"
      >
        {validPhotos.map((photo, idx) => {
          const photoAlt = getGalleryImageAlt(photo, projectTitle, idx, numPhotos);
          const thumbnailUrl = buildCloudinaryGalleryVariantUrl(photo.imageUrl, 'thumbnail');
          const cleanCaption = typeof photo.caption === 'string' ? photo.caption.trim() : '';
          return (
            <figure
              key={photo.id || idx}
              data-testid={`gallery-item-${idx}`}
              className="group relative flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900 w-full min-w-0"
            >
              <button
                type="button"
                onClick={(e) => openLightbox(idx, e.currentTarget)}
                aria-label={`View enlarged photo: ${photoAlt}`}
                className="relative aspect-video sm:aspect-[4/3] w-full overflow-hidden bg-zinc-100 dark:bg-zinc-800 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
              >
                <img
                  src={thumbnailUrl}
                  alt={photoAlt}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 group-focus-within:scale-105"
                />
                <div className="pointer-events-none absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/20 flex items-center justify-center">
                  <span className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity rounded-full bg-black/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
                    🔍 View Full
                  </span>
                </div>
              </button>
              {cleanCaption && (
                <figcaption className="p-3 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed border-t border-zinc-100 dark:border-zinc-800/80 break-words">
                  {cleanCaption}
                </figcaption>
              )}
            </figure>
          );
        })}
      </div>

      {/* Accessible Lightbox Modal */}
      {isOpen && currentPhoto && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`${projectTitle} enlarged photo preview`}
          aria-describedby={currentCaption ? captionId : counterId}
          data-testid="gallery-lightbox"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3 sm:p-6 backdrop-blur-sm animate-in fade-in"
          onClick={handleClose}
        >
          {/* Modal Container */}
          <div
            className="relative flex flex-col max-h-[92vh] max-w-5xl w-full items-center justify-center text-white min-w-0"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Bar with Counter and Close Button */}
            <div className="flex w-full items-center justify-between gap-3 pb-3 text-xs sm:text-sm text-zinc-300">
              <span
                id={counterId}
                data-testid="lightbox-counter"
                aria-live="polite"
                className="font-medium"
              >
                Photo {(lightboxIndex ?? 0) + 1} of {validPhotos.length}
              </span>
              <button
                ref={closeButtonRef}
                type="button"
                data-testid="lightbox-close-btn"
                onClick={handleClose}
                aria-label="Close photo preview"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/15 p-2 text-white hover:bg-white/25 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                ✕
              </button>
            </div>

            {/* Main Image with Navigation Arrows */}
            <div className="relative flex items-center justify-center w-full min-h-[200px] overflow-hidden rounded-xl bg-zinc-950 max-h-[70vh] sm:max-h-[75vh]">
              <img
                data-testid="lightbox-image"
                src={buildCloudinaryGalleryVariantUrl(currentPhoto.imageUrl, 'lightbox')}
                alt={currentPhotoAlt}
                decoding="async"
                className="max-h-[70vh] sm:max-h-[75vh] w-auto max-w-full object-contain"
              />

              {validPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    data-testid="lightbox-prev-btn"
                    onClick={handlePrev}
                    aria-label="Previous photograph"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 rounded-full bg-black/70 p-2 sm:p-3 text-white hover:bg-black/85 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    ❮
                  </button>
                  <button
                    type="button"
                    data-testid="lightbox-next-btn"
                    onClick={handleNext}
                    aria-label="Next photograph"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 rounded-full bg-black/70 p-2 sm:p-3 text-white hover:bg-black/85 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    ❯
                  </button>
                </>
              )}
            </div>

            {/* Bottom Caption */}
            {currentCaption && (
              <p
                id={captionId}
                data-testid="lightbox-caption"
                className="mt-3 text-center text-xs sm:text-sm text-zinc-200 max-w-2xl px-4 break-words"
              >
                {currentCaption}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
