import { NextRequest, NextResponse } from 'next/server.js';
import { authorizeRequest } from '../../../../lib/auth/session.ts';
import { deleteMediaAsset } from '../../../../lib/media.ts';
import {
  deleteMediaAssetById,
  getMediaAssetById,
  isMediaAssetReferenced,
} from '../../../../lib/media-repository.ts';

interface RouteContext {
  params: Promise<{ assetId: string }>;
}

/**
 * CMS Admin Route: DELETE /api/media/[assetId]
 * Restricted strictly to ADMIN role (MEDIA:DELETE per src/types/rbac.ts).
 * Prevents deleting assets referenced by projects, gallery, news, or board members.
 */
export async function DELETE(req: NextRequest | Request, context: RouteContext) {
  const auth = authorizeRequest(req, ['ADMIN']);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.statusCode });
  }

  try {
    const { assetId } = await context.params;
    const cleanId = assetId?.trim();
    if (!cleanId) {
      return NextResponse.json({ success: false, error: 'Asset ID is required.' }, { status: 400 });
    }

    const asset = getMediaAssetById(cleanId);
    if (!asset) {
      return NextResponse.json(
        { success: false, error: 'Media asset not found.' },
        { status: 404 }
      );
    }

    const refCheck = isMediaAssetReferenced(cleanId, asset.secureUrl);
    if (refCheck.referenced) {
      return NextResponse.json(
        {
          success: false,
          error: `Media asset is currently referenced by ${refCheck.referencedBy} and cannot be deleted.`,
        },
        { status: 409 }
      );
    }

    const storageResult = await deleteMediaAsset(asset.publicId);
    if (!storageResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: storageResult.error || 'Failed to delete media asset from storage.',
        },
        { status: 502 }
      );
    }

    const dbDeleted = deleteMediaAssetById(cleanId);
    if (!dbDeleted) {
      console.error(
        `[MediaDeleteAPI] Partial cleanup: remote asset deleted (${asset.publicId}) but DB row missing or not deleted (${cleanId}).`
      );
      return NextResponse.json(
        {
          success: false,
          error:
            'Media removed from storage, but database record cleanup failed. Please refresh or retry.',
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        deletedAssetId: cleanId,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: 'Failed to delete media asset.' },
      { status: 500 }
    );
  }
}
