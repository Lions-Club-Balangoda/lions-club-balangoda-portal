'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AdminShell, type AdminUserSummary } from '../../../components/admin/AdminShell';
import { useAdminToast } from '../../../components/admin/AdminToast';
import {
  SITE_CONTENT_DEFAULTS,
  SITE_CONTENT_FIELDS,
  SITE_CONTENT_SECTIONS,
  type SiteContentMap,
  type SiteContentSectionId,
} from '../../../lib/site-content-defaults';

export default function AdminSiteContentPage() {
  const router = useRouter();
  const { showToast } = useAdminToast();

  const [user, setUser] = useState<AdminUserSummary | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [activeSection, setActiveSection] = useState<SiteContentSectionId>('hero');
  const [formValues, setFormValues] = useState<SiteContentMap>({ ...SITE_CONTENT_DEFAULTS });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loadingContent, setLoadingContent] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me')
      .then(async (r) => {
        if (!active) return;
        if (!r.ok) {
          router.push('/admin/login?redirect=/admin/content');
          return;
        }
        const d = await r.json();
        if (!active) return;
        if (d.success && d.user) setUser(d.user);
        else router.push('/admin/login?redirect=/admin/content');
      })
      .catch(() => {
        if (active) router.push('/admin/login?redirect=/admin/content');
      })
      .finally(() => {
        if (active) setLoadingAuth(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!user) return;
    let ignore = false;
    fetch('/api/admin/content')
      .then(async (r) => {
        if (!r.ok) return;
        const d = await r.json();
        if (!ignore && d.success && d.data) {
          setFormValues({ ...SITE_CONTENT_DEFAULTS, ...d.data });
        }
      })
      .catch(() => {
        if (!ignore) showToast('Could not load saved site content.', 'error');
      })
      .finally(() => {
        if (!ignore) setLoadingContent(false);
      });
    return () => {
      ignore = true;
    };
  }, [user, showToast]);

  const sectionFields = SITE_CONTENT_FIELDS.filter((f) => f.section === activeSection);
  const sectionMeta = SITE_CONTENT_SECTIONS.find((s) => s.id === activeSection);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFieldErrors({});

    // Only submit the active section's fields
    const payload: SiteContentMap = {};
    for (const field of sectionFields) {
      payload[field.key] = formValues[field.key] ?? '';
    }

    try {
      const res = await fetch('/api/admin/content', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: payload }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        if (data.errors && typeof data.errors === 'object') {
          setFieldErrors(data.errors);
        }
        showToast(data.message || 'Could not save site content.', 'error');
        return;
      }

      if (data.data) {
        setFormValues({ ...SITE_CONTENT_DEFAULTS, ...data.data });
      }
      showToast(`${sectionMeta?.label || 'Content'} saved and live on public site!`, 'success');
    } catch {
      showToast('Connection error while saving site content.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    const next = { ...formValues };
    for (const field of sectionFields) {
      next[field.key] = field.defaultValue;
    }
    setFormValues(next);
    setFieldErrors({});
    showToast('Reset section fields to defaults. Click Save Changes to apply.', 'info');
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
      currentPath="/admin/content"
      pageTitle="Site Content & Social Links"
      pageSubtitle="Edit every public website heading, description, contact detail, and social link"
      headerActions={
        <button
          type="button"
          onClick={handleResetDefaults}
          disabled={saving || loadingContent}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
        >
          Reset Section Defaults
        </button>
      }
    >
      <div className="space-y-6">
        {/* Section Tabs (Sabra Leos Content sub-tabs) */}
        <div className="flex flex-wrap gap-2">
          {SITE_CONTENT_SECTIONS.map((sec) => {
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  setActiveSection(sec.id);
                  setFieldErrors({});
                }}
                className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
                  active
                    ? 'bg-[#F5B800] text-[#4A0000] shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {sec.label}
              </button>
            );
          })}
        </div>

        {sectionMeta && (
          <p className="text-sm text-slate-500 dark:text-slate-400">{sectionMeta.description}</p>
        )}

        {loadingContent ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading site content...
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {sectionFields.map((field) => {
                const isWide = field.type === 'textarea';
                const err = fieldErrors[field.key];
                return (
                  <div key={field.key} className={isWide ? 'md:col-span-2' : ''}>
                    <label
                      htmlFor={field.key}
                      className="block text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5"
                    >
                      {field.label}
                    </label>
                    {field.type === 'textarea' ? (
                      <textarea
                        id={field.key}
                        rows={3}
                        value={formValues[field.key] ?? ''}
                        onChange={(e) =>
                          setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        placeholder={field.placeholder}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:border-[#7A0000] focus:outline-none focus:ring-2 focus:ring-[#7A0000]/20 dark:focus:border-[#F5B800] dark:focus:ring-[#F5B800]/20"
                      />
                    ) : (
                      <input
                        id={field.key}
                        type={
                          field.type === 'url' ? 'url' : field.type === 'email' ? 'email' : 'text'
                        }
                        value={formValues[field.key] ?? ''}
                        onChange={(e) =>
                          setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        placeholder={field.placeholder}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:border-[#7A0000] focus:outline-none focus:ring-2 focus:ring-[#7A0000]/20 dark:focus:border-[#F5B800] dark:focus:ring-[#F5B800]/20"
                      />
                    )}
                    {err && <p className="mt-1 text-xs font-semibold text-red-600">{err}</p>}
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
              <p className="text-xs text-slate-400 dark:text-slate-500">
                Changes apply immediately to the live public website after saving.
              </p>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#7A0000] hover:bg-[#5C0000] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition-colors disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </div>
    </AdminShell>
  );
}
