/**
 * tests/projects-cms.test.mjs
 * Comprehensive Test Suite for LBW-44: Project Creation and Editing with Validated Forms
 *
 * Story: LBW-44 – Create and Edit Projects with Validated Forms
 * Parent Epic: LBW-6 – Content Management System
 *
 * Acceptance Criteria Covered:
 *   - AC1: Authorized users (ADMIN, EDITOR) can create and edit projects
 *   - AC2: Validates all required fields: title, slug, summary, description, category,
 *          eventDate, location, impact metrics, cover image and status
 *   - AC3: Server-side validation with structured field-level error messages
 *   - AC4: Database persistence of projects and relational impact metrics
 *   - AC5: Only published projects appear on public website (DRAFT & ARCHIVED isolated)
 *   - AC6: Duplicate slugs rejected clearly (during creation and editing)
 *   - AC7: User-friendly feedback without technical/SQL leakage
 *   - AC8: Unauthorized users rejected with 401 / 403, verified by automated tests
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

const ORIGINAL_NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET;
before(() => {
  process.env.NEXTAUTH_SECRET = 'test-only-projects-cms-signing-secret-at-least-32-chars!';
});
after(() => {
  if (ORIGINAL_NEXTAUTH_SECRET === undefined) {
    delete process.env.NEXTAUTH_SECRET;
  } else {
    process.env.NEXTAUTH_SECRET = ORIGINAL_NEXTAUTH_SECRET;
  }
});
import fs from 'node:fs';
import path from 'node:path';

import { createTestDatabase } from '../src/lib/db.ts';
import { hashPassword } from '../src/lib/auth/password.ts';
import { createSessionToken, setAuthDatabase } from '../src/lib/auth/session.ts';
import { getRevocationStore, setSharedRevocationStore } from '../src/lib/auth/revocation.ts';
import {
  createProject,
  updateProject,
  getProjectById,
  checkProjectSlugExists,
  verifyProjectAuthorExists,
  verifyMediaAssetExists,
  ProjectAuthorNotFoundError,
  ProjectMediaAssetNotFoundError,
  setProjectsDatabase,
} from '../src/lib/projects-repository.ts';
import { buildContentSecurityPolicy } from '../src/lib/security/headers.ts';
import {
  validateProjectCreateInput,
  validateProjectUpdateInput,
} from '../src/lib/projects-validation.ts';
import { middleware } from '../src/middleware.ts';
import { NextRequest } from 'next/server.js';
import { filterProjects } from '../src/lib/projects.ts';
import { SEED_PROJECTS } from '../src/data/mock-projects.ts';
import { getMediaStorageConfig } from '../src/lib/media.ts';

// Route Handlers for API layer integration tests
import {
  GET as adminProjectsGetRoute,
  POST as adminProjectsPostRoute,
} from '../src/app/api/admin/projects/route.ts';
import { PUT as adminProjectUpdateRoute } from '../src/app/api/admin/projects/[id]/route.ts';
import { GET as publicProjectsRoute } from '../src/app/api/projects/route.ts';
import { GET as publicProjectBySlugRoute } from '../src/app/api/projects/[slug]/route.ts';

describe('LBW-44 Projects CMS: Backend Validation & API Enforcement Test Suite', () => {
  let testDb;
  let adminUser;
  let editorUser;
  let adminToken;
  let editorToken;

  before(async () => {
    // 1. Initialize isolated in-memory test database
    testDb = createTestDatabase();
    setProjectsDatabase(testDb);
    setAuthDatabase(testDb);

    // 2. Hash test passwords
    const adminHash = await hashPassword('AdminPass2026!', 10);
    const editorHash = await hashPassword('EditorPass2026!', 10);

    // 3. Seed users into test DB
    const insertUser = testDb.prepare(`
      INSERT INTO users (user_id, username, email, password_hash, full_name, role, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    insertUser.run(
      'usr-admin-cms',
      'cms_admin',
      'cms_admin@balangodalions.org',
      adminHash,
      'Lion Admin Officer',
      'ADMIN',
      1
    );

    insertUser.run(
      'usr-editor-cms',
      'cms_editor',
      'cms_editor@balangodalions.org',
      editorHash,
      'Lion Editor Officer',
      'EDITOR',
      1
    );

    adminUser = {
      userId: 'usr-admin-cms',
      username: 'cms_admin',
      email: 'cms_admin@balangodalions.org',
      fullName: 'Lion Admin Officer',
      role: 'ADMIN',
    };

    editorUser = {
      userId: 'usr-editor-cms',
      username: 'cms_editor',
      email: 'cms_editor@balangodalions.org',
      fullName: 'Lion Editor Officer',
      role: 'EDITOR',
    };

    // 4. Generate valid session tokens
    adminToken = createSessionToken(adminUser);
    editorToken = createSessionToken(editorUser);
  });

  after(() => {
    setProjectsDatabase(null);
    setAuthDatabase(null);
  });

  /* =========================================================================
   * 1. Server-Side Validation Unit Tests (validateProjectCreateInput)
   * ========================================================================= */
  describe('1. Project Creation Input Validation (validateProjectCreateInput)', () => {
    it('rejects malformed or empty request payloads', () => {
      const resNull = validateProjectCreateInput(null);
      assert.strictEqual(resNull.isValid, false);
      assert.ok(resNull.errors.form);

      const resString = validateProjectCreateInput('invalid string');
      assert.strictEqual(resString.isValid, false);
      assert.ok(resString.errors.form);

      const resArray = validateProjectCreateInput([]);
      assert.strictEqual(resArray.isValid, false);
      assert.ok(resArray.errors.form);
    });

    it('rejects missing or invalid project title', () => {
      // Missing
      const resMissing = validateProjectCreateInput({ title: '' });
      assert.strictEqual(resMissing.isValid, false);
      assert.match(resMissing.errors.title, /required/i);

      // Too short (< 5 chars)
      const resShort = validateProjectCreateInput({ title: 'Tree' });
      assert.strictEqual(resShort.isValid, false);
      assert.match(resShort.errors.title, /at least 5 characters/i);

      // Too long (> 200 chars)
      const resLong = validateProjectCreateInput({ title: 'A'.repeat(201) });
      assert.strictEqual(resLong.isValid, false);
      assert.match(resLong.errors.title, /not exceed 200 characters/i);
    });

    it('rejects missing or invalid category', () => {
      const resMissing = validateProjectCreateInput({ category: '' });
      assert.strictEqual(resMissing.isValid, false);
      assert.match(resMissing.errors.category, /category is required/i);

      const resInvalid = validateProjectCreateInput({ category: 'SPACE_EXPLORATION' });
      assert.strictEqual(resInvalid.isValid, false);
      assert.match(resInvalid.errors.category, /invalid category/i);
    });

    it('rejects missing, too short, or too long summary', () => {
      const resMissing = validateProjectCreateInput({ summary: '' });
      assert.strictEqual(resMissing.isValid, false);
      assert.match(resMissing.errors.summary, /summary is required/i);

      const resShort = validateProjectCreateInput({ summary: 'Too short' });
      assert.strictEqual(resShort.isValid, false);
      assert.match(resShort.errors.summary, /at least 10 characters/i);

      const resLong = validateProjectCreateInput({ summary: 'X'.repeat(501) });
      assert.strictEqual(resLong.isValid, false);
      assert.match(resLong.errors.summary, /not exceed 500 characters/i);
    });

    it('rejects empty narrative description and sanitizes stored XSS', () => {
      const resEmpty = validateProjectCreateInput({ description: '   ' });
      assert.strictEqual(resEmpty.isValid, false);
      assert.match(resEmpty.errors.description, /description is required/i);

      // Pure script tag should be stripped, resulting in empty substantive text
      const resScriptOnly = validateProjectCreateInput({
        description: '<script>alert("XSS")</script>',
      });
      assert.strictEqual(resScriptOnly.isValid, false);
      assert.match(resScriptOnly.errors.description, /description is required/i);

      // Valid text with script tags disarmed
      const resXss = validateProjectCreateInput({
        title: 'Clean Project With XSS Filter',
        category: 'HEALTHCARE',
        summary: 'A valid project summary exceeding ten characters.',
        description: '<p>Legitimate paragraph content.</p><script>alert("hack")</script>',
        eventDate: '2026-06-15',
        location: 'Balangoda Hospital',
      });
      assert.strictEqual(resXss.isValid, true);
      assert.doesNotMatch(resXss.sanitizedData.description, /<script/i);
      assert.match(resXss.sanitizedData.description, /<p>Legitimate paragraph content\.<\/p>/);
    });

    it('validates eventDate in strict YYYY-MM-DD calendar format', () => {
      const resMissing = validateProjectCreateInput({ eventDate: '' });
      assert.strictEqual(resMissing.isValid, false);
      assert.match(resMissing.errors.eventDate, /event date is required/i);

      const resInvalidFormat = validateProjectCreateInput({ eventDate: '15/06/2026' });
      assert.strictEqual(resInvalidFormat.isValid, false);
      assert.match(resInvalidFormat.errors.eventDate, /YYYY-MM-DD format/i);

      const resImpossibleDate = validateProjectCreateInput({ eventDate: '2026-02-31' });
      assert.strictEqual(resImpossibleDate.isValid, false);
      assert.match(resImpossibleDate.errors.eventDate, /invalid event calendar date/i);
    });

    it('validates location string boundaries (2–200 characters)', () => {
      const resMissing = validateProjectCreateInput({ location: '' });
      assert.strictEqual(resMissing.isValid, false);
      assert.match(resMissing.errors.location, /location is required/i);

      const resShort = validateProjectCreateInput({ location: 'B' });
      assert.strictEqual(resShort.isValid, false);
      assert.match(resShort.errors.location, /at least 2 characters/i);

      const resLong = validateProjectCreateInput({ location: 'L'.repeat(201) });
      assert.strictEqual(resLong.isValid, false);
      assert.match(resLong.errors.location, /not exceed 200 characters/i);
    });

    it('validates status against permitted ContentStatus enum', () => {
      const resInvalid = validateProjectCreateInput({ status: 'DELETED' });
      assert.strictEqual(resInvalid.isValid, false);
      assert.match(resInvalid.errors.status, /invalid content status/i);

      const resValidDraft = validateProjectCreateInput({
        title: 'Valid Project Draft Status',
        category: 'ENVIRONMENT',
        summary: 'A valid project summary with sufficient length.',
        description: '<p>Valid project description.</p>',
        eventDate: '2026-05-10',
        location: 'Balangoda Green Zone',
        status: 'DRAFT',
      });
      assert.strictEqual(resValidDraft.sanitizedData.status, 'DRAFT');
    });

    it('validates cover image URL format and length', () => {
      const resBadProtocol = validateProjectCreateInput({
        coverImageUrl: 'ftp://invalidscheme.com/photo.jpg',
      });
      assert.strictEqual(resBadProtocol.isValid, false);
      assert.match(resBadProtocol.errors.coverImageUrl, /valid HTTP\/HTTPS URL/i);

      const resTooLong = validateProjectCreateInput({
        coverImageUrl: 'https://example.com/' + 'a'.repeat(2050),
      });
      assert.strictEqual(resTooLong.isValid, false);
      assert.match(resTooLong.errors.coverImageUrl, /not exceed 2048 characters/i);
    });

    it('validates impact metrics structure and preserves numbers, strings, prefixes and suffixes', () => {
      // Non-array
      const resNotArray = validateProjectCreateInput({ impactMetrics: 'not-an-array' });
      assert.strictEqual(resNotArray.isValid, false);
      assert.match(resNotArray.errors.impactMetrics, /must be an array/i);

      // Missing label
      const resNoLabel = validateProjectCreateInput({
        impactMetrics: [{ value: 100 }],
      });
      assert.strictEqual(resNoLabel.isValid, false);
      assert.match(resNoLabel.errors.impactMetrics, /non-empty label/i);

      // Missing value
      const resNoValue = validateProjectCreateInput({
        impactMetrics: [{ label: 'Beneficiaries', value: '' }],
      });
      assert.strictEqual(resNoValue.isValid, false);
      assert.match(resNoValue.errors.impactMetrics, /non-empty value/i);

      // Valid metrics
      const resValidMetrics = validateProjectCreateInput({
        title: 'Project With Comprehensive Metrics',
        category: 'HEALTHCARE',
        summary: 'A valid project summary with sufficient length.',
        description: '<p>Narrative details here.</p>',
        eventDate: '2026-07-20',
        location: 'Balangoda Community Clinic',
        impactMetrics: [
          { label: 'Cataract Surgeries', value: 75, prefix: null, suffix: ' patients' },
          { label: 'Funds Raised', value: '500,000', prefix: 'Rs. ', suffix: null },
          { label: 'Volunteers Deployed', value: 30, prefix: null, suffix: '+' },
        ],
      });
      assert.strictEqual(resValidMetrics.isValid, true);
      assert.strictEqual(resValidMetrics.sanitizedData.impactMetrics?.length, 3);
      assert.strictEqual(resValidMetrics.sanitizedData.impactMetrics[0].value, '75');
      assert.strictEqual(resValidMetrics.sanitizedData.impactMetrics[0].suffix, ' patients');
      assert.strictEqual(resValidMetrics.sanitizedData.impactMetrics[1].prefix, 'Rs. ');
    });

    it('rejects duplicate slugs during creation when slug already exists in database (AC-6)', () => {
      // Seed a project directly in DB
      createProject(
        {
          title: 'Existing Flagship Eye Clinic',
          category: 'HEALTHCARE',
          summary: 'Existing project in the repository.',
          description: '<p>Report details.</p>',
          eventDate: '2026-01-10',
          location: 'Balangoda',
          slug: 'existing-flagship-eye-clinic',
          status: 'PUBLISHED',
        },
        adminUser.userId,
        testDb
      );

      // Attempt validation with identical slug
      const resCollision = validateProjectCreateInput(
        {
          title: 'Another Eye Clinic Event',
          slug: 'existing-flagship-eye-clinic',
          category: 'HEALTHCARE',
          summary: 'Second attempt with collision.',
          description: '<p>Report details.</p>',
          eventDate: '2026-02-15',
          location: 'Balangoda',
        },
        { db: testDb }
      );

      assert.strictEqual(resCollision.isValid, false);
      assert.match(resCollision.errors.slug, /already exists/i);
    });
  });

  /* =========================================================================
   * 2. Partial Project Update Validation (validateProjectUpdateInput)
   * ========================================================================= */
  describe('2. Project Update Input Validation (validateProjectUpdateInput)', () => {
    it('rejects malformed non-object update payloads', () => {
      const resNull = validateProjectUpdateInput(null);
      assert.strictEqual(resNull.isValid, false);
      assert.ok(resNull.errors.form);

      const resString = validateProjectUpdateInput('update-string');
      assert.strictEqual(resString.isValid, false);
      assert.ok(resString.errors.form);
    });

    it('validates partial fields and rejects empty or boundary violations', () => {
      const resBadTitle = validateProjectUpdateInput({ title: '   ' });
      assert.strictEqual(resBadTitle.isValid, false);
      assert.match(resBadTitle.errors.title, /cannot be empty/i);

      const resBadCategory = validateProjectUpdateInput({ category: 'INVALID_CATEGORY' });
      assert.strictEqual(resBadCategory.isValid, false);
      assert.match(resBadCategory.errors.category, /invalid category/i);

      const resBadDate = validateProjectUpdateInput({ eventDate: '2026-99-99' });
      assert.strictEqual(resBadDate.isValid, false);
      assert.match(resBadDate.errors.eventDate, /invalid event calendar date/i);
    });

    it('rejects slug collision with another project during edit (AC-6)', () => {
      // We already have 'existing-flagship-eye-clinic'
      // Create a second project with a unique slug
      const proj2 = createProject(
        {
          title: 'Second Environmental Project',
          category: 'ENVIRONMENT',
          summary: 'Clean water and trees.',
          description: '<p>Clean environment report.</p>',
          eventDate: '2026-03-01',
          location: 'Balangoda Catchment',
          slug: 'second-environmental-project',
          status: 'DRAFT',
        },
        adminUser.userId,
        testDb
      );

      // Attempt to update proj2's slug to 'existing-flagship-eye-clinic'
      const resCollision = validateProjectUpdateInput(
        { slug: 'existing-flagship-eye-clinic' },
        { db: testDb, excludeProjectId: proj2.id }
      );

      assert.strictEqual(resCollision.isValid, false);
      assert.match(resCollision.errors.slug, /already exists/i);
    });

    it('allows updating a project while keeping its own slug (AC-6 self-slug preservation)', () => {
      const proj2 = testDb
        .prepare('SELECT project_id FROM projects WHERE slug = ?')
        .get('second-environmental-project');
      assert.ok(proj2);

      const resOwnSlug = validateProjectUpdateInput(
        {
          title: 'Updated Second Environmental Project',
          slug: 'second-environmental-project',
        },
        { db: testDb, excludeProjectId: proj2.project_id }
      );

      // If we exclude the project's own ID, collision check succeeds
      assert.strictEqual(resOwnSlug.isValid, true);
      assert.strictEqual(resOwnSlug.sanitizedData.slug, 'second-environmental-project');
    });
  });

  /* =========================================================================
   * 3. Repository Duplicate Slug Enforceability & DB Uniqueness
   * ========================================================================= */
  describe('3. Repository Duplicate Slug Enforcement & DB Uniqueness', () => {
    it('checkProjectSlugExists correctly returns true for existing and false for available slugs', () => {
      assert.strictEqual(
        checkProjectSlugExists('existing-flagship-eye-clinic', undefined, testDb),
        true
      );
      assert.strictEqual(
        checkProjectSlugExists('completely-unique-fresh-slug-2026', undefined, testDb),
        false
      );
    });

    it('createProject with rejectDuplicateSlug: true throws clear error on collision (AC-6)', () => {
      assert.throws(
        () => {
          createProject(
            {
              title: 'Attempt Collision',
              category: 'HEALTHCARE',
              summary: 'Summary with sufficient length.',
              description: '<p>Description</p>',
              eventDate: '2026-04-01',
              location: 'Balangoda',
              slug: 'existing-flagship-eye-clinic',
              rejectDuplicateSlug: true,
            },
            adminUser.userId,
            testDb
          );
        },
        {
          message: /already exists/i,
        }
      );
    });

    it('updateProject throws clear error when attempting to claim an existing slug (AC-6)', () => {
      // Find proj2
      const proj2 = testDb
        .prepare('SELECT project_id FROM projects WHERE slug = ?')
        .get('second-environmental-project');
      assert.ok(proj2);

      assert.throws(
        () => {
          updateProject(proj2.project_id, { slug: 'existing-flagship-eye-clinic' }, testDb);
        },
        {
          message: /already exists/i,
        }
      );
    });
  });

  /* =========================================================================
   * 4. Admin API Route Handlers Integration Tests (POST & PUT)
   * ========================================================================= */
  describe('4. Admin Projects Route Handlers (POST & PUT End-to-End)', () => {
    let createdViaApiId;
    const uniqueApiSlug = 'annual-free-vision-camp-balangoda-2026';

    it('POST /api/admin/projects returns 401 when no auth token is provided (AC-8)', async () => {
      const req = new Request('http://localhost:3000/api/admin/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Unauthenticated Request' }),
      });

      const res = await adminProjectsPostRoute(req);
      assert.strictEqual(res.status, 401);
      const json = await res.json();
      assert.strictEqual(json.success, false);
      assert.match(json.error, /Missing or invalid authentication token/i);
    });

    it('POST /api/admin/projects returns 401 when presenting a tampered token (AC-8)', async () => {
      const tampered = adminToken.slice(0, -5) + 'xxxxx';
      const req = new Request('http://localhost:3000/api/admin/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tampered}`,
        },
        body: JSON.stringify({ title: 'Forged Token Request' }),
      });

      const res = await adminProjectsPostRoute(req);
      assert.strictEqual(res.status, 401);
      const json = await res.json();
      assert.match(json.error, /invalid or has expired/i);
    });

    it('POST /api/admin/projects returns 400 with structured errors for validation failure (AC-3)', async () => {
      const req = new Request('http://localhost:3000/api/admin/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          title: 'Hi', // too short (< 5)
          category: 'INVALID_CATEGORY',
          summary: 'Short', // < 10
          description: '', // empty
          eventDate: 'invalid-date',
          location: '', // empty
        }),
      });

      const res = await adminProjectsPostRoute(req);
      assert.strictEqual(res.status, 400);

      const json = await res.json();
      assert.strictEqual(json.success, false);
      assert.ok(json.errors, 'Response must contain errors dictionary');
      assert.ok(json.errors.title);
      assert.ok(json.errors.category);
      assert.ok(json.errors.summary);
      assert.ok(json.errors.description);
      assert.ok(json.errors.eventDate);
      assert.ok(json.errors.location);
    });

    it('POST /api/admin/projects rejects duplicate slug clearly with 400 and error in errors.slug (AC-6)', async () => {
      const req = new Request('http://localhost:3000/api/admin/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          title: 'Collision Attempt With Existing Flagship',
          slug: 'existing-flagship-eye-clinic',
          category: 'HEALTHCARE',
          summary: 'Sufficient summary length for validation test.',
          description: '<p>Legitimate description body.</p>',
          eventDate: '2026-08-10',
          location: 'Balangoda',
        }),
      });

      const res = await adminProjectsPostRoute(req);
      assert.strictEqual(res.status, 400);

      const json = await res.json();
      assert.strictEqual(json.success, false);
      assert.ok(json.errors?.slug, 'errors dictionary must contain slug collision error');
      assert.match(json.errors.slug, /already exists/i);
    });

    it('POST /api/admin/projects allows EDITOR to successfully create a new project (AC-1, AC-4)', async () => {
      const payload = {
        title: 'Annual Free Vision Camp Balangoda 2026',
        slug: uniqueApiSlug,
        category: 'HEALTHCARE',
        summary: 'Free eye exams and prescription reading glasses for 400 rural elders.',
        description:
          '<p>Comprehensive medical screening conducted by Lions eye care specialists.</p>',
        eventDate: '2026-09-20',
        location: 'Balangoda District Base Hospital',
        status: 'DRAFT',
        coverImageUrl: 'https://images.example.com/vision-camp-cover.jpg',
        impactMetrics: [
          { label: 'Elders Screened', value: 420, prefix: null, suffix: ' patients' },
          { label: 'Free Glasses Provided', value: '380', prefix: null, suffix: ' pairs' },
          { label: 'Cataract Referrals', value: 45, prefix: null, suffix: null },
        ],
      };

      const req = new Request('http://localhost:3000/api/admin/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${editorToken}`,
        },
        body: JSON.stringify(payload),
      });

      const res = await adminProjectsPostRoute(req);
      assert.strictEqual(res.status, 201);

      const json = await res.json();
      assert.strictEqual(json.success, true);
      assert.ok(json.data?.id);
      assert.strictEqual(json.data.slug, uniqueApiSlug);
      assert.strictEqual(json.data.authorId, editorUser.userId);
      assert.strictEqual(json.data.status, 'DRAFT');
      assert.strictEqual(json.data.impactMetrics?.length, 3);

      createdViaApiId = json.data.id;
    });

    it('DATABASE: verifies project and relational impact metrics are persisted in SQLite (AC-4)', () => {
      assert.ok(createdViaApiId);

      // Query projects table directly
      const pRow = testDb
        .prepare(
          'SELECT project_id, title, slug, status, author_id FROM projects WHERE project_id = ?'
        )
        .get(createdViaApiId);
      assert.ok(pRow);
      assert.strictEqual(pRow.slug, uniqueApiSlug);
      assert.strictEqual(pRow.status, 'DRAFT');
      assert.strictEqual(pRow.author_id, editorUser.userId);

      // Query project_impact_metrics table directly
      const mRows = testDb
        .prepare(
          'SELECT label, metric_value, prefix, suffix FROM project_impact_metrics WHERE project_id = ? ORDER BY display_order ASC'
        )
        .all(createdViaApiId);
      assert.strictEqual(mRows.length, 3);
      assert.strictEqual(mRows[0].label, 'Elders Screened');
      assert.strictEqual(mRows[0].metric_value, '420');
      assert.strictEqual(mRows[0].suffix, ' patients');
      assert.strictEqual(mRows[1].metric_value, '380');
    });

    it('PUT /api/admin/projects/[id] returns 404 for non-existent project ID', async () => {
      const req = new Request('http://localhost:3000/api/admin/projects/proj-non-existent-999', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ title: 'New Valid Title' }),
      });

      const res = await adminProjectUpdateRoute(req, {
        params: Promise.resolve({ id: 'proj-non-existent-999' }),
      });
      assert.strictEqual(res.status, 404);
      const json = await res.json();
      assert.strictEqual(json.success, false);
      assert.match(json.error, /not found/i);
    });

    it('PUT /api/admin/projects/[id] validates partial fields and rejects invalid updates (AC-3)', async () => {
      const req = new Request(`http://localhost:3000/api/admin/projects/${createdViaApiId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          title: 'A', // invalid (< 5 chars)
          eventDate: 'bad-date',
          impactMetrics: [{ label: '', value: '' }],
        }),
      });

      const res = await adminProjectUpdateRoute(req, {
        params: Promise.resolve({ id: createdViaApiId }),
      });
      assert.strictEqual(res.status, 400);
      const json = await res.json();
      assert.strictEqual(json.success, false);
      assert.ok(json.errors?.title);
      assert.ok(json.errors?.eventDate);
      assert.ok(json.errors?.impactMetrics);
    });

    it('PUT /api/admin/projects/[id] rejects duplicate slug collision with existing project (AC-6)', async () => {
      const req = new Request(`http://localhost:3000/api/admin/projects/${createdViaApiId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          slug: 'existing-flagship-eye-clinic', // already taken
        }),
      });

      const res = await adminProjectUpdateRoute(req, {
        params: Promise.resolve({ id: createdViaApiId }),
      });
      assert.strictEqual(res.status, 400);
      const json = await res.json();
      assert.ok(json.errors?.slug);
      assert.match(json.errors.slug, /already exists/i);
    });

    it('PUT /api/admin/projects/[id] allows ADMIN to update title, publish project, and synchronize metrics (AC-1, AC-4)', async () => {
      const req = new Request(`http://localhost:3000/api/admin/projects/${createdViaApiId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          title: 'Annual Free Vision Camp Balangoda 2026 (Published)',
          status: 'PUBLISHED',
          impactMetrics: [
            { label: 'Total Beneficiaries', value: '500', prefix: null, suffix: ' people' },
          ],
        }),
      });

      const res = await adminProjectUpdateRoute(req, {
        params: Promise.resolve({ id: createdViaApiId }),
      });
      assert.strictEqual(res.status, 200);

      const json = await res.json();
      assert.strictEqual(json.success, true);
      assert.strictEqual(json.data.title, 'Annual Free Vision Camp Balangoda 2026 (Published)');
      assert.strictEqual(json.data.status, 'PUBLISHED');
      assert.ok(json.data.publishedAt, 'publishedAt timestamp must be assigned');
      assert.strictEqual(json.data.impactMetrics?.length, 1);
      assert.strictEqual(json.data.impactMetrics[0].label, 'Total Beneficiaries');
    });
  });

  /* =========================================================================
   * 5. Public Project Visibility Enforcement (AC-5)
   * ========================================================================= */
  describe('5. Public Project Visibility Isolation (AC-5)', () => {
    let draftProjId;
    let draftProjSlug;

    before(() => {
      // Create a secret unpublished draft project
      const draftProj = createProject(
        {
          title: 'Confidential Internal Club Initiative',
          category: 'OTHER',
          summary: 'Internal committee discussion only, not for public eyes.',
          description: '<p>Internal draft agenda.</p>',
          eventDate: '2026-11-15',
          location: 'Balangoda Secretariat',
          slug: 'confidential-internal-club-initiative',
          status: 'DRAFT',
        },
        adminUser.userId,
        testDb
      );
      draftProjId = draftProj.id;
      draftProjSlug = draftProj.slug;
    });

    it('public GET /api/projects strictly excludes DRAFT and ARCHIVED projects', async () => {
      const req = new Request('http://localhost:3000/api/projects');
      const res = await publicProjectsRoute(req);
      assert.strictEqual(res.status, 200);

      const json = await res.json();
      assert.strictEqual(json.success, true);
      assert.ok(Array.isArray(json.data));

      const foundDraft = json.data.find((p) => p.id === draftProjId);
      assert.strictEqual(foundDraft, undefined, 'DRAFT project must NOT be returned by public API');

      // Verify every returned item has status PUBLISHED
      for (const p of json.data) {
        assert.strictEqual(p.status, 'PUBLISHED');
      }
    });

    it('public GET /api/projects/[slug] returns 404 for DRAFT projects', async () => {
      const req = new Request(`http://localhost:3000/api/projects/${draftProjSlug}`);
      const res = await publicProjectBySlugRoute(req, {
        params: Promise.resolve({ slug: draftProjSlug }),
      });

      assert.strictEqual(res.status, 404, 'DRAFT slug query must return 404 on public route');
      const json = await res.json();
      assert.strictEqual(json.success, false);
      assert.match(json.error, /not found/i);
    });

    it('public GET /api/projects/[slug] returns 200 for PUBLISHED projects with attached metrics', async () => {
      const req = new Request(
        'http://localhost:3000/api/projects/annual-free-vision-camp-balangoda-2026'
      );
      const res = await publicProjectBySlugRoute(req, {
        params: Promise.resolve({ slug: 'annual-free-vision-camp-balangoda-2026' }),
      });

      assert.strictEqual(res.status, 200);
      const json = await res.json();
      assert.strictEqual(json.success, true);
      assert.ok(json.data);
      assert.strictEqual(json.data.slug, 'annual-free-vision-camp-balangoda-2026');
      assert.strictEqual(json.data.status, 'PUBLISHED');
      assert.ok(json.data.impactMetrics?.length > 0);
    });
  });

  /* =========================================================================
   * 6. Safe Error Response Sanity (AC-7)
   * ========================================================================= */
  describe('6. Safe Defensive Error Responses (AC-7)', () => {
    it('API route handlers never expose SQL queries or stack traces on errors', async () => {
      // Simulate invalid authorization header type or crash
      const req = new Request('http://localhost:3000/api/admin/projects', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: '{ malformed json content...',
      });

      const res = await adminProjectsPostRoute(req);
      assert.strictEqual(res.status, 400);

      const json = await res.json();
      assert.strictEqual(json.success, false);
      // Confirm no stack trace, file path, or database details leaked
      const rawText = JSON.stringify(json);
      assert.doesNotMatch(rawText, /node_modules/i);
      assert.doesNotMatch(rawText, /at Object\./i);
      assert.doesNotMatch(rawText, /sqlite/i);
    });
  });

  /* =========================================================================
   * 7. Frontend Form Components & Route Protection (Phase 2)
   * ========================================================================= */
  describe('7. Frontend Form Components & Route Protection (Phase 2)', () => {
    it('TC-FORM-001: ProjectForm component defines all 10 required domain fields and UI controls', () => {
      const formPath = path.resolve('src/components/admin/ProjectForm.tsx');
      assert.ok(fs.existsSync(formPath), 'ProjectForm component file must exist');

      const src = fs.readFileSync(formPath, 'utf8');

      // 1. Required field inputs and accessibility testids
      assert.ok(src.includes('project-title-input'), 'Must contain title input with data-testid');
      assert.ok(src.includes('project-slug-input'), 'Must contain slug input with data-testid');
      assert.ok(
        src.includes('project-category-select'),
        'Must contain category select with data-testid'
      );
      assert.ok(
        src.includes('project-summary-textarea'),
        'Must contain summary textarea with data-testid'
      );
      assert.ok(
        src.includes('project-description-textarea'),
        'Must contain description textarea with data-testid'
      );
      assert.ok(
        src.includes('project-date-input'),
        'Must contain event date input with data-testid'
      );
      assert.ok(
        src.includes('project-location-input'),
        'Must contain location input with data-testid'
      );
      assert.ok(
        src.includes('project-status-select'),
        'Must contain status select with data-testid'
      );

      // 2. Cover image upload & preview controls
      assert.ok(src.includes('project-cover-file-input'), 'Must contain cover file upload input');
      assert.ok(
        src.includes('/api/media/upload'),
        'Must integrate with Cloudinary upload endpoint'
      );
      assert.ok(src.includes('project-cover-url-input'), 'Must allow direct URL input as fallback');
      assert.ok(src.includes('Cover Preview'), 'Must render image preview container');
      assert.ok(src.includes('Remove Cover Image'), 'Must provide remove cover image button');

      // 3. Dynamic Impact Metrics builder
      assert.ok(src.includes('add-impact-metric-button'), 'Must contain "+ Add Metric" button');
      assert.ok(src.includes('metric-row-'), 'Must generate indexed metric rows');
      assert.ok(src.includes('metric-prefix-input-'), 'Must allow metric prefix');
      assert.ok(src.includes('metric-value-input-'), 'Must require metric value');
      assert.ok(src.includes('metric-suffix-input-'), 'Must allow metric suffix');
      assert.ok(src.includes('metric-label-input-'), 'Must require metric label');
      assert.ok(src.includes('remove-metric-button-'), 'Must provide remove metric row button');

      // 4. Submission & feedback states
      assert.ok(src.includes('save-draft-button'), 'Must contain "Save as Draft" button');
      assert.ok(src.includes('publish-now-button'), 'Must contain "Publish Now" button');
      assert.ok(
        src.includes('save-changes-button'),
        'Must contain "Save Changes" button in edit mode'
      );
      assert.ok(
        src.includes('disabled={isSubmitting}'),
        'Must prevent duplicate submissions while saving'
      );
      assert.ok(src.includes('role="alert"'), 'Must provide accessible error alert banner');
      assert.ok(src.includes('role="status"'), 'Must provide accessible success status banner');
      assert.ok(
        src.includes('data-testid="error-title"'),
        'Must render field-level error messages'
      );
    });

    it('TC-FORM-002: Create and Edit pages exist and wire Admin layout components', () => {
      const createPagePath = path.resolve('src/app/admin/projects/create/page.tsx');
      assert.ok(fs.existsSync(createPagePath), 'Create page must exist');
      const createSrc = fs.readFileSync(createPagePath, 'utf8');
      assert.ok(createSrc.includes('AdminSidebar'), 'Create page must render AdminSidebar');
      assert.ok(createSrc.includes('AdminHeader'), 'Create page must render AdminHeader');
      assert.ok(createSrc.includes('ProjectForm'), 'Create page must render ProjectForm');
      assert.ok(createSrc.includes('mode="create"'), 'Create page must configure mode="create"');

      const editPagePath = path.resolve('src/app/admin/projects/[id]/edit/page.tsx');
      assert.ok(fs.existsSync(editPagePath), 'Edit page must exist');
      const editSrc = fs.readFileSync(editPagePath, 'utf8');
      assert.ok(editSrc.includes('AdminSidebar'), 'Edit page must render AdminSidebar');
      assert.ok(editSrc.includes('AdminHeader'), 'Edit page must render AdminHeader');
      assert.ok(editSrc.includes('ProjectForm'), 'Edit page must render ProjectForm');
      assert.ok(editSrc.includes('mode="edit"'), 'Edit page must configure mode="edit"');
      assert.ok(
        editSrc.includes('/api/admin/projects/'),
        'Edit page must fetch existing project by ID'
      );
    });

    it('TC-FORM-003: Admin route middleware redirects unauthenticated requests for project forms (AC-8)', () => {
      // Unauthenticated request to Create page
      const reqCreate = new NextRequest('http://localhost:3000/admin/projects/create', {
        headers: { host: 'localhost:3000' },
      });
      const resCreate = middleware(reqCreate);
      assert.strictEqual(resCreate.status, 307);
      const locCreate = resCreate.headers.get('location') || '';
      assert.ok(
        locCreate.includes('/admin/login?redirect=%2Fadmin%2Fprojects%2Fcreate') ||
          locCreate.includes('/admin/login?redirect=/admin/projects/create'),
        `Expected redirect to include /admin/projects/create, got: ${locCreate}`
      );

      // Unauthenticated request to Edit page
      const reqEdit = new NextRequest('http://localhost:3000/admin/projects/proj-test-123/edit', {
        headers: { host: 'localhost:3000' },
      });
      const resEdit = middleware(reqEdit);
      assert.strictEqual(resEdit.status, 307);
      const locEdit = resEdit.headers.get('location') || '';
      assert.ok(
        locEdit.includes('/admin/login?redirect=%2Fadmin%2Fprojects%2Fproj-test-123%2Fedit') ||
          locEdit.includes('/admin/login?redirect=/admin/projects/proj-test-123/edit'),
        `Expected redirect to include /admin/projects/proj-test-123/edit, got: ${locEdit}`
      );

      // Authenticated request with session token passes through
      const reqAuth = new NextRequest('http://localhost:3000/admin/projects/create', {
        headers: {
          host: 'localhost:3000',
          cookie: `lions_session_token=${adminToken}`,
        },
      });
      const resAuth = middleware(reqAuth);
      assert.strictEqual(resAuth.status, 200, 'Authenticated officer must be allowed through');
    });

    it('TC-FORM-004: Existing LBW-35 and LBW-42 functionality remains completely functional', () => {
      // LBW-35: Filtering logic
      const filtered = filterProjects(SEED_PROJECTS, { category: 'HEALTHCARE' });
      assert.ok(filtered.length > 0);
      for (const p of filtered) {
        assert.strictEqual(p.category, 'HEALTHCARE');
        assert.strictEqual(p.status, 'PUBLISHED');
      }

      // LBW-42: Media Storage configuration check
      const mediaConfig = getMediaStorageConfig();
      assert.ok(typeof mediaConfig.configured === 'boolean');
      assert.ok(typeof mediaConfig.cloudName === 'string');
    });
  });

  /* =========================================================================
   * 8. Transaction Atomicity, Author Integrity & Safe Error Handling
   * ========================================================================= */
  describe('8. Transaction Atomicity, Author Integrity & Safe Error Handling', () => {
    it('TC-TX-001: verifyProjectAuthorExists rejects missing users and createProject prevents FK leak', () => {
      assert.strictEqual(verifyProjectAuthorExists(adminUser.userId, testDb), true);
      assert.strictEqual(verifyProjectAuthorExists('usr_non_existent_mock', testDb), false);

      assert.throws(
        () =>
          createProject(
            {
              title: 'Unregistered Author Project Attempt',
              category: 'HEALTHCARE',
              summary: 'Attempting creation with unregistered mock author ID.',
              description: '<p>Should fail cleanly before or at FK check.</p>',
              eventDate: '2026-09-01',
              location: 'Balangoda',
              slug: 'unregistered-author-project-attempt',
            },
            'usr_non_existent_mock',
            testDb
          ),
        (err) =>
          err instanceof ProjectAuthorNotFoundError &&
          !/FOREIGN KEY|SQLITE|constraint failed/i.test(err.message)
      );

      // Verify no project row was created
      const found = testDb
        .prepare('SELECT project_id FROM projects WHERE slug = ?')
        .get('unregistered-author-project-attempt');
      assert.strictEqual(found, undefined);
    });

    it('TC-TX-002: POST /api/admin/projects rejects authenticated user missing from database with friendly 401 and zero raw SQL leakage', async () => {
      const ghostToken = createSessionToken({
        userId: 'usr_admin_001',
        username: 'ghost_admin',
        email: 'ghost@balangodalions.org',
        fullName: 'Mock Ghost Admin',
        role: 'ADMIN',
        isActive: true,
      });

      const req = new Request('http://localhost:3000/api/admin/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ghostToken}`,
        },
        body: JSON.stringify({
          title: 'Mock Admin Draft Submission',
          slug: 'mock-admin-draft-submission',
          category: 'HEALTHCARE',
          summary: 'Valid form payload sent by a mock user missing from SQLite users table.',
          description: '<p>Should be rejected gracefully without SQL error leakage.</p>',
          eventDate: '2026-10-01',
          location: 'Balangoda',
          status: 'DRAFT',
        }),
      });

      const res = await adminProjectsPostRoute(req);
      assert.strictEqual(res.status, 401);

      const json = await res.json();
      assert.strictEqual(json.success, false);
      assert.match(json.error, /not registered/i);
      assert.doesNotMatch(JSON.stringify(json), /FOREIGN KEY|SQLITE|constraint failed/i);

      const orphan = testDb
        .prepare('SELECT project_id FROM projects WHERE slug = ?')
        .get('mock-admin-draft-submission');
      assert.strictEqual(orphan, undefined);
    });

    it('TC-TX-003: createProject rolls back projects and gallery rows atomically if metric insertion fails', () => {
      const beforeProjCount = testDb.prepare('SELECT COUNT(*) as c FROM projects').get().c;
      const beforeGalCount = testDb.prepare('SELECT COUNT(*) as c FROM project_gallery').get().c;
      const beforeMetCount = testDb
        .prepare('SELECT COUNT(*) as c FROM project_impact_metrics')
        .get().c;

      assert.throws(() =>
        createProject(
          {
            title: 'Atomic Rollback Create Test',
            slug: 'atomic-rollback-create-test',
            category: 'EDUCATION',
            summary: 'Testing full rollback when relational child insert fails.',
            description: '<p>Rollback test narrative.</p>',
            eventDate: '2026-10-05',
            location: 'Balangoda',
            photos: ['https://images.example.com/rollback-photo.jpg'],
            // Force a NOT NULL constraint failure on project_impact_metrics.label mid-transaction
            impactMetrics: [{ label: null, value: '100', prefix: null, suffix: null }],
          },
          adminUser.userId,
          testDb
        )
      );

      assert.strictEqual(
        testDb.prepare('SELECT COUNT(*) as c FROM projects').get().c,
        beforeProjCount
      );
      assert.strictEqual(
        testDb.prepare('SELECT COUNT(*) as c FROM project_gallery').get().c,
        beforeGalCount
      );
      assert.strictEqual(
        testDb.prepare('SELECT COUNT(*) as c FROM project_impact_metrics').get().c,
        beforeMetCount
      );
      assert.strictEqual(
        testDb
          .prepare('SELECT project_id FROM projects WHERE slug = ?')
          .get('atomic-rollback-create-test'),
        undefined
      );
    });

    it('TC-TX-004: updateProject rolls back project columns, gallery, and metrics atomically on failure', () => {
      const seeded = createProject(
        {
          title: 'Atomic Update Baseline Project',
          slug: 'atomic-update-baseline-project',
          category: 'ENVIRONMENT',
          summary: 'Original summary before failed update.',
          description: '<p>Original narrative.</p>',
          eventDate: '2026-10-10',
          location: 'Balangoda',
          photos: ['https://images.example.com/original-photo.jpg'],
          impactMetrics: [{ label: 'Trees Planted', value: '250', prefix: null, suffix: '+' }],
        },
        adminUser.userId,
        testDb
      );

      assert.throws(() =>
        updateProject(
          seeded.id,
          {
            title: 'Partially Mutated Title Should Roll Back',
            photos: ['https://images.example.com/new-photo.jpg'],
            // Force NOT NULL failure on impact metric label after UPDATE projects and DELETE gallery
            impactMetrics: [{ label: null, value: '999', prefix: null, suffix: null }],
          },
          testDb
        )
      );

      const afterFailedUpdate = getProjectById(seeded.id, testDb);
      assert.ok(afterFailedUpdate);
      assert.strictEqual(afterFailedUpdate.title, 'Atomic Update Baseline Project');
      assert.deepStrictEqual(afterFailedUpdate.photos, [
        'https://images.example.com/original-photo.jpg',
      ]);
      assert.strictEqual(afterFailedUpdate.impactMetrics?.length, 1);
      assert.strictEqual(afterFailedUpdate.impactMetrics[0].label, 'Trees Planted');
      assert.strictEqual(afterFailedUpdate.impactMetrics[0].value, '250');
    });

    it('TC-TX-005: API routes hide raw SQL errors in both development and production modes', async () => {
      const originalNodeEnv = process.env.NODE_ENV;
      setSharedRevocationStore(getRevocationStore());
      const brokenDb = createTestDatabase();
      // Drop projects table to trigger a raw SQLite error during query execution
      brokenDb.exec('DROP TABLE projects;');
      setProjectsDatabase(brokenDb);

      try {
        for (const envMode of ['development', 'production']) {
          process.env.NODE_ENV = envMode;
          const req = new Request('http://localhost:3000/api/admin/projects', {
            method: 'GET',
            headers: { Authorization: `Bearer ${adminToken}` },
          });
          const res = await adminProjectsGetRoute(req);
          assert.strictEqual(res.status, 500);

          const json = await res.json();
          assert.strictEqual(json.success, false);
          assert.strictEqual(json.details, undefined);
          assert.doesNotMatch(
            JSON.stringify(json),
            /SQLITE|no such table|SELECT|FROM|FOREIGN KEY|stack/i,
            `Must not leak raw SQL in NODE_ENV=${envMode}`
          );
        }
      } finally {
        process.env.NODE_ENV = originalNodeEnv;
        setSharedRevocationStore(null);
        setProjectsDatabase(testDb);
        brokenDb.close();
      }
    });

    it('TC-TX-006: Valid database-backed ADMIN creates Save as Draft project with DRAFT status', async () => {
      const req = new Request('http://localhost:3000/api/admin/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          title: 'DB Admin Save as Draft Project',
          slug: 'db-admin-save-as-draft-project',
          category: 'POVERTY_RELIEF',
          summary: 'Created by valid database-backed ADMIN using Save as Draft.',
          description: '<p>Draft project body from DB-backed admin.</p>',
          eventDate: '2026-11-01',
          location: 'Balangoda',
          status: 'DRAFT',
          impactMetrics: [{ label: 'Families Assisted', value: '75', prefix: null, suffix: null }],
        }),
      });

      const res = await adminProjectsPostRoute(req);
      assert.strictEqual(res.status, 201);

      const json = await res.json();
      assert.strictEqual(json.success, true);
      assert.strictEqual(json.data.status, 'DRAFT');
      assert.strictEqual(json.data.authorId, adminUser.userId);
      assert.strictEqual(json.data.publishedAt, null);

      const formSrc = fs.readFileSync(path.resolve('src/components/admin/ProjectForm.tsx'), 'utf8');
      assert.ok(
        formSrc.includes("handleSubmit('DRAFT')"),
        'Save as Draft button must explicitly pass DRAFT status'
      );
      assert.ok(
        formSrc.includes('getSafeClientErrorMessage'),
        'ProjectForm must sanitize unexpected server error responses'
      );
    });
  });

  /* =========================================================================
   * 9. Cover Image Local Preview, Fallback UX & coverAssetId Integration
   * ========================================================================= */
  describe('9. Cover Image Local Preview, Fallback UX & coverAssetId Integration', () => {
    const seededAssetId = 'ast-cover-cms-001';
    const seededAssetUrl =
      'https://res.cloudinary.com/lions-balangoda-staging/image/upload/f_auto,q_auto/lions-balangoda_projects/sample-cover.jpg';

    before(() => {
      testDb
        .prepare(
          `INSERT INTO media_assets (
            asset_id, public_id, secure_url, file_name, file_type, file_size_bytes, width, height, alt_text, uploaded_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          seededAssetId,
          'lions-balangoda_projects/sample-cover',
          seededAssetUrl,
          'sample-cover.jpg',
          'image/jpeg',
          245760,
          1200,
          800,
          'Sample cover',
          adminUser.userId
        );
    });

    it('TC-COVER-001: Existing CSP img-src allows blob: URLs for immediate local image preview', () => {
      const csp = buildContentSecurityPolicy();
      const imgSrcMatch = csp.match(/img-src\s+([^;]+)/i);
      assert.ok(imgSrcMatch, 'CSP must define img-src directive');
      assert.ok(imgSrcMatch[1].includes('blob:'), 'CSP img-src must permit blob: URLs');

      const nextConfigSrc = fs.readFileSync(path.resolve('next.config.ts'), 'utf8');
      assert.ok(nextConfigSrc.includes('blob:'), 'next.config.ts CSP img-src must permit blob:');
    });

    it('TC-COVER-002: ProjectForm implements blob URL lifecycle, fallback error UI, simulated upload notice, and coverAssetId state', () => {
      const formSrc = fs.readFileSync(path.resolve('src/components/admin/ProjectForm.tsx'), 'utf8');

      assert.ok(
        formSrc.includes('URL.createObjectURL(file)'),
        'Must create immediate blob preview'
      );
      assert.ok(formSrc.includes('URL.revokeObjectURL('), 'Must revoke blob URLs to prevent leaks');
      assert.ok(formSrc.includes('useEffect('), 'Must revoke blob preview on component unmount');
      assert.ok(
        formSrc.includes('cover-preview-fallback'),
        'Must render user-friendly fallback if preview URL fails to load'
      );
      assert.ok(
        formSrc.includes('onError={() => setPreviewLoadError(true)}'),
        'Preview img must capture load failures'
      );
      assert.ok(
        formSrc.includes('simulated-upload-notice'),
        'Must clearly warn when upload uses simulated staging adapter'
      );
      assert.ok(formSrc.includes('coverAssetId'), 'Must track and submit coverAssetId');
      assert.ok(
        formSrc.includes('handleRemoveCoverImage'),
        'Must provide unified remove cover handler clearing URL, asset ID, and blob preview'
      );
    });

    it('TC-COVER-003: POST /api/admin/projects persists valid coverAssetId and returns it on project lookup', async () => {
      assert.strictEqual(verifyMediaAssetExists(seededAssetId, testDb), true);

      const req = new Request('http://localhost:3000/api/admin/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          title: 'Project With Verified Cover Asset',
          slug: 'project-with-verified-cover-asset',
          category: 'HEALTHCARE',
          summary: 'Verifies relational coverAssetId linking to media_assets.',
          description: '<p>Relational media asset integration test.</p>',
          eventDate: '2026-12-01',
          location: 'Balangoda',
          status: 'DRAFT',
          coverImageUrl: seededAssetUrl,
          coverAssetId: seededAssetId,
        }),
      });

      const res = await adminProjectsPostRoute(req);
      assert.strictEqual(res.status, 201);

      const json = await res.json();
      assert.strictEqual(json.success, true);
      assert.strictEqual(json.data.coverImageUrl, seededAssetUrl);
      assert.strictEqual(json.data.coverAssetId, seededAssetId);

      const dbRow = testDb
        .prepare('SELECT cover_image_url, cover_asset_id FROM projects WHERE project_id = ?')
        .get(json.data.id);
      assert.strictEqual(dbRow.cover_image_url, seededAssetUrl);
      assert.strictEqual(dbRow.cover_asset_id, seededAssetId);
    });

    it('TC-COVER-004: Missing media asset returns 400 validation error and never masquerades as missing author account', async () => {
      assert.strictEqual(verifyMediaAssetExists('ast-missing-999', testDb), false);

      assert.throws(
        () =>
          createProject(
            {
              title: 'Invalid Media Asset Reference Test',
              slug: 'invalid-media-asset-ref-test',
              category: 'EDUCATION',
              summary:
                'Should throw ProjectMediaAssetNotFoundError, not ProjectAuthorNotFoundError.',
              description: '<p>Asset FK verification.</p>',
              eventDate: '2026-12-01',
              location: 'Balangoda',
              coverImageUrl: seededAssetUrl,
              coverAssetId: 'ast-missing-999',
            },
            adminUser.userId,
            testDb
          ),
        (err) =>
          err instanceof ProjectMediaAssetNotFoundError &&
          !(err instanceof ProjectAuthorNotFoundError)
      );

      const req = new Request('http://localhost:3000/api/admin/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          title: 'API Invalid Media Asset Reference',
          slug: 'api-invalid-media-asset-ref',
          category: 'EDUCATION',
          summary: 'API must reject non-existent coverAssetId with 400 validation error.',
          description: '<p>Missing media asset test.</p>',
          eventDate: '2026-12-01',
          location: 'Balangoda',
          coverImageUrl: seededAssetUrl,
          coverAssetId: 'ast-missing-999',
        }),
      });

      const res = await adminProjectsPostRoute(req);
      assert.strictEqual(res.status, 400);

      const json = await res.json();
      assert.strictEqual(json.success, false);
      assert.ok(json.errors?.coverAssetId);
      assert.doesNotMatch(json.errors.coverAssetId, /author|account|not registered|FOREIGN KEY/i);
    });

    it('TC-COVER-005 & TC-COVER-006: Unrelated updates preserve cover image & asset; removing cover clears both cleanly', async () => {
      const target = getProjectById(
        testDb
          .prepare('SELECT project_id FROM projects WHERE slug = ?')
          .get('project-with-verified-cover-asset').project_id,
        testDb
      );
      assert.ok(target);
      assert.strictEqual(target.coverAssetId, seededAssetId);

      // 1. Update unrelated field (title only) -> coverImageUrl and coverAssetId must stay intact
      const reqUnrelated = new Request(`http://localhost:3000/api/admin/projects/${target.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          title: 'Project With Verified Cover Asset (Edited Title)',
        }),
      });
      const resUnrelated = await adminProjectUpdateRoute(reqUnrelated, {
        params: Promise.resolve({ id: target.id }),
      });
      assert.strictEqual(resUnrelated.status, 200);
      const jsonUnrelated = await resUnrelated.json();
      assert.strictEqual(jsonUnrelated.data.coverImageUrl, seededAssetUrl);
      assert.strictEqual(jsonUnrelated.data.coverAssetId, seededAssetId);

      // 2. Reject invalid coverAssetId on update cleanly with 400
      const reqBadAsset = new Request(`http://localhost:3000/api/admin/projects/${target.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          coverAssetId: 'ast-missing-on-edit',
        }),
      });
      const resBadAsset = await adminProjectUpdateRoute(reqBadAsset, {
        params: Promise.resolve({ id: target.id }),
      });
      assert.strictEqual(resBadAsset.status, 400);
      const jsonBadAsset = await resBadAsset.json();
      assert.ok(jsonBadAsset.errors?.coverAssetId);

      // 3. Remove cover image (coverImageUrl: null) -> clears both cover_image_url and cover_asset_id
      const reqClear = new Request(`http://localhost:3000/api/admin/projects/${target.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          coverImageUrl: null,
        }),
      });
      const resClear = await adminProjectUpdateRoute(reqClear, {
        params: Promise.resolve({ id: target.id }),
      });
      assert.strictEqual(resClear.status, 200);
      const jsonClear = await resClear.json();
      assert.strictEqual(jsonClear.data.coverImageUrl, null);
      assert.strictEqual(jsonClear.data.coverAssetId, null);

      const clearedRow = testDb
        .prepare('SELECT cover_image_url, cover_asset_id FROM projects WHERE project_id = ?')
        .get(target.id);
      assert.strictEqual(clearedRow.cover_image_url, null);
      assert.strictEqual(clearedRow.cover_asset_id, null);
    });
  });
});
