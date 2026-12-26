import { NextResponse, type NextRequest } from 'next/server.js';
import { authorizeRequest } from '../../../../../../lib/auth/session.ts';
import {
  getVolunteerApplicationById,
  updateVolunteerApplication,
  deleteVolunteerApplication,
} from '../../../../../../lib/volunteers-repository.ts';
import { createSafeErrorResponse } from '../../../../../../lib/security/safe-error.ts';

interface RouteContext {
  params: Promise<{ id: string }>;
}

const ALLOWED_STATUSES = ['NEW', 'IN_PROGRESS', 'RESOLVED'] as const;

export async function GET(request: Request | NextRequest, context: RouteContext) {
  const auth = authorizeRequest(request, ['ADMIN', 'EDITOR']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const { id } = await context.params;
    const record = getVolunteerApplicationById(id);
    if (!record) {
      return NextResponse.json(
        { success: false, error: 'Volunteer submission not found.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ success: true, data: record }, { status: 200 });
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to retrieve volunteer submission.',
      trackingPrefix: 'API /api/admin/submissions/volunteers/[id] GET',
    });
  }
}

export async function PATCH(request: Request | NextRequest, context: RouteContext) {
  const auth = authorizeRequest(request, ['ADMIN', 'EDITOR']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const updates: { status?: string; adminNotes?: string | null } = {};
    if (body.status !== undefined) {
      const normalized = String(body.status).trim().toUpperCase();
      if (!ALLOWED_STATUSES.includes(normalized as (typeof ALLOWED_STATUSES)[number])) {
        return NextResponse.json(
          {
            success: false,
            error: `Invalid status. Allowed values: ${ALLOWED_STATUSES.join(', ')}.`,
          },
          { status: 400 }
        );
      }
      updates.status = normalized;
    }

    if (body.adminNotes !== undefined) {
      if (body.adminNotes === null) {
        updates.adminNotes = null;
      } else {
        const note = String(body.adminNotes).trim();
        if (note.length > 2000) {
          return NextResponse.json(
            { success: false, error: 'Note must not exceed 2000 characters.' },
            { status: 400 }
          );
        }
        updates.adminNotes = note || null;
      }
    }

    const updated = updateVolunteerApplication(id, updates);
    if (!updated) {
      return NextResponse.json(
        { success: false, error: 'Volunteer submission not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, data: updated, message: 'Volunteer submission updated.' },
      { status: 200 }
    );
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to update volunteer submission.',
      trackingPrefix: 'API /api/admin/submissions/volunteers/[id] PATCH',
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
    const deleted = deleteVolunteerApplication(id);
    if (!deleted) {
      return NextResponse.json(
        { success: false, error: 'Volunteer submission not found.' },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { success: true, message: 'Volunteer submission deleted.' },
      { status: 200 }
    );
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to delete volunteer submission.',
      trackingPrefix: 'API /api/admin/submissions/volunteers/[id] DELETE',
    });
  }
}
