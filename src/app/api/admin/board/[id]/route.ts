import { NextResponse, type NextRequest } from 'next/server.js';
import { authorizeRequest } from '../../../../../lib/auth/session.ts';
import {
  getBoardMemberById,
  updateBoardMember,
  deleteBoardMember,
  type UpdateBoardMemberInput,
} from '../../../../../lib/board-repository.ts';
import { validateBoardMemberUpdateInput } from '../../../../../lib/board-validation.ts';
import { createSafeErrorResponse } from '../../../../../lib/security/safe-error.ts';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * CMS Admin Route: GET /api/admin/board/[id]
 */
export async function GET(request: Request | NextRequest, context: RouteContext) {
  const auth = authorizeRequest(request, ['ADMIN', 'EDITOR']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const { id } = await context.params;
    const member = getBoardMemberById(id);

    if (!member) {
      return NextResponse.json(
        { success: false, error: 'Board member not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: member }, { status: 200 });
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to retrieve board member record.',
      trackingPrefix: 'API /api/admin/board/[id] GET',
    });
  }
}

/**
 * CMS Admin Route: PUT/PATCH /api/admin/board/[id]
 */
export async function PUT(request: Request | NextRequest, context: RouteContext) {
  const auth = authorizeRequest(request, ['ADMIN', 'EDITOR']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const { id } = await context.params;
    const rawBody = await request.json().catch(() => ({}));
    const validation = validateBoardMemberUpdateInput(rawBody);

    if (!validation.isValid) {
      return NextResponse.json(
        {
          success: false,
          error: 'Validation failed. Please correct the highlighted errors.',
          errors: validation.errors,
        },
        { status: 400 }
      );
    }

    const updated = updateBoardMember(
      id,
      validation.sanitizedData as unknown as UpdateBoardMemberInput
    );

    if (!updated) {
      return NextResponse.json(
        { success: false, error: 'Board member not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, data: updated, message: 'Board member updated successfully.' },
      { status: 200 }
    );
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to update board member record.',
      trackingPrefix: 'API /api/admin/board/[id] PUT',
    });
  }
}

export { PUT as PATCH };

/**
 * CMS Admin Route: DELETE /api/admin/board/[id]
 * Strictly restricted to ADMIN role. EDITORS receive 403 Forbidden.
 */
export async function DELETE(request: Request | NextRequest, context: RouteContext) {
  const auth = authorizeRequest(request, ['ADMIN']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const { id } = await context.params;
    const deleted = deleteBoardMember(id);

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: 'Board member not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, message: 'Board member deleted successfully.' },
      { status: 200 }
    );
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to delete board member record.',
      trackingPrefix: 'API /api/admin/board/[id] DELETE',
    });
  }
}
