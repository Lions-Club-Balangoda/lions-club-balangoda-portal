import { NextResponse, type NextRequest } from 'next/server.js';
import { revalidatePath } from 'next/cache.js';
import { authorizeRequest } from '../../../../lib/auth/session.ts';
import {
  ImpactStatisticDuplicateKeyError,
  createImpactStatistic,
  getAllImpactStatisticsForAdmin,
} from '../../../../lib/impact-statistics-repository.ts';
import { validateImpactStatisticCreateInput } from '../../../../lib/impact-statistics-validation.ts';
import { createSafeErrorResponse } from '../../../../lib/security/safe-error.ts';

function safeRevalidateHome(): void {
  try {
    revalidatePath('/');
  } catch {
    // No-op when invoked outside Next.js request lifecycle (e.g. unit tests)
  }
}

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

/**
 * CMS Admin Route: GET /api/admin/impact-statistics
 * Lists all homepage impact statistics for authenticated ADMIN officers.
 */
export async function GET(request: Request | NextRequest) {
  const auth = authorizeRequest(request, ['ADMIN']);
  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.statusCode, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const statistics = getAllImpactStatisticsForAdmin();
    return NextResponse.json(
      {
        success: true,
        data: statistics,
        count: statistics.length,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Failed to retrieve impact statistics.',
      trackingPrefix: 'API /api/admin/impact-statistics GET',
      isProduction: true,
    });
  }
}

/**
 * CMS Admin Route: POST /api/admin/impact-statistics
 * Creates a new homepage impact statistic. Strictly restricted to ADMIN role.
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
    const validation = validateImpactStatisticCreateInput(rawBody);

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

    const created = createImpactStatistic(validation.sanitizedData, auth.user?.userId);
    safeRevalidateHome();

    return NextResponse.json(
      {
        success: true,
        data: created,
        message: 'Impact statistic created successfully.',
      },
      { status: 201, headers: NO_STORE_HEADERS }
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
      fallbackMessage: 'Failed to create impact statistic.',
      trackingPrefix: 'API /api/admin/impact-statistics POST',
      isProduction: true,
    });
  }
}
