import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  buildMailtoHref,
  buildMapsHref,
  buildTelHref,
  normalizeText,
  resolveAboutViewModel,
  resolveContactViewModel,
} from '../src/lib/about-contact.ts';
import {
  VERIFIED_CLUB_ABOUT_CONTENT,
  VERIFIED_CLUB_CONTACT_INFO,
  VERIFIED_CONTENT_AUDIT,
} from '../src/data/club-about-contact.ts';
import { CLUB_CONTACT_INFO } from '../src/data/navigation.ts';
import { CLUB_HISTORY, CLUB_MISSION_VISION, SERVICE_PILLARS } from '../src/data/club-pillars.ts';

const rootDir = process.cwd();

function readProjectFile(...segments) {
  return fs.readFileSync(path.join(rootDir, ...segments), 'utf8');
}

describe('About & Contact Feature Test Suite (LBW-33)', () => {
  describe('Verified content provenance & blocking unverified data', () => {
    it('reuses verified club identity and official email from shared data sources', () => {
      assert.strictEqual(VERIFIED_CLUB_CONTACT_INFO.clubName, CLUB_CONTACT_INFO.clubName);
      assert.strictEqual(VERIFIED_CLUB_CONTACT_INFO.district, CLUB_CONTACT_INFO.district);
      assert.strictEqual(VERIFIED_CLUB_CONTACT_INFO.motto, CLUB_CONTACT_INFO.motto);
      assert.strictEqual(VERIFIED_CLUB_CONTACT_INFO.email, 'lionsbalangoda@gmail.com');
      assert.strictEqual(VERIFIED_CLUB_CONTACT_INFO.address, CLUB_CONTACT_INFO.address);
      assert.strictEqual(VERIFIED_CLUB_CONTACT_INFO.city, CLUB_CONTACT_INFO.city);
      assert.strictEqual(VERIFIED_CLUB_CONTACT_INFO.country, CLUB_CONTACT_INFO.country);
    });

    it('reuses mission, vision, history summary, and 4 service pillars from club-pillars.ts', () => {
      assert.strictEqual(
        VERIFIED_CLUB_ABOUT_CONTENT.missionVision.mission,
        CLUB_MISSION_VISION.mission
      );
      assert.strictEqual(
        VERIFIED_CLUB_ABOUT_CONTENT.missionVision.vision,
        CLUB_MISSION_VISION.vision
      );
      assert.strictEqual(
        VERIFIED_CLUB_ABOUT_CONTENT.history.establishedSummary,
        CLUB_HISTORY.establishedSummary
      );
      assert.strictEqual(VERIFIED_CLUB_ABOUT_CONTENT.servicePillars.length, SERVICE_PILLARS.length);
    });

    it('blocks publication of missing phone, office hours, coordinates, and D1 history fields', () => {
      assert.strictEqual(VERIFIED_CLUB_CONTACT_INFO.phone, null);
      assert.strictEqual(VERIFIED_CLUB_CONTACT_INFO.officeHours, null);
      assert.strictEqual(VERIFIED_CLUB_CONTACT_INFO.coordinates, null);

      assert.strictEqual(VERIFIED_CLUB_ABOUT_CONTENT.charterDate, null);
      assert.strictEqual(VERIFIED_CLUB_ABOUT_CONTENT.charterPresident, null);
      assert.strictEqual(VERIFIED_CLUB_ABOUT_CONTENT.extendedHistory, null);

      const contactModel = resolveContactViewModel(VERIFIED_CLUB_CONTACT_INFO);
      assert.strictEqual(contactModel.hasPhone, false);
      assert.strictEqual(contactModel.telHref, null);
      assert.strictEqual(contactModel.hasOfficeHours, false);
      assert.strictEqual(contactModel.hasCoordinates, false);
      assert.deepStrictEqual(contactModel.missingFields, ['phone', 'officeHours', 'coordinates']);

      const aboutModel = resolveAboutViewModel(VERIFIED_CLUB_ABOUT_CONTENT);
      assert.deepStrictEqual(aboutModel.missingFields, [
        'charterDate',
        'charterPresident',
        'extendedHistory',
      ]);
    });

    it('never leaks mock board phone numbers or student mobile numbers in About/Contact sources', () => {
      const filesToCheck = [
        ['src', 'data', 'club-about-contact.ts'],
        ['src', 'components', 'about', 'AboutContent.tsx'],
        ['src', 'components', 'contact', 'ContactInfoSection.tsx'],
        ['src', 'app', 'about', 'page.tsx'],
        ['src', 'app', 'contact', 'page.tsx'],
      ];

      const forbiddenLiterals = [
        '228 7200',
        '228 7201',
        '228 7202',
        '228 7203',
        '228 7204',
        '0765258965',
        '0704185782',
        '0729023235',
        '0764640282',
        '0757346339',
        '0763068368',
        'lorem ipsum',
        '123-456',
        'example.com',
      ];

      for (const segments of filesToCheck) {
        const content = readProjectFile(...segments);
        const lower = content.toLowerCase();
        for (const forbidden of forbiddenLiterals) {
          assert.ok(
            !lower.includes(forbidden),
            `${segments.join('/')} must not contain unverified literal "${forbidden}"`
          );
        }
      }
    });

    it('documents missing approval status accurately in VERIFIED_CONTENT_AUDIT', () => {
      const byField = new Map(VERIFIED_CONTENT_AUDIT.map((entry) => [entry.field, entry]));

      assert.strictEqual(byField.get('clubName')?.status, 'VERIFIED');
      assert.strictEqual(byField.get('district')?.status, 'VERIFIED');
      assert.strictEqual(byField.get('motto')?.status, 'VERIFIED');
      assert.strictEqual(byField.get('email')?.status, 'VERIFIED');
      assert.strictEqual(byField.get('address')?.status, 'CODEBASE_SUMMARY_NEEDS_D1_SIGN_OFF');
      assert.strictEqual(byField.get('phone')?.status, 'MISSING');
      assert.strictEqual(byField.get('officeHours')?.status, 'MISSING');
      assert.strictEqual(byField.get('coordinates')?.status, 'MISSING');
      assert.strictEqual(byField.get('charterDate')?.status, 'MISSING');
      assert.strictEqual(byField.get('charterPresident')?.status, 'MISSING');
      assert.strictEqual(byField.get('extendedHistory')?.status, 'MISSING');
    });
  });

  describe('Safe mailto:, tel:, and maps link builders', () => {
    it('normalizeText trims values and turns blanks into null', () => {
      assert.strictEqual(normalizeText('  hello  '), 'hello');
      assert.strictEqual(normalizeText('   '), null);
      assert.strictEqual(normalizeText(''), null);
      assert.strictEqual(normalizeText(null), null);
      assert.strictEqual(normalizeText(undefined), null);
    });

    it('buildMailtoHref accepts valid emails and rejects invalid or header-injected strings', () => {
      assert.strictEqual(
        buildMailtoHref('lionsbalangoda@gmail.com'),
        'mailto:lionsbalangoda@gmail.com'
      );
      assert.strictEqual(
        buildMailtoHref('  lionsbalangoda@gmail.com  '),
        'mailto:lionsbalangoda@gmail.com'
      );
      assert.strictEqual(buildMailtoHref(''), null);
      assert.strictEqual(buildMailtoHref(null), null);
      assert.strictEqual(buildMailtoHref('not-an-email'), null);
      assert.strictEqual(buildMailtoHref('a@b'), null);
      assert.strictEqual(buildMailtoHref('lionsbalangoda@gmail.com\nBcc:evil@test.org'), null);
    });

    it('buildTelHref produces normalized working tel: links for valid numbers and rejects invalid values', () => {
      assert.strictEqual(buildTelHref('+94 45 228 0000'), 'tel:+94452280000');
      assert.strictEqual(buildTelHref('045-228-0000'), 'tel:0452280000');
      assert.strictEqual(buildTelHref('(045) 228 0000'), 'tel:0452280000');
      assert.strictEqual(buildTelHref(''), null);
      assert.strictEqual(buildTelHref(null), null);
      assert.strictEqual(buildTelHref('12345'), null);
      assert.strictEqual(buildTelHref('call-us-today'), null);
      assert.strictEqual(buildTelHref('+94 45 228 0000\r\n'), null);
      assert.strictEqual(buildTelHref('+1234567890123456'), null);
    });

    it('buildMapsHref validates finite coordinate bounds', () => {
      assert.strictEqual(buildMapsHref(null), null);
      assert.strictEqual(buildMapsHref({ latitude: 95, longitude: 80.7 }), null);
      assert.strictEqual(buildMapsHref({ latitude: 6.65, longitude: 200 }), null);
      assert.strictEqual(buildMapsHref({ latitude: Number.NaN, longitude: 80.7 }), null);
      const href = buildMapsHref({ latitude: 6.65, longitude: 80.7 });
      assert.ok(href?.startsWith('https://www.openstreetmap.org/?mlat=6.65&mlon=80.7'));
    });

    it('resolveContactViewModel generates working mailto: and tel: hrefs when verified data is supplied', () => {
      const model = resolveContactViewModel({
        clubName: 'Lions Club of Balangoda',
        district: 'District 306',
        motto: 'We Serve',
        email: 'lionsbalangoda@gmail.com',
        phone: '+94 45 228 0000',
        address: 'Secretariat Road',
        city: 'Balangoda',
        country: 'Sri Lanka',
        officeHours: 'Mon–Fri, 9:00 AM – 4:00 PM',
        coordinates: { latitude: 6.65, longitude: 80.7 },
      });

      assert.strictEqual(model.hasEmail, true);
      assert.strictEqual(model.mailtoHref, 'mailto:lionsbalangoda@gmail.com');
      assert.strictEqual(model.hasPhone, true);
      assert.strictEqual(model.telHref, 'tel:+94452280000');
      assert.strictEqual(model.hasOfficeHours, true);
      assert.strictEqual(model.hasCoordinates, true);
      assert.deepStrictEqual(model.missingFields, []);
    });

    it('resolveContactViewModel handles completely empty contact input without inventing values', () => {
      const model = resolveContactViewModel({});
      assert.strictEqual(model.clubName, null);
      assert.strictEqual(model.email, null);
      assert.strictEqual(model.mailtoHref, null);
      assert.strictEqual(model.phone, null);
      assert.strictEqual(model.telHref, null);
      assert.strictEqual(model.address, null);
      assert.strictEqual(model.hasAddress, false);
      assert.strictEqual(model.hasEmail, false);
      assert.strictEqual(model.hasPhone, false);
      assert.deepStrictEqual(model.missingFields, [
        'address',
        'email',
        'phone',
        'officeHours',
        'coordinates',
      ]);
    });
  });

  describe('Semantic HTML, accessible links & 360px–1920px responsive layouts', () => {
    it('About page and component use valid heading hierarchy, landmarks, and responsive classes', () => {
      const page = readProjectFile('src', 'app', 'about', 'page.tsx');
      const component = readProjectFile('src', 'components', 'about', 'AboutContent.tsx');

      assert.ok(
        page.includes('export const metadata: Metadata'),
        'About page must define metadata'
      );
      assert.ok(page.includes('<AboutContent'), 'About page must render AboutContent');
      assert.ok(!component.includes('<main'), 'AboutContent must not nest a <main> inside layout');

      assert.ok(component.includes('<h1'), 'AboutContent must render a primary <h1>');
      assert.ok(component.includes('<h2'), 'AboutContent must render section <h2> headings');
      assert.ok(component.includes('<h3'), 'AboutContent must render subsection <h3> headings');
      assert.ok(component.includes('aria-labelledby="about-heading"'));
      assert.ok(component.includes('aria-labelledby="about-heritage-heading"'));
      assert.ok(component.includes('aria-labelledby="about-mission-vision-heading"'));
      assert.ok(component.includes('aria-labelledby="about-pillars-heading"'));

      // Responsive 360px–1920px safety
      assert.ok(component.includes('overflow-x-hidden'));
      assert.ok(component.includes('max-w-7xl'));
      assert.ok(component.includes('px-4 sm:px-6 lg:px-8'));
      assert.ok(component.includes('grid-cols-1 md:grid-cols-2 lg:grid-cols-4'));
      assert.ok(component.includes('min-w-0'));

      // Missing optional fields must be conditionally guarded
      assert.ok(component.includes('{model.charterDate &&'));
      assert.ok(component.includes('{model.charterPresident &&'));
      assert.ok(component.includes('{model.extendedHistory &&'));
    });

    it('Contact page and component use semantic <address>, conditional tel:/mailto: links, and responsive classes', () => {
      const page = readProjectFile('src', 'app', 'contact', 'page.tsx');
      const section = readProjectFile('src', 'components', 'contact', 'ContactInfoSection.tsx');

      assert.ok(
        page.includes('export const metadata: Metadata'),
        'Contact page must define metadata'
      );
      assert.ok(
        page.includes('<ContactInfoSection'),
        'Contact page must render ContactInfoSection'
      );
      assert.ok(!page.includes('<main'), 'Contact page must not nest a <main> inside layout');
      assert.ok(page.includes('<h1'), 'Contact page must render a primary <h1>');
      assert.ok(page.includes('<h2'), 'Contact page must render section <h2> heading');

      assert.ok(section.includes('<address'), 'ContactInfoSection must use semantic <address>');
      assert.ok(section.includes('aria-labelledby="secretariat-heading"'));
      assert.ok(section.includes('href={model.mailtoHref}'), 'Must render dynamic mailto: href');
      assert.ok(section.includes('href={model.telHref}'), 'Must render dynamic tel: href');
      assert.ok(
        section.includes('{model.hasPhone && model.telHref && model.phone &&'),
        'Must guard tel: link behind verified phone availability'
      );
      assert.ok(
        section.includes('{model.hasEmail && model.mailtoHref && model.email &&'),
        'Must guard mailto: link behind verified email availability'
      );
      assert.ok(
        section.includes('{model.hasOfficeHours && model.officeHours &&'),
        'Must guard office hours behind verified availability'
      );
      assert.ok(
        section.includes('{model.hasCoordinates && model.mapsHref &&'),
        'Must guard map link behind verified coordinates'
      );
      assert.ok(section.includes('break-all'), 'Must prevent long email overflow at 360px');
      assert.ok(section.includes('focus-visible:outline-2'), 'Links must have visible focus ring');

      // Responsive 360px–1920px safety
      assert.ok(page.includes('overflow-x-hidden'));
      assert.ok(page.includes('max-w-7xl'));
      assert.ok(page.includes('px-4 sm:px-6 lg:px-8'));
      assert.ok(page.includes('grid-cols-1 lg:grid-cols-12'));
      assert.ok(page.includes('min-w-0'));
    });

    it('Contact page exposes clean navigation links to existing routes', () => {
      const page = readProjectFile('src', 'app', 'contact', 'page.tsx');
      assert.ok(page.includes('href="/volunteer"'));
      assert.ok(page.includes('href="/board"'));
      assert.ok(page.includes('href="/about"'));
    });
  });
});
