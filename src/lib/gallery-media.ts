/**
 * src/lib/gallery-media.ts
 * Client-Safe Pure Helpers for Responsive Project Gallery Images & Captions
 *
 * Story: LBW-58 (Responsive Image Galleries with Lightbox)
 */

import type { ProjectGalleryImage } from '../types/project.ts';

export const GALLERY_THUMBNAIL_WIDTH = 640;
export const GALLERY_LIGHTBOX_WIDTH = 1600;

export type GalleryImageVariant = 'thumbnail' | 'lightbox';

const CLOUDINARY_TRANSFORM_SEGMENT_PATTERN = /^[a-z]{1,3}_[^/,]+(,[a-z]{1,3}_[^/,]+)*$/;
const CLOUDINARY_VERSION_SEGMENT_PATTERN = /^v\d+$/;

/**
 * Generates an appropriately sized HTTPS Cloudinary delivery URL for thumbnails (~640px)
 * or lightbox previews (~1600px), safely updating existing `/f_auto,q_auto/` segments
 * while leaving non-Cloudinary URLs unchanged.
 */
export function buildCloudinaryGalleryVariantUrl(
  imageUrl: string,
  variant: GalleryImageVariant
): string {
  if (typeof imageUrl !== 'string') {
    return '';
  }

  const trimmedUrl = imageUrl.trim();
  if (!trimmedUrl) {
    return '';
  }

  // Relative paths or non-HTTP(S) URIs are left untouched.
  if (trimmedUrl.startsWith('/') || !/^https?:\/\//i.test(trimmedUrl)) {
    return trimmedUrl;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmedUrl);
  } catch {
    return trimmedUrl;
  }

  if (parsed.hostname.toLowerCase() !== 'res.cloudinary.com') {
    return trimmedUrl;
  }

  const uploadMarker = '/image/upload/';
  const markerIndex = parsed.pathname.indexOf(uploadMarker);
  if (markerIndex === -1) {
    return trimmedUrl;
  }

  const targetWidth = variant === 'thumbnail' ? GALLERY_THUMBNAIL_WIDTH : GALLERY_LIGHTBOX_WIDTH;

  const prefixPath = parsed.pathname.slice(0, markerIndex + uploadMarker.length);
  const remainderPath = parsed.pathname.slice(markerIndex + uploadMarker.length);
  if (!remainderPath) {
    return trimmedUrl;
  }

  const segments = remainderPath.split('/');
  const firstSegment = segments[0];

  let nextTransformSegment: string;
  let remainingSegments: string[];

  if (
    firstSegment &&
    !CLOUDINARY_VERSION_SEGMENT_PATTERN.test(firstSegment) &&
    CLOUDINARY_TRANSFORM_SEGMENT_PATTERN.test(firstSegment)
  ) {
    const tokens = firstSegment.split(',').filter(Boolean);
    const hasFormat = tokens.some((token) => token.startsWith('f_'));
    const hasQuality = tokens.some((token) => token.startsWith('q_'));

    const filteredTokens = tokens.filter(
      (token) => !token.startsWith('w_') && !token.startsWith('h_') && !token.startsWith('c_')
    );

    if (!hasFormat) {
      filteredTokens.unshift('f_auto');
    }
    if (!hasQuality) {
      const insertAt = filteredTokens[0]?.startsWith('f_') ? 1 : 0;
      filteredTokens.splice(insertAt, 0, 'q_auto');
    }

    filteredTokens.push('c_limit', `w_${targetWidth}`);
    nextTransformSegment = filteredTokens.join(',');
    remainingSegments = segments.slice(1);
  } else {
    nextTransformSegment = `f_auto,q_auto,c_limit,w_${targetWidth}`;
    remainingSegments = segments;
  }

  parsed.protocol = 'https:';
  parsed.pathname = `${prefixPath}${nextTransformSegment}/${remainingSegments.join('/')}`;
  return parsed.toString();
}

/**
 * Produces meaningful accessible alt text for gallery thumbnails and lightbox images.
 */
export function getGalleryImageAlt(
  photo: Pick<ProjectGalleryImage, 'caption'>,
  projectTitle: string,
  index: number,
  total: number
): string {
  const cleanCaption = typeof photo.caption === 'string' ? photo.caption.trim() : '';
  if (cleanCaption.length > 0) {
    return cleanCaption;
  }

  const cleanTitle =
    typeof projectTitle === 'string' && projectTitle.trim() ? projectTitle.trim() : 'Project';
  if (total > 1) {
    return `${cleanTitle} photograph ${index + 1} of ${total}`;
  }
  return `${cleanTitle} photograph`;
}
