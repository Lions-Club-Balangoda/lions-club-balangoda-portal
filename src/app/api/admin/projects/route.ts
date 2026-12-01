import { NextResponse, type NextRequest } from 'next/server.js';
import { authorizeRequest } from '../../../../lib/auth/session.ts';
import {
  getAllProjectsForAdmin,
  createProject,
  verifyProjectAuthorExists,
  ProjectAuthorNotFoundError,
  ProjectDuplicateSlugError,
  ProjectMediaAssetNotFoundError,
  type CreateProjectInput,
} from '../../../../lib/projects-repository.ts';
import { validateProjectCreateInput } from '../../../../lib/projects-validation.ts';
import { createSafeErrorResponse } from '../../../../lib/security/safe-error.ts';

/**
 * CMS Admin Route: GET /api/admin/projects
 * Lists all projects (including DRAFT and ARCHIVED) for authenticated officers.
 */
export async function GET(request: Request | NextRequest) {
  const auth = authorizeRequest(request, ['ADMIN', 'EDITOR']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    let query = '';
    let category = 'ALL';
    let status = 'ALL';

    if (request && 'url' in request && request.url) {
      const url = new URL(request.url);
      query = url.searchParams.get('q') || url.searchParams.get('query') || '';
      category = url.searchParams.get('category') || 'ALL';
      status = url.searchParams.get('status') || 'ALL';
    }

    const projects = getAllProjectsForAdmin({ query, category, status });
    return NextResponse.json(
      {
        success: true,
        data: projects,
        count: projects.length,
      },
      { status: 200 }
    );
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to retrieve administrative project records.',
      trackingPrefix: 'API /api/admin/projects GET',
      isProduction: true,
    });
  }
}

/**
 * CMS Admin Route: POST /api/admin/projects
 * Creates a new project in the CMS. Requires ADMIN or EDITOR role.
 * Enforces server-side validation with field-level errors (LBW-44, SEC-02).
 */
export async function POST(request: Request | NextRequest) {
  const auth = authorizeRequest(request, ['ADMIN', 'EDITOR']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const rawBody = await request.json().catch(() => null);
    const validation = validateProjectCreateInput(rawBody);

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

    if (!verifyProjectAuthorExists(auth.user!.userId)) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Your signed-in account is not registered in the database. Please sign in with a valid officer account.',
        },
        { status: 401 }
      );
    }

    const created = createProject(
      validation.sanitizedData as CreateProjectInput,
      auth.user!.userId,
      undefined,
      { rejectDuplicateSlug: true }
    );

    return NextResponse.json(
      {
        success: true,
        data: created,
        message: 'Project created successfully.',
      },
      { status: 201 }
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
      fallbackMessage: 'Unable to save project right now. Please try again later.',
      trackingPrefix: 'API /api/admin/projects POST',
      isProduction: true,
    });
  }
}
