import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionToken, SESSION_COOKIE_NAME } from '../src/lib/auth/session.ts';
import { GET as listBoard, POST as createBoard } from '../src/app/api/admin/board/route.ts';
import {
  GET as getBoardMember,
  PUT as updateBoardMemberRoute,
  DELETE as deleteBoardMemberRoute,
} from '../src/app/api/admin/board/[id]/route.ts';
import {
  validateBoardMemberCreateInput,
  validateBoardMemberUpdateInput,
} from '../src/lib/board-validation.ts';
import { getAllActiveBoardMembers, getBoardDirectoryData } from '../src/lib/board-repository.ts';

function makeAuthRequest(url, method, role, body) {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (role) {
    const token = createSessionToken({
      userId: role === 'ADMIN' ? 'usr_admin_1' : 'usr_editor_1',
      username: role.toLowerCase(),
      email: `${role.toLowerCase()}@lionsbalangoda.org`,
      fullName: `Test ${role}`,
      role,
    });
    headers.set('Cookie', `${SESSION_COOKIE_NAME}=${token}`);
  }
  return new Request(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

test('Board CMS API & Validation Suite', async (t) => {
  let createdMemberId = null;

  await t.test('AC5: Unauthenticated calls are rejected with 401', async () => {
    const getRes = await listBoard(
      makeAuthRequest('http://localhost/api/admin/board', 'GET', null)
    );
    assert.equal(getRes.status, 401);

    const postRes = await createBoard(
      makeAuthRequest('http://localhost/api/admin/board', 'POST', null, {
        fullName: 'Test User',
        designation: 'President',
        termId: '2025-2026',
      })
    );
    assert.equal(postRes.status, 401);

    const delRes = await deleteBoardMemberRoute(
      makeAuthRequest('http://localhost/api/admin/board/mem_1', 'DELETE', null),
      { params: Promise.resolve({ id: 'mem_1' }) }
    );
    assert.equal(delRes.status, 401);
  });

  await t.test('AC2: Server-side validation rejects invalid inputs and sanitizes XSS', () => {
    const invalid = validateBoardMemberCreateInput({
      fullName: 'A',
      designation: '',
      termId: '2025-2027',
      displayOrder: -1,
      profileImageUrl: 'ftp://invalid.com/photo.jpg',
    });
    assert.equal(invalid.isValid, false);
    assert.ok(invalid.errors.fullName);
    assert.ok(invalid.errors.designation);
    assert.ok(invalid.errors.termId);
    assert.ok(invalid.errors.displayOrder);
    assert.ok(invalid.errors.profileImageUrl);

    const xss = validateBoardMemberCreateInput({
      fullName: 'Lion <script>alert(1)</script>Kamal Perera',
      designation: 'Secretary',
      termId: '2025-2026',
      bio: '<script>evil()</script>Dedicated Lion leader.',
      displayOrder: 2,
    });
    assert.equal(xss.isValid, true);
    assert.equal(xss.sanitizedData.fullName, 'Lion Kamal Perera');
    assert.equal(xss.sanitizedData.bio, 'Dedicated Lion leader.');

    const updateInvalid = validateBoardMemberUpdateInput({
      contactEmail: 'not-an-email',
    });
    assert.equal(updateInvalid.isValid, false);
    assert.ok(updateInvalid.errors.contactEmail);
  });

  await t.test(
    'AC1 & AC3 & AC4: Authorised user can add member, appears on public board without exposing email',
    async () => {
      const res = await createBoard(
        makeAuthRequest('http://localhost/api/admin/board', 'POST', 'EDITOR', {
          fullName: 'Ahnaf Test Officer',
          designation: 'Club Treasurer',
          termId: '2026-2027',
          lionTitle: 'Lion',
          bio: 'Serving the community.',
          profileImageUrl: '/uploads/board-test.jpg',
          contactEmail: 'private-officer@lionsbalangoda.org',
          displayOrder: 3,
          status: 'ACTIVE',
        })
      );
      assert.equal(res.status, 201);
      const json = await res.json();
      assert.equal(json.success, true);
      assert.ok(json.data.memberId);
      createdMemberId = json.data.memberId;

      // Appears in public active members & year filter
      const publicMembers = getAllActiveBoardMembers();
      const found = publicMembers.find((m) => m.memberId === createdMemberId);
      assert.ok(found, 'Created member should appear in getAllActiveBoardMembers');
      assert.equal(found.contactEmail, null, 'contactEmail must not be exposed publicly');

      const directory = getBoardDirectoryData('2026-2027');
      assert.equal(directory.selectedTerm?.termId, '2026-2027');
      assert.ok(directory.members.some((m) => m.memberId === createdMemberId));
    }
  );

  await t.test('AC1: Authorised user can edit member', async () => {
    assert.ok(createdMemberId);
    const getRes = await getBoardMember(
      makeAuthRequest(`http://localhost/api/admin/board/${createdMemberId}`, 'GET', 'EDITOR'),
      { params: Promise.resolve({ id: createdMemberId }) }
    );
    assert.equal(getRes.status, 200);

    const putRes = await updateBoardMemberRoute(
      makeAuthRequest(`http://localhost/api/admin/board/${createdMemberId}`, 'PUT', 'EDITOR', {
        designation: 'First Vice President',
        displayOrder: 1,
      }),
      { params: Promise.resolve({ id: createdMemberId }) }
    );
    assert.equal(putRes.status, 200);
    const json = await putRes.json();
    assert.equal(json.data.designation, 'First Vice President');
    assert.equal(json.data.displayOrder, 1);
  });

  await t.test('AC5: EDITOR cannot delete (403), ADMIN can delete (200)', async () => {
    assert.ok(createdMemberId);
    const editorDel = await deleteBoardMemberRoute(
      makeAuthRequest(`http://localhost/api/admin/board/${createdMemberId}`, 'DELETE', 'EDITOR'),
      { params: Promise.resolve({ id: createdMemberId }) }
    );
    assert.equal(editorDel.status, 403);

    const adminDel = await deleteBoardMemberRoute(
      makeAuthRequest(`http://localhost/api/admin/board/${createdMemberId}`, 'DELETE', 'ADMIN'),
      { params: Promise.resolve({ id: createdMemberId }) }
    );
    assert.equal(adminDel.status, 200);

    const publicMembers = getAllActiveBoardMembers();
    assert.equal(
      publicMembers.some((m) => m.memberId === createdMemberId),
      false,
      'Deleted member should no longer appear publicly'
    );
  });
});
