import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { createTestDatabase } from '../src/lib/db.ts';
import { getVerifiedImpactStatistics } from '../src/lib/impact-statistics-repository.ts';

import {
  buildGoogleMapsSearchUrl,
  buildMailtoHref,
  getVerifiedAboutData,
  getVerifiedContactData,
  getVerifiedOfficers,
  isPlaceholderText,
  validateVerifiedAboutContactData,
} from '../src/lib/about-contact.ts';
import { NAV_ITEMS } from '../src/data/navigation.ts';

const ROOT = process.cwd();

describe('Verified About & Contact Pages (LBW-33) Test Suite', () => {
  it('TC-AC-001: Verified About & Contact payloads pass integrity validation with zero placeholders', () => {
    const testDb = createTestDatabase();
    try {
      const insertStat = testDb.prepare(`
        INSERT INTO impact_statistics (
          stat_id, metric_key, label, metric_value, prefix, suffix,
          icon_name, display_order, is_active, is_verified,
          source_reference, reporting_period
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, 'FY 2025/2026')
      `);
      insertStat.run(
        'stat-1',
        'BENEFICIARIES_SERVED',
        'Lives Impacted',
        15000,
        '>',
        '+',
        'Users',
        1,
        'Club Ledger #1'
      );
      insertStat.run(
        'stat-2',
        'VISION_SCREENINGS',
        'Free Vision Screenings',
        3500,
        null,
        '+',
        'Eye',
        2,
        'Club Ledger #2'
      );
      insertStat.run(
        'stat-3',
        'TREES_PLANTED',
        'Native Trees Planted',
        2000,
        null,
        '+',
        'TreePine',
        3,
        'Club Ledger #3'
      );
      insertStat.run(
        'stat-4',
        'PROJECTS_COMPLETED',
        'Community Projects',
        120,
        null,
        '+',
        'HeartHandshake',
        4,
        'Club Ledger #4'
      );
      const impactMetrics = getVerifiedImpactStatistics(testDb).map((stat) => ({
        key: stat.key,
        label: stat.label,
        value: stat.value,
        formattedValue: stat.formattedValue,
        description: stat.provenance.sourceReference,
        iconName: stat.iconName,
      }));

      const about = getVerifiedAboutData(impactMetrics);
      const contact = getVerifiedContactData();

      const validation = validateVerifiedAboutContactData(about, contact);
      assert.strictEqual(
        validation.valid,
        true,
        `Expected valid About & Contact data, found issues: ${validation.issues.join('; ')}`
      );
      assert.strictEqual(
        about.pillars.length,
        4,
        'Must include all 4 humanitarian service pillars'
      );
      assert.strictEqual(
        about.impactMetrics.length,
        4,
        'Must include all 4 verified impact metrics'
      );
      assert.strictEqual(
        contact.secretariat.email,
        'lionsbalangoda@gmail.com',
        'Secretariat email must match club-verified address'
      );
      assert.strictEqual(
        contact.donationGuidance.isDirectGatewayEnabled,
        false,
        'MVP scope defers direct online payment gateway'
      );
    } finally {
      testDb.close();
    }
  });

  it('TC-AC-002: isPlaceholderText accurately detects template placeholders and accepts verified copy', () => {
    assert.strictEqual(isPlaceholderText('TBD by club'), true);
    assert.strictEqual(isPlaceholderText('TODO: add phone'), true);
    assert.strictEqual(isPlaceholderText('Lorem ipsum dolor sit amet'), true);
    assert.strictEqual(isPlaceholderText('contact@example.com'), true);
    assert.strictEqual(isPlaceholderText('000-000-0000'), true);
    assert.strictEqual(isPlaceholderText('Lions Club of Balangoda'), false);
    assert.strictEqual(isPlaceholderText('lionsbalangoda@gmail.com'), false);
    assert.strictEqual(isPlaceholderText(null), false);
  });

  it('TC-AC-003: getVerifiedOfficers filters out unverified/inactive records and sorts by displayOrder', () => {
    const sampleMembers = [
      {
        id: 'm-2',
        termId: '2025-2026',
        fullName: 'Second Officer',
        designation: 'Secretary',
        lionTitle: 'Lion',
        bio: null,
        profileImageUrl: null,
        contactEmail: 'lionsbalangoda@gmail.com',
        contactPhone: null,
        displayOrder: 2,
        status: 'ACTIVE',
        isVerified: true,
      },
      {
        id: 'm-unverified',
        termId: '2025-2026',
        fullName: 'Unverified Person',
        designation: 'Member',
        lionTitle: 'Lion',
        bio: null,
        profileImageUrl: null,
        contactEmail: null,
        contactPhone: null,
        displayOrder: 0,
        status: 'ACTIVE',
        isVerified: false,
      },
      {
        id: 'm-inactive',
        termId: '2024-2025',
        fullName: 'Past Officer',
        designation: 'Past President',
        lionTitle: 'Lion',
        bio: null,
        profileImageUrl: null,
        contactEmail: null,
        contactPhone: null,
        displayOrder: 1,
        status: 'INACTIVE',
        isVerified: true,
      },
      {
        id: 'm-1',
        termId: '2025-2026',
        fullName: 'First Officer',
        designation: 'President',
        lionTitle: 'Lion Prof.',
        bio: null,
        profileImageUrl: null,
        contactEmail: 'lionsbalangoda@gmail.com',
        contactPhone: null,
        displayOrder: 1,
        status: 'ACTIVE',
        isVerified: true,
      },
    ];

    const officers = getVerifiedOfficers(sampleMembers);
    assert.strictEqual(officers.length, 2);
    assert.strictEqual(officers[0].id, 'm-1');
    assert.strictEqual(officers[0].displayName, 'Lion Prof. First Officer');
    assert.strictEqual(officers[1].id, 'm-2');
    assert.strictEqual(officers[1].displayName, 'Lion Second Officer');
  });

  it('TC-AC-004: URL builders produce safe mailto and Google Maps search URLs', () => {
    assert.strictEqual(
      buildMailtoHref(' lionsbalangoda@gmail.com '),
      'mailto:lionsbalangoda@gmail.com'
    );
    assert.strictEqual(
      buildMailtoHref('lionsbalangoda@gmail.com', 'Volunteer Inquiry'),
      'mailto:lionsbalangoda@gmail.com?subject=Volunteer%20Inquiry'
    );
    assert.strictEqual(
      buildGoogleMapsSearchUrl('Balangoda, Sri Lanka'),
      'https://www.google.com/maps/search/?api=1&query=Balangoda%2C%20Sri%20Lanka'
    );
  });

  it('TC-AC-005: validateVerifiedAboutContactData rejects placeholder content and invalid email', () => {
    const about = getVerifiedAboutData();
    const contact = getVerifiedContactData();
    const badContact = {
      ...contact,
      secretariat: {
        ...contact.secretariat,
        email: 'bad@example.com',
        addressLine: 'TBD Address',
      },
    };

    const result = validateVerifiedAboutContactData(about, badContact);
    assert.strictEqual(result.valid, false);
    assert.ok(result.issues.some((issue) => issue.includes('secretariat.email')));
    assert.ok(result.issues.some((issue) => issue.includes('secretariat.addressLine')));
  });

  it('TC-AC-006: /about and /contact routes and components exist with mobile overflow protection', () => {
    const aboutNav = NAV_ITEMS.find((item) => item.href === '/about');
    const contactNav = NAV_ITEMS.find((item) => item.href === '/contact');
    assert.ok(aboutNav, '/about must be registered in NAV_ITEMS');
    assert.ok(contactNav, '/contact must be registered in NAV_ITEMS');

    const filesToCheck = [
      'src/app/about/page.tsx',
      'src/app/contact/page.tsx',
      'src/components/about/AboutContent.tsx',
      'src/components/contact/ContactInfoSection.tsx',
    ];

    for (const relPath of filesToCheck) {
      const fullPath = path.join(ROOT, relPath);
      assert.ok(fs.existsSync(fullPath), `Required file missing: ${relPath}`);
    }

    const aboutComponent = fs.readFileSync(
      path.join(ROOT, 'src/components/about/AboutContent.tsx'),
      'utf8'
    );
    const contactComponent = fs.readFileSync(
      path.join(ROOT, 'src/components/contact/ContactInfoSection.tsx'),
      'utf8'
    );

    assert.ok(
      aboutComponent.includes('overflow-x-hidden'),
      'AboutContent must prevent horizontal overflow on mobile viewports'
    );
    assert.ok(
      contactComponent.includes('overflow-x-hidden'),
      'ContactInfoSection must prevent horizontal overflow on mobile viewports'
    );
  });
});
