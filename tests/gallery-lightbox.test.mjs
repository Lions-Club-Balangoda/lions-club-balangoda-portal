import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  GALLERY_THUMBNAIL_WIDTH,
  GALLERY_LIGHTBOX_WIDTH,
  buildCloudinaryGalleryVariantUrl,
  getGalleryImageAlt,
} from '../src/lib/gallery-media.ts';

describe('LBW-58: Responsive Project Image Gallery & Lightbox Suite', () => {
  describe('Behavioral Cloudinary Gallery Variant URL Helper (AC-11)', () => {
    it('exports expected target widths for thumbnails (~640px) and lightbox (~1600px)', () => {
      assert.strictEqual(GALLERY_THUMBNAIL_WIDTH, 640);
      assert.strictEqual(GALLERY_LIGHTBOX_WIDTH, 1600);
    });

    it('injects f_auto,q_auto,c_limit,w_640 / w_1600 into raw Cloudinary URLs and upgrades http to https', () => {
      const rawUrl = 'http://res.cloudinary.com/lions-balangoda/image/upload/v1700000/camp.jpg';

      const thumb = buildCloudinaryGalleryVariantUrl(rawUrl, 'thumbnail');
      assert.strictEqual(
        thumb,
        'https://res.cloudinary.com/lions-balangoda/image/upload/f_auto,q_auto,c_limit,w_640/v1700000/camp.jpg'
      );

      const lightbox = buildCloudinaryGalleryVariantUrl(rawUrl, 'lightbox');
      assert.strictEqual(
        lightbox,
        'https://res.cloudinary.com/lions-balangoda/image/upload/f_auto,q_auto,c_limit,w_1600/v1700000/camp.jpg'
      );
    });

    it('safely updates Cloudinary URLs that already include /f_auto,q_auto/ without duplicating transforms', () => {
      const preOptimized =
        'https://res.cloudinary.com/lions-balangoda-staging/image/upload/f_auto,q_auto/projects/1234-abcd.jpg';

      const thumb = buildCloudinaryGalleryVariantUrl(preOptimized, 'thumbnail');
      assert.strictEqual(
        thumb,
        'https://res.cloudinary.com/lions-balangoda-staging/image/upload/f_auto,q_auto,c_limit,w_640/projects/1234-abcd.jpg'
      );

      const lightbox = buildCloudinaryGalleryVariantUrl(preOptimized, 'lightbox');
      assert.strictEqual(
        lightbox,
        'https://res.cloudinary.com/lions-balangoda-staging/image/upload/f_auto,q_auto,c_limit,w_1600/projects/1234-abcd.jpg'
      );
    });

    it('replaces prior width/height/crop parameters while retaining existing optimization tokens', () => {
      const preSized =
        'https://res.cloudinary.com/lions-balangoda/image/upload/f_webp,q_80,w_1200,h_800,c_fill/projects/banner.webp';

      const thumb = buildCloudinaryGalleryVariantUrl(preSized, 'thumbnail');
      assert.strictEqual(
        thumb,
        'https://res.cloudinary.com/lions-balangoda/image/upload/f_webp,q_80,c_limit,w_640/projects/banner.webp'
      );
    });

    it('leaves non-Cloudinary URLs, relative URLs, data/blob URIs, and spoofed query URLs untouched', () => {
      const externalUrl =
        'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?auto=format&fit=crop&w=1200&q=80';
      const localPath = '/images/projects/local-photo.jpg';
      const dataUri = 'data:image/png;base64,iVBORw0KGgo=';
      const spoofedUrl =
        'https://example.com/photo.jpg?target=https://res.cloudinary.com/demo/image/upload/test.jpg';

      assert.strictEqual(buildCloudinaryGalleryVariantUrl(externalUrl, 'thumbnail'), externalUrl);
      assert.strictEqual(buildCloudinaryGalleryVariantUrl(localPath, 'lightbox'), localPath);
      assert.strictEqual(buildCloudinaryGalleryVariantUrl(dataUri, 'thumbnail'), dataUri);
      assert.strictEqual(buildCloudinaryGalleryVariantUrl(spoofedUrl, 'thumbnail'), spoofedUrl);
      assert.strictEqual(buildCloudinaryGalleryVariantUrl('   ', 'thumbnail'), '');
    });
  });

  describe('Behavioral Accessible Alt Text Helper (AC-9)', () => {
    it('prefers trimmed caption when provided and generates descriptive contextual fallback otherwise', () => {
      assert.strictEqual(
        getGalleryImageAlt(
          { caption: '  Doctors conducting eye screenings  ' },
          'Vision Camp 2026',
          0,
          3
        ),
        'Doctors conducting eye screenings'
      );

      assert.strictEqual(
        getGalleryImageAlt({ caption: null }, 'Vision Camp 2026', 1, 3),
        'Vision Camp 2026 photograph 2 of 3'
      );

      assert.strictEqual(
        getGalleryImageAlt({ caption: '   ' }, 'Single Photo Drive', 0, 1),
        'Single Photo Drive photograph'
      );
    });
  });

  describe('Component Accessibility, Focus Management, Lazy Loading & Client Boundary (AC-1..AC-12)', () => {
    const galleryPath = path.join(
      process.cwd(),
      'src',
      'components',
      'projects',
      'ProjectGallery.tsx'
    );
    const helperPath = path.join(process.cwd(), 'src', 'lib', 'gallery-media.ts');
    const gallerySource = fs.readFileSync(galleryPath, 'utf8');
    const helperSource = fs.readFileSync(helperPath, 'utf8');

    it('keeps client components free of server-only media.ts or node:* imports', () => {
      assert.strictEqual(gallerySource.includes("from '../../lib/media"), false);
      assert.strictEqual(gallerySource.includes('node:crypto'), false);
      assert.strictEqual(helperSource.includes('node:'), false);
      assert.ok(gallerySource.includes('buildCloudinaryGalleryVariantUrl'));
    });

    it('implements modal focus capture, Tab/Shift+Tab trapping, body scroll lock, and trigger focus restoration', () => {
      assert.ok(gallerySource.includes('closeButtonRef.current?.focus()'));
      assert.ok(gallerySource.includes('triggerButtonRef.current = triggerEl'));
      assert.ok(gallerySource.includes('trigger.focus()'));
      assert.ok(gallerySource.includes("e.key === 'Tab'"));
      assert.ok(gallerySource.includes('e.shiftKey && activeEl === firstEl'));
      assert.ok(gallerySource.includes('!e.shiftKey && activeEl === lastEl'));
      assert.ok(gallerySource.includes("document.body.style.overflow = 'hidden'"));
      assert.ok(gallerySource.includes('document.body.style.overflow = previousOverflow'));
    });

    it('associates captions/counters cleanly, sets lazy/async attributes, and meets 44px touch targets', () => {
      assert.ok(gallerySource.includes('aria-describedby='));
      assert.ok(gallerySource.includes('aria-live="polite"'));
      assert.ok(gallerySource.includes('loading="lazy"'));
      assert.ok(gallerySource.includes('decoding="async"'));
      assert.ok(gallerySource.includes('min-h-[44px] min-w-[44px]'));
      assert.ok(gallerySource.includes('if (numPhotos === 0)'));
      assert.ok(gallerySource.includes('return null;'));
    });
  });
});
