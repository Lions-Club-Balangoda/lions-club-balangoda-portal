import { NextResponse, type NextRequest } from 'next/server.js';
import { revalidatePath } from 'next/cache.js';
import { authorizeRequest } from '../../../../../lib/auth/session.ts';
import {
  ImpactStatisticNotFoundError,
  reorderImpactStatistics,
} from '../../../../../lib/impact-statistics-repository.ts';
import { validateImpactStatisticReorderInput } from '../../../../../lib/impact-statistics-validation.ts';
import { createSafeErrorResponse } from '../../../../../lib/security/safe-error.ts';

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
 * CMS Admin Route: POST / PUT / PATCH /api/admin/impact-statistics/reorder
 * Atomically updates display_order for homepage impact statistics.
 * Strictly restricted to ADMIN role.
 */
export async function POST(request: Request | NextRequest) {
  const auth = authorizeRequest(request, ['ADMIN']);
  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.statusCode, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const rawBody = await request.json().catch(() => null);
    const validation = validateImpactStatisticReorderInput(rawBody);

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

    const updatedList = reorderImpactStatistics(
      validation.sanitizedData.orderedIds,
      auth.user?.userId
    );
    safeRevalidateHome();

    return NextResponse.json(
      {
        success: true,
        data: updatedList,
        message: 'Impact statistics reordered successfully.',
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (err instanceof ImpactStatisticNotFoundError) {
      return NextResponse.json(
        {
          success: false,
          error: 'One or more statistics could not be found. Please refresh and try again.',
        },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to reorder impact statistics.',
      trackingPrefix: 'API /api/admin/impact-statistics/reorder POST',
      isProduction: true,
    });
  }
}

export { POST as PUT, POST as PATCH };
