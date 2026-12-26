'use client';

import React, { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { AdminShell, type AdminUserSummary } from '../../../components/admin/AdminShell';
import { useAdminToast } from '../../../components/admin/AdminToast';

interface UploadedAsset {
  assetId: string;
  url: string;
  altText: string;
  uploadedAt: string;
}

export default function AdminMediaPage() {
  const router = useRouter();
  const { showToast } = useAdminToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [user, setUser] = useState<AdminUserSummary | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [altText, setAltText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [recentUploads, setRecentUploads] = useState<UploadedAsset[]>([]);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me')
      .then(async (r) => {
        if (!active) return;
        if (!r.ok) {
          router.push('/admin/login?redirect=/admin/media');
          return;
        }
        const d = await r.json();
        if (!active) return;
        if (d.success && d.user) setUser(d.user);
        else router.push('/admin/login?redirect=/admin/media');
      })
      .catch(() => {
        if (active) router.push('/admin/login?redirect=/admin/media');
      })
      .finally(() => {
        if (active) setLoadingAuth(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      showToast('Please select an image file first.', 'error');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (altText.trim()) {
        formData.append('altText', altText.trim());
      }

      const res = await fetch('/api/media/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.message || 'Upload failed. Please check file type and size.', 'error');
        return;
      }

      const asset: UploadedAsset = {
        assetId: data.publicId || data.data?.assetId || data.assetId || String(Date.now()),
        url: data.secureUrl || data.data?.secureUrl || data.data?.url || data.url || '',
        altText: altText.trim() || file.name,
        uploadedAt: new Date().toLocaleTimeString(),
      };

      setRecentUploads((prev) => [asset, ...prev]);
      setFile(null);
      setAltText('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      showToast('Media asset uploaded successfully.', 'success');
    } catch {
      showToast('Connection error while uploading media.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const copyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast('Asset URL copied to clipboard.', 'success');
    } catch {
      showToast('Could not copy URL automatically.', 'error');
    }
  };

  if (loadingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120]">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-[#7A0000] border-t-[#F5B800]" />
      </div>
    );
  }

  return (
    <AdminShell
      user={user}
      currentPath="/admin/media"
      pageTitle="Media Assets"
      pageSubtitle="Upload images for projects, announcements, and leadership profiles"
    >
      <div className="space-y-6">
        <form
          onSubmit={handleUpload}
          className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/40 p-6 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="media-file"
                className="block text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Image File (JPG, PNG, WebP)
              </label>
              <input
                ref={fileInputRef}
                id="media-file"
                name="file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 file:mr-3 file:rounded-lg file:border-0 file:bg-[#7A0000] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white hover:file:bg-[#5C0000]"
              />
            </div>

            <div>
              <label
                htmlFor="media-alt"
                className="block text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Alt Text / Caption
              </label>
              <input
                id="media-alt"
                name="altText"
                type="text"
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
                placeholder="Describe this image for accessibility"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:border-[#7A0000] focus:outline-none focus:ring-2 focus:ring-[#7A0000]/20"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={uploading || !file}
              className="rounded-xl bg-[#7A0000] hover:bg-[#5C0000] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors disabled:opacity-50"
            >
              {uploading ? 'Uploading...' : 'Upload Asset'}
            </button>
          </div>
        </form>

        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 mb-3">
            Uploaded This Session ({recentUploads.length})
          </h3>
          {recentUploads.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Upload an image above to generate a reusable URL for projects, news, or board
              profiles.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {recentUploads.map((asset) => (
                <div
                  key={asset.assetId}
                  className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 overflow-hidden shadow-xs"
                >
                  {asset.url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={asset.url}
                      alt={asset.altText}
                      className="h-44 w-full object-cover bg-slate-100 dark:bg-slate-900"
                    />
                  )}
                  <div className="p-4 space-y-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {asset.altText}
                    </p>
                    <p className="text-xs text-slate-400 truncate">{asset.url}</p>
                    <button
                      type="button"
                      onClick={() => copyUrl(asset.url)}
                      className="w-full rounded-xl bg-[#F5B800] hover:bg-[#E0A800] px-3 py-1.5 text-xs font-extrabold text-[#4A0000] transition-colors"
                    >
                      Copy URL
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
