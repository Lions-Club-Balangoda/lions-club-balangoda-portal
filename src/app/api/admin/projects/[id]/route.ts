import { NextResponse, type NextRequest } from 'next/server.js';
import { authorizeRequest } from '../../../../../lib/auth/session.ts';
import {
  getProjectById,
  updateProject,
  deleteProject,
  ProjectAuthorNotFoundError,
  ProjectDuplicateSlugError,
  ProjectMediaAssetNotFoundError,
  type UpdateProjectInput,
} from '../../../../../lib/projects-repository.ts';
import { validateProjectUpdateInput } from '../../../../../lib/projects-validation.ts';
import { createSafeErrorResponse } from '../../../../../lib/security/safe-error.ts';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * CMS Admin Route: GET /api/admin/projects/[id]
 */
export async function GET(request: Request | NextRequest, context: RouteContext) {
  const auth = authorizeRequest(request, ['ADMIN', 'EDITOR']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const { id } = await context.params;
    const project = getProjectById(id);

    if (!project) {
      return NextResponse.json({ success: false, error: 'Project not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: project }, { status: 200 });
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to retrieve project record.',
      trackingPrefix: 'API /api/admin/projects/[id] GET',
      isProduction: true,
    });
  }
}

/**
 * CMS Admin Route: PUT/PATCH /api/admin/projects/[id]
 * Updates project details, lifecycle status, or impact metrics.
 * Enforces server-side validation with field-level errors (LBW-44, SEC-02).
 */
export async function PUT(request: Request | NextRequest, context: RouteContext) {
  const auth = authorizeRequest(request, ['ADMIN', 'EDITOR']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const { id } = await context.params;
    const existing = getProjectById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Project not found.' }, { status: 404 });
    }

    const rawBody = await request.json().catch(() => null);
    const validation = validateProjectUpdateInput(rawBody, { excludeProjectId: id });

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

    const updated = updateProject(id, validation.sanitizedData as UpdateProjectInput, undefined, {
      rejectDuplicateSlug: true,
    });

    if (!updated) {
      return NextResponse.json({ success: false, error: 'Project not found.' }, { status: 404 });
    }

    return NextResponse.json(
      { success: true, data: updated, message: 'Project updated successfully.' },
      { status: 200 }
    );
  } catch (err) {
    if (
      err instanceof ProjectDuplicateSlugError ||
      (err instanceof Error && err.message.includes('slug already exists'))
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Validation failed. Please correct the highlighted errors.',
          errors: { slug: 'A project with this slug already exists. Please choose a unique slug.' },
        },
        { status: 400 }
      );
    }

    if (err instanceof ProjectMediaAssetNotFoundError) {
      return NextResponse.json(
        {
          success: false,
          error: 'Validation failed. Please correct the highlighted errors.',
          errors: {
            coverAssetId:
              'The referenced cover image asset does not exist. Please upload the image again.',
          },
        },
        { status: 400 }
      );
    }

    if (
      err instanceof ProjectAuthorNotFoundError ||
      (err instanceof Error && err.message.includes('FOREIGN KEY constraint failed'))
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Your signed-in account is not registered in the database. Please sign in with a valid officer account.',
        },
        { status: 401 }
      );
    }

    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Unable to update project right now. Please try again later.',
      trackingPrefix: 'API /api/admin/projects/[id] PUT',
      isProduction: true,
    });
  }
}

export { PUT as PATCH };

/**
 * CMS Admin Route: DELETE /api/admin/projects/[id]
 * Strictly restricted to ADMIN role (FR-06 / SEC-05 role enforcement).
 * EDITORS receive 403 Forbidden.
 */
export async function DELETE(request: Request | NextRequest, context: RouteContext) {
  // Enforce ADMIN role strictly:
  const auth = authorizeRequest(request, ['ADMIN']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const { id } = await context.params;
    const deleted = deleteProject(id);

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: 'Project not found or already deleted.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, message: 'Project permanently deleted.' },
      { status: 200 }
    );
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to delete project record.',
      trackingPrefix: 'API /api/admin/projects/[id] DELETE',
      isProduction: true,
    });
  }
}
