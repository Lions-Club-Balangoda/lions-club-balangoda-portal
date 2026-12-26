import { NextResponse, type NextRequest } from 'next/server.js';
import { revalidatePath } from 'next/cache.js';
import { authorizeRequest } from '../../../../../lib/auth/session.ts';
import {
  ImpactStatisticDuplicateKeyError,
  deleteImpactStatistic,
  getImpactStatisticById,
  updateImpactStatistic,
} from '../../../../../lib/impact-statistics-repository.ts';
import { validateImpactStatisticUpdateInput } from '../../../../../lib/impact-statistics-validation.ts';
import { hasContradictoryAffixes } from '../../../../../lib/impact-statistics-format.ts';
import { createSafeErrorResponse } from '../../../../../lib/security/safe-error.ts';

interface RouteContext {
  params: Promise<{ id: string }>;
}

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

function safeRevalidateHome(): void {
  try {
    revalidatePath('/');
  } catch {
    // No-op when invoked outside Next.js request lifecycle (e.g. unit tests)
  }
}

/**
 * CMS Admin Route: GET /api/admin/impact-statistics/[id]
 * Retrieves a single homepage impact statistic. Strictly restricted to ADMIN role.
 */
export async function GET(request: Request | NextRequest, context: RouteContext) {
  const auth = authorizeRequest(request, ['ADMIN']);
  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.statusCode, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const { id } = await context.params;
    const stat = getImpactStatisticById(id);

    if (!stat) {
      return NextResponse.json(
        { success: false, error: 'Impact statistic not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, data: stat },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to retrieve impact statistic.',
      trackingPrefix: 'API /api/admin/impact-statistics/[id] GET',
      isProduction: true,
    });
  }
}

/**
 * CMS Admin Route: PUT / PATCH /api/admin/impact-statistics/[id]
 * Updates label, numeric value, source note, affixes, or visibility flags.
 * Strictly restricted to ADMIN role.
 */
export async function PUT(request: Request | NextRequest, context: RouteContext) {
  const auth = authorizeRequest(request, ['ADMIN']);
  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.statusCode, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const { id } = await context.params;
    const existing = getImpactStatisticById(id);
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Impact statistic not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const rawBody = await request.json().catch(() => null);
    const validation = validateImpactStatisticUpdateInput(rawBody);

    if (!validation.isValid || !validation.sanitizedData) {
      return NextResponse.json(
        {
          success: false,
          error: 'Validation failed. Please correct the highlighted errors.',
          errors: validation.errors,
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const mergedPrefix =
      validation.sanitizedData.prefix !== undefined
        ? validation.sanitizedData.prefix
        : existing.prefix;
    const mergedSuffix =
      validation.sanitizedData.suffix !== undefined
        ? validation.sanitizedData.suffix
        : existing.suffix;
    if (hasContradictoryAffixes(mergedPrefix, mergedSuffix)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Validation failed. Please correct the highlighted errors.',
          errors: { prefix: 'Prefix and suffix combination is contradictory.' },
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const mergedVerified =
      validation.sanitizedData.isVerified !== undefined
        ? validation.sanitizedData.isVerified
        : existing.isVerified;
    const mergedSource =
      validation.sanitizedData.sourceReference !== undefined
        ? validation.sanitizedData.sourceReference
        : existing.sourceReference;
    if (mergedVerified && !mergedSource) {
      return NextResponse.json(
        {
          success: false,
          error: 'Validation failed. Please correct the highlighted errors.',
          errors: {
            sourceReference: 'A source note is required for verified homepage statistics.',
          },
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const updated = updateImpactStatistic(id, validation.sanitizedData, auth.user?.userId);
    if (!updated) {
      return NextResponse.json(
        { success: false, error: 'Impact statistic not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    safeRevalidateHome();

    return NextResponse.json(
      {
        success: true,
        data: updated,
        message: 'Impact statistic updated successfully.',
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (err instanceof ImpactStatisticDuplicateKeyError) {
      return NextResponse.json(
        {
          success: false,
          error: 'Validation failed. Please correct the highlighted errors.',
          errors: {
            metricKey: 'A statistic with this key already exists. Please choose a unique key.',
          },
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to update impact statistic.',
      trackingPrefix: 'API /api/admin/impact-statistics/[id] PUT',
      isProduction: true,
    });
  }
}

export { PUT as PATCH };

/**
 * CMS Admin Route: DELETE /api/admin/impact-statistics/[id]
 * Permanently removes a homepage impact statistic. Strictly restricted to ADMIN role.
 */
export async function DELETE(request: Request | NextRequest, context: RouteContext) {
  const auth = authorizeRequest(request, ['ADMIN']);
  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.statusCode, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const { id } = await context.params;
    const deleted = deleteImpactStatistic(id);

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: 'Impact statistic not found or already deleted.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    safeRevalidateHome();

    return NextResponse.json(
      {
        success: true,
        message: 'Impact statistic deleted successfully.',
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to delete impact statistic.',
      trackingPrefix: 'API /api/admin/impact-statistics/[id] DELETE',
      isProduction: true,
    });
  }
}
