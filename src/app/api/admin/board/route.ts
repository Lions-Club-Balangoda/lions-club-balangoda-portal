import { NextResponse, type NextRequest } from 'next/server.js';
import { authorizeRequest } from '../../../../lib/auth/session.ts';
import {
  getAllBoardMembersForAdmin,
  getAllBoardTermsForAdmin,
  createBoardMember,
  type CreateBoardMemberInput,
} from '../../../../lib/board-repository.ts';
import { validateBoardMemberCreateInput } from '../../../../lib/board-validation.ts';
import { createSafeErrorResponse } from '../../../../lib/security/safe-error.ts';

/**
 * CMS Admin Route: GET /api/admin/board
 * Lists all executive board members and available Lionistic terms for authenticated officers.
 */
export async function GET(request: Request | NextRequest) {
  const auth = authorizeRequest(request, ['ADMIN', 'EDITOR']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const members = getAllBoardMembersForAdmin();
    const terms = getAllBoardTermsForAdmin();

    return NextResponse.json(
      {
        success: true,
        data: members,
        terms,
        count: members.length,
      },
      { status: 200 }
    );
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to retrieve board member records.',
      trackingPrefix: 'API /api/admin/board GET',
    });
  }
}

/**
 * CMS Admin Route: POST /api/admin/board
 * Creates a new executive board member record. Requires ADMIN or EDITOR role.
 */
export async function POST(request: Request | NextRequest) {
  const auth = authorizeRequest(request, ['ADMIN', 'EDITOR']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const rawBody = await request.json().catch(() => ({}));
    const validation = validateBoardMemberCreateInput(rawBody);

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

    const created = createBoardMember(
      validation.sanitizedData as unknown as CreateBoardMemberInput
    );

    return NextResponse.json(
      {
        success: true,
        data: created,
        message: 'Board member added successfully.',
      },
      { status: 201 }
    );
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to create board member record.',
      trackingPrefix: 'API /api/admin/board POST',
    });
  }
}
