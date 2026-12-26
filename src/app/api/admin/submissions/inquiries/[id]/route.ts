import { NextResponse, type NextRequest } from 'next/server.js';
import { authorizeRequest } from '../../../../../../lib/auth/session.ts';
import {
  getGeneralInquiryById,
  updateGeneralInquiry,
  deleteGeneralInquiry,
} from '../../../../../../lib/inquiries-repository.ts';
import { createSafeErrorResponse } from '../../../../../../lib/security/safe-error.ts';
import { INQUIRY_STATUSES, type InquiryStatus } from '../../../../../../types/inquiry.ts';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request | NextRequest, context: RouteContext) {
  const auth = authorizeRequest(request, ['ADMIN']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const { id } = await context.params;
    const record = getGeneralInquiryById(id);
    if (!record) {
      return NextResponse.json(
        { success: false, error: 'Inquiry submission not found.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ success: true, data: record }, { status: 200 });
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to retrieve inquiry submission.',
      trackingPrefix: 'API /api/admin/submissions/inquiries/[id] GET',
    });
  }
}

export async function PATCH(request: Request | NextRequest, context: RouteContext) {
  const auth = authorizeRequest(request, ['ADMIN']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const updates: { status?: InquiryStatus; internalNotes?: string | null } = {};
    if (body.status !== undefined) {
      const normalized = String(body.status).trim().toUpperCase();
      if (!INQUIRY_STATUSES.includes(normalized as InquiryStatus)) {
        return NextResponse.json(
          {
            success: false,
            error: `Invalid status. Allowed values: ${INQUIRY_STATUSES.join(', ')}.`,
          },
          { status: 400 }
        );
      }
      updates.status = normalized as InquiryStatus;
    }

    if (body.internalNotes !== undefined) {
      if (body.internalNotes === null) {
        updates.internalNotes = null;
      } else {
        const note = String(body.internalNotes).trim();
        if (note.length > 2000) {
          return NextResponse.json(
            { success: false, error: 'Note must not exceed 2000 characters.' },
            { status: 400 }
          );
        }
        updates.internalNotes = note || null;
      }
    }

    const updated = updateGeneralInquiry(id, updates);
    if (!updated) {
      return NextResponse.json(
        { success: false, error: 'Inquiry submission not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, data: updated, message: 'Inquiry submission updated.' },
      { status: 200 }
    );
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to update inquiry submission.',
      trackingPrefix: 'API /api/admin/submissions/inquiries/[id] PATCH',
    });
  }
}

export async function DELETE(request: Request | NextRequest, context: RouteContext) {
  const auth = authorizeRequest(request, ['ADMIN']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const { id } = await context.params;
    const deleted = deleteGeneralInquiry(id);
    if (!deleted) {
      return NextResponse.json(
        { success: false, error: 'Inquiry submission not found.' },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { success: true, message: 'Inquiry submission deleted.' },
      { status: 200 }
    );
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to delete inquiry submission.',
      trackingPrefix: 'API /api/admin/submissions/inquiries/[id] DELETE',
    });
  }
}
