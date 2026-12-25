import { NextRequest, NextResponse } from 'next/server.js';
import { authorizeRequest } from '../../../../lib/auth/session.ts';
import { deleteMediaAsset, uploadMediaAsset } from '../../../../lib/media.ts';
import { insertMediaAsset } from '../../../../lib/media-repository.ts';
import { createSafeErrorResponse } from '../../../../lib/security/safe-error.ts';

export async function POST(req: NextRequest | Request) {
  const auth = authorizeRequest(req, ['ADMIN', 'EDITOR']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const formData = await req.formData();
    const file = formData.get('file');
    const folder = (formData.get('folder') as string) || 'lions-balangoda';
    const altText = (formData.get('altText') as string) || undefined;

    if (!file || !(file instanceof Blob)) {
      return NextResponse.json(
        { success: false, error: 'No image file provided in upload payload.' },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const fileName = file instanceof File ? file.name : 'upload.jpg';

    const result = await uploadMediaAsset(buffer, fileName, {
      folder,
      altText,
      uploadedBy: auth.user?.userId,
    });

    if (!result.success || !result.asset) {
      const statusCode = result.error?.includes('exceeds') ? 413 : 415;
      return NextResponse.json(
        { success: false, error: result.error || 'Upload failed.' },
        { status: statusCode }
      );
    }

    // Persist to database; roll back remote storage upload if DB insert fails (no orphans)
    try {
      insertMediaAsset(result.asset);
    } catch {
      await deleteMediaAsset(result.asset.publicId).catch(() => null);
      return NextResponse.json(
        { success: false, error: 'Failed to persist uploaded media metadata.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: result.asset,
        secureUrl: result.secureUrl,
        publicId: result.publicId,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    return createSafeErrorResponse(err, {
      statusCode: 500,
      fallbackMessage: 'Unable to process media upload at this time.',
      trackingPrefix: 'API /api/media/upload',
    });
  }
}
