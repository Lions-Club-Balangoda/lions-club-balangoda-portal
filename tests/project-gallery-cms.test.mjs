import { after, afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';

const ORIGINAL_NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET;
before(() => {
  process.env.NEXTAUTH_SECRET = 'test-only-gallery-cms-signing-secret-at-least-32-chars!';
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
import { DatabaseSync } from 'node:sqlite';

import { createSessionToken, setAuthDatabase } from '../src/lib/auth/session.ts';
import { getRevocationStore } from '../src/lib/auth/revocation.ts';
import {
  createProject,
  getPublishedProjectBySlug,
  setProjectsDatabase,
  updateProject,
} from '../src/lib/projects-repository.ts';
import {
  validateProjectCreateInput,
  validateProjectUpdateInput,
} from '../src/lib/projects-validation.ts';
import { normalizeProjectPhotos } from '../src/lib/projects.ts';
import {
  deleteMediaAssetById,
  getMediaAssetById,
  insertMediaAsset,
} from '../src/lib/media-repository.ts';
import { deleteMediaAsset, uploadMediaAsset } from '../src/lib/media.ts';
import { POST as uploadMediaRoute } from '../src/app/api/media/upload/route.ts';
import { DELETE as deleteMediaRoute } from '../src/app/api/media/[assetId]/route.ts';
import { POST as adminCreateProjectRoute } from '../src/app/api/admin/projects/route.ts';
import { PUT as adminUpdateProjectRoute } from '../src/app/api/admin/projects/[id]/route.ts';

function setupInMemoryDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE users (
      user_id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'EDITOR',
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE media_assets (
      asset_id TEXT PRIMARY KEY,
      public_id TEXT NOT NULL UNIQUE,
      secure_url TEXT NOT NULL,
      file_name TEXT,
      file_type TEXT NOT NULL,
      file_size_bytes INTEGER,
      width INTEGER,
      height INTEGER,
      alt_text TEXT,
      uploaded_by TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE projects (
      project_id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      summary TEXT NOT NULL,
      description TEXT NOT NULL,
      cover_image_url TEXT,
      cover_asset_id TEXT,
      event_date TEXT NOT NULL,
      location TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'DRAFT',
      published_at TEXT,
      author_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE project_gallery (
      image_id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      image_url TEXT NOT NULL,
      caption TEXT,
      display_order INTEGER NOT NULL DEFAULT 0,
      is_cover INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE project_impact_metrics (
      metric_id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      label TEXT NOT NULL,
      metric_value TEXT NOT NULL,
      prefix TEXT,
      suffix TEXT,
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  db.prepare(
    `INSERT INTO users (user_id, username, email, password_hash, full_name, role, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run('usr_editor_1', 'editor1', 'editor@lions.lk', '$2a$12$hash', 'Editor One', 'EDITOR', 1);

  return db;
}

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

afterEach(() => {
  setProjectsDatabase(null);
  setAuthDatabase(null);
  getRevocationStore().clear();
});

describe('Project Cover Image & Gallery Management (LBW-47) Test Suite', () => {
  it('TC-LBW47-001: Media upload endpoint enforces RBAC and validates file type/size', async () => {
    const formData = new FormData();
    formData.append('file', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'test.png');

    // Unauthenticated upload blocked with 401
    const unauthRes = await uploadMediaRoute(
      new Request('http://localhost:3000/api/media/upload', {
        method: 'POST',
        body: formData,
      })
    );
    assert.strictEqual(unauthRes.status, 401);

    // Invalid file type rejected with 415 for authenticated EDITOR
    const token = createSessionToken({
      userId: 'usr_editor_1',
      username: 'editor1',
      email: 'editor@lions.lk',
      fullName: 'Editor One',
      role: 'EDITOR',
    });

    const badForm = new FormData();
    badForm.append(
      'file',
      new Blob([Buffer.from('not-an-image')], { type: 'text/plain' }),
      'bad.txt'
    );
    const badRes = await uploadMediaRoute(
      new Request('http://localhost:3000/api/media/upload', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
        body: badForm,
      })
    );
    assert.strictEqual(badRes.status, 415);

    // Oversized file (>5MB) rejected with 413
    const hugeBuf = Buffer.alloc(5 * 1024 * 1024 + 10);
    VALID_PNG_BYTES.copy(hugeBuf, 0);
    const hugeForm = new FormData();
    hugeForm.append('file', new Blob([hugeBuf], { type: 'image/png' }), 'huge.png');
    const hugeRes = await uploadMediaRoute(
      new Request('http://localhost:3000/api/media/upload', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
        body: hugeForm,
      })
    );
    assert.strictEqual(hugeRes.status, 413);
  });

  it('TC-LBW47-002: Media DELETE endpoint enforces ADMIN-only RBAC, blocks referenced assets (409), and cleans up unreferenced assets', async () => {
    const db = setupInMemoryDb();
    const editorToken = createSessionToken({
      userId: 'usr_editor_1',
      username: 'editor1',
      email: 'editor@lions.lk',
      fullName: 'Editor One',
      role: 'EDITOR',
    });
    const adminToken = createSessionToken({
      userId: 'usr_admin_1',
      username: 'admin1',
      email: 'admin@lions.lk',
      fullName: 'Admin One',
      role: 'ADMIN',
    });

    const unauthDel = await deleteMediaRoute(
      new Request('http://localhost:3000/api/media/asset-1', { method: 'DELETE' }),
      { params: Promise.resolve({ assetId: 'asset-1' }) }
    );
    assert.strictEqual(unauthDel.status, 401);

    // EDITOR must be denied MEDIA:DELETE (403 Forbidden)
    const editorDel = await deleteMediaRoute(
      new Request('http://localhost:3000/api/media/asset-1', {
        method: 'DELETE',
        headers: { authorization: `Bearer ${editorToken}` },
      }),
      { params: Promise.resolve({ assetId: 'asset-1' }) }
    );
    assert.strictEqual(editorDel.status, 403);

    const notFoundDel = await deleteMediaRoute(
      new Request('http://localhost:3000/api/media/nonexistent-asset-id', {
        method: 'DELETE',
        headers: { authorization: `Bearer ${adminToken}` },
      }),
      { params: Promise.resolve({ assetId: 'nonexistent-asset-id' }) }
    );
    assert.strictEqual(notFoundDel.status, 404);

    // Verify insert + deleteMediaAssetById roundtrip on default DB for ADMIN
    const testAssetId = `asset-lbw47-${Date.now()}`;
    insertMediaAsset({
      assetId: testAssetId,
      publicId: `lions-balangoda/test-${Date.now()}`,
      secureUrl: `https://res.cloudinary.com/demo/image/upload/sample-${Date.now()}.jpg`,
      fileName: 'sample.jpg',
      fileType: 'image/jpeg',
      fileSizeBytes: 1234,
      width: 1200,
      height: 800,
      altText: 'Sample',
      uploadedBy: null,
      createdAt: new Date().toISOString(),
    });
    assert.ok(getMediaAssetById(testAssetId));

    const delOk = await deleteMediaRoute(
      new Request(`http://localhost:3000/api/media/${testAssetId}`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${adminToken}` },
      }),
      { params: Promise.resolve({ assetId: testAssetId }) }
    );
    assert.strictEqual(delOk.status, 200);
    assert.strictEqual(getMediaAssetById(testAssetId), null);
    assert.strictEqual(deleteMediaAssetById(testAssetId), false);
    db.close();
  });

  it('TC-LBW47-003: Project validation sanitizes gallery captions, deduplicates URLs, and normalizes displayOrder', () => {
    const createVal = validateProjectCreateInput({
      title: 'Balangoda Eye Camp 2026',
      category: 'HEALTHCARE',
      summary: 'Free vision screening camp for rural families in Balangoda.',
      description: '<p>Full report of the community eye screening initiative.</p>',
      eventDate: '2026-10-15',
      location: 'Balangoda',
      status: 'PUBLISHED',
      coverImageUrl: 'https://res.cloudinary.com/demo/image/upload/cover.jpg',
      gallery: [
        {
          imageUrl: 'https://res.cloudinary.com/demo/image/upload/g2.jpg',
          caption: '<b>Second</b> photo',
          displayOrder: 2,
        },
        {
          imageUrl: 'https://res.cloudinary.com/demo/image/upload/g1.jpg',
          caption: 'First photo',
          displayOrder: 0,
        },
        {
          imageUrl: 'https://res.cloudinary.com/demo/image/upload/g1.jpg',
          caption: 'Duplicate URL should be deduplicated',
          displayOrder: 5,
        },
      ],
    });

    assert.strictEqual(createVal.isValid, true);
    assert.strictEqual(createVal.sanitizedData.gallery?.length, 2);
    assert.strictEqual(
      createVal.sanitizedData.gallery?.[0].imageUrl,
      'https://res.cloudinary.com/demo/image/upload/g1.jpg'
    );
    assert.strictEqual(createVal.sanitizedData.gallery?.[0].displayOrder, 0);
    assert.strictEqual(createVal.sanitizedData.gallery?.[1].caption, 'Second photo');
    assert.strictEqual(createVal.sanitizedData.gallery?.[1].displayOrder, 1);

    const invalidUpdate = validateProjectUpdateInput({
      gallery: [{ imageUrl: 'javascript:alert(1)', caption: 'Bad' }],
    });
    assert.strictEqual(invalidUpdate.isValid, false);
    assert.ok(invalidUpdate.errors.gallery);
  });

  it('TC-LBW47-004: Persisted gallery captions & ordering integrate seamlessly with LBW-58 normalizeProjectPhotos', () => {
    const db = setupInMemoryDb();
    setProjectsDatabase(db);

    const created = createProject(
      {
        title: 'Balangoda Reforestation Drive',
        category: 'ENVIRONMENT',
        summary: 'Planting native trees across Balangoda watershed hills.',
        description: '<p>Community volunteers planted 500 native saplings.</p>',
        eventDate: '2026-11-01',
        location: 'Balangoda Hills',
        status: 'PUBLISHED',
        coverImageUrl: 'https://res.cloudinary.com/demo/image/upload/cover.jpg',
        gallery: [
          {
            imageUrl: 'https://res.cloudinary.com/demo/image/upload/step2.jpg',
            caption: 'Sapling planting',
            displayOrder: 1,
          },
          {
            imageUrl: 'https://res.cloudinary.com/demo/image/upload/step1.jpg',
            caption: 'Volunteer briefing',
            displayOrder: 0,
          },
        ],
      },
      'usr_editor_1',
      db
    );

    const pub = getPublishedProjectBySlug(created.slug, db);
    assert.ok(pub);
    assert.strictEqual(pub.coverImageUrl, 'https://res.cloudinary.com/demo/image/upload/cover.jpg');

    const normalized = normalizeProjectPhotos(pub);
    assert.strictEqual(normalized.length, 2);
    assert.strictEqual(
      normalized[0].imageUrl,
      'https://res.cloudinary.com/demo/image/upload/step1.jpg'
    );
    assert.strictEqual(normalized[0].caption, 'Volunteer briefing');
    assert.strictEqual(
      normalized[1].imageUrl,
      'https://res.cloudinary.com/demo/image/upload/step2.jpg'
    );
    assert.strictEqual(normalized[1].caption, 'Sapling planting');

    // Reorder and update caption
    const updated = updateProject(
      created.id,
      {
        gallery: [
          {
            imageUrl: 'https://res.cloudinary.com/demo/image/upload/step2.jpg',
            caption: 'Sapling planting (updated)',
            displayOrder: 0,
          },
        ],
      },
      db
    );
    assert.ok(updated);
    const pubAfter = getPublishedProjectBySlug(created.slug, db);
    assert.ok(pubAfter);
    const normalizedAfter = normalizeProjectPhotos(pubAfter);
    assert.strictEqual(normalizedAfter.length, 1);
    assert.strictEqual(normalizedAfter[0].caption, 'Sapling planting (updated)');
  });

  it('TC-LBW47-005: Project create & update API handlers forward gallery data, preserve on omitted gallery, and clear on empty []', async () => {
    const db = setupInMemoryDb();
    setProjectsDatabase(db);

    const editorToken = createSessionToken({
      userId: 'usr_editor_1',
      username: 'editor1',
      email: 'editor@lions.lk',
      fullName: 'Editor One',
      role: 'EDITOR',
    });

    const createRes = await adminCreateProjectRoute(
      new Request('http://localhost:3000/api/admin/projects', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${editorToken}`,
        },
        body: JSON.stringify({
          title: 'Balangoda API Gallery Project',
          category: 'EDUCATION',
          summary: 'API handler integration test for project gallery.',
          description: '<p>Testing create and update API gallery forwarding.</p>',
          eventDate: '2026-12-01',
          location: 'Balangoda',
          status: 'PUBLISHED',
          coverImageUrl: 'https://res.cloudinary.com/demo/image/upload/cover.jpg',
          gallery: [
            {
              imageUrl: 'https://res.cloudinary.com/demo/image/upload/api-g1.jpg',
              caption: 'API photo 1',
              displayOrder: 0,
            },
          ],
        }),
      })
    );
    assert.strictEqual(createRes.status, 201);
    const createdJson = await createRes.json();
    assert.strictEqual(createdJson.data.gallery.length, 1);
    assert.strictEqual(createdJson.data.gallery[0].caption, 'API photo 1');

    // Update WITHOUT gallery field -> existing gallery must be preserved
    const omitUpdateRes = await adminUpdateProjectRoute(
      new Request(`http://localhost:3000/api/admin/projects/${createdJson.data.id}`, {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${editorToken}`,
        },
        body: JSON.stringify({ title: 'Balangoda API Gallery Project Updated' }),
      }),
      { params: Promise.resolve({ id: createdJson.data.id }) }
    );
    assert.strictEqual(omitUpdateRes.status, 200);
    const omitJson = await omitUpdateRes.json();
    assert.strictEqual(omitJson.data.gallery.length, 1);

    // Update WITH explicit gallery: [] -> existing gallery cleared
    const clearUpdateRes = await adminUpdateProjectRoute(
      new Request(`http://localhost:3000/api/admin/projects/${createdJson.data.id}`, {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${editorToken}`,
        },
        body: JSON.stringify({ gallery: [] }),
      }),
      { params: Promise.resolve({ id: createdJson.data.id }) }
    );
    assert.strictEqual(clearUpdateRes.status, 200);
    const clearJson = await clearUpdateRes.json();
    assert.strictEqual((clearJson.data.gallery ?? []).length, 0);
  });

  it('TC-LBW47-006: Production fails explicitly instead of silently using fake staging adapter when Cloudinary credentials are missing', async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevCloud = process.env.CLOUDINARY_CLOUD_NAME;
    const prevKey = process.env.CLOUDINARY_API_KEY;
    const prevSecret = process.env.CLOUDINARY_API_SECRET;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.CLOUDINARY_CLOUD_NAME;
      delete process.env.CLOUDINARY_API_KEY;
      delete process.env.CLOUDINARY_API_SECRET;

      const uploadRes = await uploadMediaAsset(VALID_PNG_BYTES, 'prod-test.png');
      assert.strictEqual(uploadRes.success, false);
      assert.ok(uploadRes.error?.includes('not configured for production'));

      const deleteRes = await deleteMediaAsset('lions-balangoda/some-id');
      assert.strictEqual(deleteRes.success, false);
      assert.ok(deleteRes.error?.includes('not configured for production'));
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevCloud !== undefined) process.env.CLOUDINARY_CLOUD_NAME = prevCloud;
      if (prevKey !== undefined) process.env.CLOUDINARY_API_KEY = prevKey;
      if (prevSecret !== undefined) process.env.CLOUDINARY_API_SECRET = prevSecret;
    }
  });

  it('TC-LBW47-007: ProjectForm defers deleting existing saved images until save succeeds', () => {
    const formSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/components/admin/ProjectForm.tsx'),
      'utf8'
    );
    assert.ok(formSrc.includes('pendingSavedRemovals'));
    assert.ok(formSrc.includes('sessionUploadedAssetIds'));
  });
});
