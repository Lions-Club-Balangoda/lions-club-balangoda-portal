import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NEXTAUTH_SECRET =
  process.env.NEXTAUTH_SECRET || 'test-secret-key-for-lbw-62-submissions-32chars!';

import { createSessionToken, SESSION_COOKIE_NAME } from '../src/lib/auth/session.ts';
import {
  PATCH as patchVolunteer,
  DELETE as deleteVolunteer,
} from '../src/app/api/admin/submissions/volunteers/[id]/route.ts';
import {
  PATCH as patchInquiry,
  DELETE as deleteInquiry,
} from '../src/app/api/admin/submissions/inquiries/[id]/route.ts';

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

test('LBW-62: Submissions & Inquiries Management RBAC & Validation', async (t) => {
  await t.test(
    'AC4: Unauthenticated calls to volunteer and inquiry [id] routes return 401',
    async () => {
      const vPatch = await patchVolunteer(
        makeAuthRequest('http://localhost/api/admin/submissions/volunteers/v1', 'PATCH', null, {
          status: 'IN_PROGRESS',
        }),
        { params: Promise.resolve({ id: 'v1' }) }
      );
      assert.equal(vPatch.status, 401);

      const iDel = await deleteInquiry(
        makeAuthRequest('http://localhost/api/admin/submissions/inquiries/i1', 'DELETE', null),
        { params: Promise.resolve({ id: 'i1' }) }
      );
      assert.equal(iDel.status, 401);
    }
  );

  await t.test(
    'AC3 & AC4: EDITOR cannot delete submissions or access inquiries (403)',
    async () => {
      const vDelEditor = await deleteVolunteer(
        makeAuthRequest('http://localhost/api/admin/submissions/volunteers/v1', 'DELETE', 'EDITOR'),
        { params: Promise.resolve({ id: 'v1' }) }
      );
      assert.equal(vDelEditor.status, 403);

      const iPatchEditor = await patchInquiry(
        makeAuthRequest('http://localhost/api/admin/submissions/inquiries/i1', 'PATCH', 'EDITOR', {
          status: 'RESOLVED',
        }),
        { params: Promise.resolve({ id: 'i1' }) }
      );
      assert.equal(iPatchEditor.status, 403);
    }
  );

  await t.test('AC2: Invalid status is rejected with 400', async () => {
    const res = await patchVolunteer(
      makeAuthRequest('http://localhost/api/admin/submissions/volunteers/v1', 'PATCH', 'ADMIN', {
        status: 'INVALID_STATUS',
      }),
      { params: Promise.resolve({ id: 'v1' }) }
    );
    assert.equal(res.status, 400);
  });
});
