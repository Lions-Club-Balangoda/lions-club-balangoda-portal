import { NextResponse } from 'next/server.js';
import { authorizeRequest } from '../../../../lib/auth/session.ts';
import {
  getSiteContentMap,
  upsertSiteContent,
  validateSiteContentEntries,
} from '../../../../lib/site-content-repository.ts';

export async function GET(request: Request) {
  const auth = authorizeRequest(request, ['ADMIN', 'EDITOR']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  return NextResponse.json({
    success: true,
    data: getSiteContentMap(),
  });
}

export async function PUT(request: Request) {
  const auth = authorizeRequest(request, ['ADMIN', 'EDITOR']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const body = await request.json();
    const rawEntries = body && typeof body.data === 'object' && body.data ? body.data : body;

    if (!rawEntries || typeof rawEntries !== 'object' || Array.isArray(rawEntries)) {
      return NextResponse.json(
        {
          success: false,
          error: 'ValidationError',
          message: 'Content payload must be a key-value object.',
        },
        { status: 400 }
      );
    }

    const validation = validateSiteContentEntries(rawEntries as Record<string, unknown>);
    if (!validation.valid) {
      return NextResponse.json(
        {
          success: false,
          error: 'ValidationError',
          message: 'Some fields contain invalid values.',
          errors: validation.errors,
        },
        { status: 400 }
      );
    }

    const updated = upsertSiteContent(validation.sanitized, auth.user?.userId);
    return NextResponse.json({
      success: true,
      message: 'Site content saved successfully.',
      data: updated,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: 'InternalServerError',
        message: 'Could not save site content.',
      },
      { status: 500 }
    );
  }
}
