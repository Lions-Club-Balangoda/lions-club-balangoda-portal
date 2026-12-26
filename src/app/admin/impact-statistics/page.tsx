'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { UserRole } from '../../../types/rbac';
import type { StoredImpactStatistic } from '../../../types/homepage';
import { AdminSidebar } from '../../../components/admin/AdminSidebar';
import { AdminHeader } from '../../../components/admin/AdminHeader';
import { ExternalLinkIcon, PlusIcon } from '../../../components/admin/AdminIcons';
import {
  formatImpactStatisticValue,
  hasContradictoryAffixes,
} from '../../../lib/impact-statistics-format';
import { resolveImpactIconEmoji } from '../../../lib/impact-statistics-display';
import {
  validateImpactStatisticCreateInput,
  validateImpactStatisticUpdateInput,
} from '../../../lib/impact-statistics-validation';

interface AuthSessionUser {
  userId: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
}

interface StatFormState {
  label: string;
  metricKey: string;
  metricValue: string;
  prefix: string;
  suffix: string;
  iconName: string;
  sourceReference: string;
  reportingPeriod: string;
  isActive: boolean;
  isVerified: boolean;
}

const EMPTY_FORM: StatFormState = {
  label: '',
  metricKey: '',
  metricValue: '',
  prefix: '',
  suffix: '',
  iconName: 'Users',
  sourceReference: '',
  reportingPeriod: '',
  isActive: true,
  isVerified: true,
};

const ICON_OPTIONS = [
  { value: 'Users', label: 'Users / People' },
  { value: 'Eye', label: 'Eye / Vision' },
  { value: 'HeartHandshake', label: 'Handshake / Relief' },
  { value: 'GraduationCap', label: 'Graduation Cap / Education' },
  { value: 'TreePine', label: 'Tree / Environment' },
  { value: 'Leaf', label: 'Leaf / Sustainability' },
  { value: 'Award', label: 'Award / Milestone' },
  { value: 'Heart', label: 'Heart / Charity' },
  { value: 'Sparkles', label: 'Sparkles / Default' },
];

export default function AdminImpactStatisticsPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<AuthSessionUser | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  const [statistics, setStatistics] = useState<StoredImpactStatistic[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // Add/Edit modal state
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingStat, setEditingStat] = useState<StoredImpactStatistic | null>(null);
  const [formState, setFormState] = useState<StatFormState>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [formSubmitError, setFormSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Reorder state
  const [isReordering, setIsReordering] = useState(false);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<StoredImpactStatistic | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Toast message
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  useEffect(() => {
    let isMounted = true;
    async function checkAuth() {
      try {
        const res = await fetch('/api/auth/me');
        if (!res.ok) {
          router.push('/admin/login?redirect=/admin/impact-statistics');
          return;
        }
        const data = await res.json();
        if (data.success && data.user) {
          if (isMounted) setCurrentUser(data.user);
        } else {
          router.push('/admin/login?redirect=/admin/impact-statistics');
        }
      } catch {
        router.push('/admin/login?redirect=/admin/impact-statistics');
      } finally {
        if (isMounted) setIsLoadingAuth(false);
      }
    }
    void checkAuth();
    return () => {
      isMounted = false;
    };
  }, [router]);

  const fetchStatistics = useCallback(() => {
    setIsLoadingData(true);
    setLoadError(null);
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'ADMIN') {
      return;
    }
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch('/api/admin/impact-statistics', { cache: 'no-store' });
        const data = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok || !data?.success) {
          setLoadError(data?.error || 'Failed to load homepage impact statistics.');
          return;
        }
        setStatistics(Array.isArray(data.data) ? data.data : []);
      } catch {
        if (!cancelled) {
          setLoadError('Network error while loading homepage impact statistics.');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingData(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [currentUser, refreshTick]);

  const handleSignOut = async () => {
    try {
      const res = await fetch('/api/admin/auth/logout', { method: 'POST' });
      if (!res.ok) return;
      router.push('/');
      router.refresh();
    } catch {
      // Do not redirect on failed server logout
    }
  };

  const openAddModal = () => {
    setEditingStat(null);
    setFormState(EMPTY_FORM);
    setFormErrors({});
    setFormSubmitError(null);
    setIsFormModalOpen(true);
  };

  const openEditModal = (stat: StoredImpactStatistic) => {
    setEditingStat(stat);
    setFormState({
      label: stat.label,
      metricKey: stat.metricKey,
      metricValue: String(stat.metricValue),
      prefix: stat.prefix ?? '',
      suffix: stat.suffix ?? '',
      iconName: stat.iconName ?? 'Users',
      sourceReference: stat.sourceReference ?? '',
      reportingPeriod: stat.reportingPeriod ?? '',
      isActive: stat.isActive,
      isVerified: stat.isVerified,
    });
    setFormErrors({});
    setFormSubmitError(null);
    setIsFormModalOpen(true);
  };

  const closeFormModal = () => {
    if (isSaving) return;
    setIsFormModalOpen(false);
    setEditingStat(null);
    setFormErrors({});
    setFormSubmitError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors({});
    setFormSubmitError(null);

    const payload = {
      label: formState.label,
      ...(formState.metricKey.trim() ? { metricKey: formState.metricKey } : {}),
      metricValue: formState.metricValue,
      prefix: formState.prefix === '' ? null : formState.prefix,
      suffix: formState.suffix === '' ? null : formState.suffix,
      iconName: formState.iconName || null,
      sourceReference: formState.sourceReference.trim() ? formState.sourceReference : null,
      reportingPeriod: formState.reportingPeriod.trim() ? formState.reportingPeriod : null,
      isActive: formState.isActive,
      isVerified: formState.isVerified,
    };

    const validation = editingStat
      ? validateImpactStatisticUpdateInput(payload)
      : validateImpactStatisticCreateInput(payload);

    if (!validation.isValid) {
      setFormErrors(validation.errors);
      setFormSubmitError('Please fix the highlighted validation errors before saving.');
      return;
    }

    if (
      editingStat &&
      formState.isVerified &&
      (!formState.sourceReference || !formState.sourceReference.trim())
    ) {
      setFormErrors({
        sourceReference: 'A source note is required for verified homepage statistics.',
      });
      setFormSubmitError('Please fix the highlighted validation errors before saving.');
      return;
    }

    setIsSaving(true);
    try {
      const url = editingStat
        ? `/api/admin/impact-statistics/${encodeURIComponent(editingStat.statId)}`
        : '/api/admin/impact-statistics';
      const method = editingStat ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.success) {
        if (data?.errors && typeof data.errors === 'object') {
          setFormErrors(data.errors);
        }
        setFormSubmitError(data?.error || 'Could not save statistic. Please try again.');
        return;
      }

      showToast(
        editingStat
          ? `Updated "${data.data?.label || formState.label}".`
          : `Added "${data.data?.label || formState.label}".`
      );
      setIsFormModalOpen(false);
      setEditingStat(null);
      await fetchStatistics();
    } catch {
      setFormSubmitError('Network error while saving statistic. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleMove = async (index: number, direction: 'up' | 'down') => {
    const swapIndex = direction === 'up' ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= statistics.length || isReordering) {
      return;
    }

    const previous = [...statistics];
    const next = [...statistics];
    const [moved] = next.splice(index, 1);
    next.splice(swapIndex, 0, moved);

    setStatistics(next);
    setIsReordering(true);

    try {
      const res = await fetch('/api/admin/impact-statistics/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds: next.map((s) => s.statId) }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setStatistics(previous);
        showToast(data?.error || 'Failed to reorder statistics. Order restored.', 'error');
        return;
      }
      if (Array.isArray(data.data)) {
        setStatistics(data.data);
      }
      showToast('Homepage statistics order updated.');
    } catch {
      setStatistics(previous);
      showToast('Network error while reordering statistics. Order restored.', 'error');
    } finally {
      setIsReordering(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(
        `/api/admin/impact-statistics/${encodeURIComponent(deleteTarget.statId)}`,
        { method: 'DELETE' }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setDeleteError(data?.error || 'Failed to remove statistic. Please try again.');
        return;
      }
      const removedLabel = deleteTarget.label;
      setDeleteTarget(null);
      showToast(`Removed "${removedLabel}".`);
      await fetchStatistics();
    } catch {
      setDeleteError('Network error while removing statistic. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  const previewText = (() => {
    const num = Number(formState.metricValue);
    if (
      formState.metricValue.trim() === '' ||
      !Number.isFinite(num) ||
      !Number.isInteger(num) ||
      num < 0
    ) {
      return null;
    }
    if (hasContradictoryAffixes(formState.prefix || null, formState.suffix || null)) {
      return null;
    }
    try {
      return formatImpactStatisticValue(num, formState.prefix || null, formState.suffix || null);
    } catch {
      return null;
    }
  })();

  if (isLoadingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-zinc-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-900 border-t-amber-400" />
          <p className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
            Verifying administrator session...
          </p>
        </div>
      </div>
    );
  }

  const role = currentUser?.role || 'EDITOR';

  return (
    <div className="min-h-screen flex bg-zinc-50 dark:bg-zinc-950 font-sans text-zinc-900 dark:text-zinc-100">
      <AdminSidebar
        role={role}
        currentPath="/admin/impact-statistics"
        isMobileOpen={isMobileNavOpen}
        onCloseMobile={() => setIsMobileNavOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <AdminHeader
          user={currentUser}
          pageTitle="Homepage Impact Statistics"
          onToggleMobile={() => setIsMobileNavOpen(true)}
          onSignOut={handleSignOut}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
                Homepage Impact Statistics
              </h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                Manage verified community impact counters displayed on the public homepage. Only
                active, verified statistics with a source note appear publicly.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs sm:text-sm font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <span>View Homepage</span>
                <ExternalLinkIcon className="w-4 h-4" />
              </Link>
              {role === 'ADMIN' && (
                <button
                  type="button"
                  onClick={openAddModal}
                  data-testid="add-statistic-button"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-950 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors focus-visible:outline-2 focus-visible:outline-amber-500"
                >
                  <PlusIcon className="w-4 h-4 text-amber-400" />
                  <span>Add Statistic</span>
                </button>
              )}
            </div>
          </div>

          {/* Toast */}
          {toast && (
            <div
              role="status"
              aria-live="polite"
              className={`rounded-xl border px-4 py-3 text-sm font-medium flex items-center justify-between ${
                toast.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-300'
                  : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-900 dark:text-rose-300'
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="ml-4 text-xs font-bold underline hover:no-underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Non-ADMIN forbidden state */}
          {role !== 'ADMIN' ? (
            <section
              data-testid="impact-admin-forbidden"
              className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-6 text-amber-900 dark:text-amber-200"
            >
              <h3 className="text-base font-bold">Administrator Access Required</h3>
              <p className="mt-1 text-sm">
                Only club Administrators can add, edit, reorder, or remove homepage impact
                statistics.
              </p>
              <Link
                href="/admin"
                className="inline-block mt-4 text-sm font-semibold underline hover:no-underline"
              >
                Return to Admin Dashboard
              </Link>
            </section>
          ) : isLoadingData ? (
            <div
              data-testid="impact-stats-loading"
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 flex flex-col items-center justify-center gap-3"
            >
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-900 border-t-amber-400" />
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Loading homepage statistics...
              </p>
            </div>
          ) : loadError ? (
            <div
              role="alert"
              data-testid="impact-stats-error"
              className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-6 text-rose-800 dark:text-rose-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
            >
              <p className="text-sm font-medium">{loadError}</p>
              <button
                type="button"
                onClick={fetchStatistics}
                className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold self-start sm:self-auto"
              >
                Retry
              </button>
            </div>
          ) : statistics.length === 0 ? (
            <div
              data-testid="impact-stats-empty"
              className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-10 text-center"
            >
              <p className="text-base font-bold text-zinc-800 dark:text-zinc-100">
                No homepage statistics configured yet
              </p>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                The impact section stays hidden on the public homepage until at least one active,
                verified statistic with a source note is added.
              </p>
              <button
                type="button"
                onClick={openAddModal}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-950 text-white text-sm font-semibold"
              >
                <PlusIcon className="w-4 h-4 text-amber-400" />
                <span>Add First Statistic</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3" data-testid="impact-stats-list">
              {statistics.map((stat, index) => {
                const formatted = (() => {
                  try {
                    return formatImpactStatisticValue(stat.metricValue, stat.prefix, stat.suffix);
                  } catch {
                    return String(stat.metricValue);
                  }
                })();
                const isVisiblePublicly =
                  stat.isActive && stat.isVerified && Boolean(stat.sourceReference?.trim());

                return (
                  <article
                    key={stat.statId}
                    data-testid={`impact-stat-row-${stat.statId}`}
                    className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800 text-lg"
                        aria-hidden="true"
                      >
                        {resolveImpactIconEmoji(stat.iconName)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xl font-extrabold text-[#7A0000] dark:text-[#F5B800] tabular-nums">
                            {formatted}
                          </span>
                          <span className="text-sm font-bold text-zinc-900 dark:text-white break-words">
                            {stat.label}
                          </span>
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                              isVisiblePublicly
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                            }`}
                          >
                            {isVisiblePublicly ? 'Visible' : 'Hidden'}
                          </span>
                          {!stat.isActive && (
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                              Inactive
                            </span>
                          )}
                          {!stat.isVerified && (
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                              Unverified
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400 break-words">
                          <strong className="font-semibold text-zinc-700 dark:text-zinc-300">
                            Source:
                          </strong>{' '}
                          {stat.sourceReference || 'No source note recorded'}
                          {stat.reportingPeriod ? ` • ${stat.reportingPeriod}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMove(index, 'up')}
                        disabled={index === 0 || isReordering}
                        aria-label={`Move ${stat.label} up`}
                        className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        ↑ Up
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(index, 'down')}
                        disabled={index === statistics.length - 1 || isReordering}
                        aria-label={`Move ${stat.label} down`}
                        className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        ↓ Down
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(stat)}
                        className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/60"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget(stat);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-100 dark:hover:bg-rose-900/60"
                      >
                        Remove
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {/* Add / Edit Modal */}
      {isFormModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stat-modal-title"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 id="stat-modal-title" className="text-lg font-extrabold">
                {editingStat ? 'Edit Impact Statistic' : 'Add Impact Statistic'}
              </h3>
              <button
                type="button"
                onClick={closeFormModal}
                disabled={isSaving}
                className="text-sm font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            {formSubmitError && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {formSubmitError}
              </div>
            )}

            <form onSubmit={handleSave} noValidate className="space-y-4">
              <div>
                <label htmlFor="stat-label" className="block text-xs font-bold mb-1">
                  Label <span className="text-rose-600">*</span>
                </label>
                <input
                  id="stat-label"
                  type="text"
                  value={formState.label}
                  onChange={(e) => setFormState((s) => ({ ...s, label: e.target.value }))}
                  placeholder="e.g. Beneficiaries Reached"
                  aria-invalid={Boolean(formErrors.label)}
                  className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {formErrors.label && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {formErrors.label}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="stat-prefix" className="block text-xs font-bold mb-1">
                    Prefix
                  </label>
                  <input
                    id="stat-prefix"
                    type="text"
                    value={formState.prefix}
                    onChange={(e) => setFormState((s) => ({ ...s, prefix: e.target.value }))}
                    placeholder="e.g. LKR "
                    aria-invalid={Boolean(formErrors.prefix)}
                    className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  {formErrors.prefix && (
                    <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                      {formErrors.prefix}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="stat-value" className="block text-xs font-bold mb-1">
                    Numeric Value <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="stat-value"
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={formState.metricValue}
                    onChange={(e) => setFormState((s) => ({ ...s, metricValue: e.target.value }))}
                    placeholder="e.g. 1250"
                    aria-invalid={Boolean(formErrors.metricValue)}
                    className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  {formErrors.metricValue && (
                    <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                      {formErrors.metricValue}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="stat-suffix" className="block text-xs font-bold mb-1">
                    Suffix
                  </label>
                  <input
                    id="stat-suffix"
                    type="text"
                    value={formState.suffix}
                    onChange={(e) => setFormState((s) => ({ ...s, suffix: e.target.value }))}
                    placeholder="e.g. +"
                    aria-invalid={Boolean(formErrors.suffix)}
                    className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  {formErrors.suffix && (
                    <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                      {formErrors.suffix}
                    </p>
                  )}
                </div>
              </div>

              {previewText && (
                <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 px-3 py-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-500 dark:text-zinc-400">
                    Counter Preview
                  </span>
                  <span className="text-lg font-extrabold text-[#7A0000] dark:text-[#F5B800] tabular-nums">
                    {previewText}
                  </span>
                </div>
              )}

              <div>
                <label htmlFor="stat-source" className="block text-xs font-bold mb-1">
                  Source Note / Reference{' '}
                  {formState.isVerified && <span className="text-rose-600">*</span>}
                </label>
                <textarea
                  id="stat-source"
                  rows={2}
                  value={formState.sourceReference}
                  onChange={(e) => setFormState((s) => ({ ...s, sourceReference: e.target.value }))}
                  placeholder="e.g. Annual Club Service Report 2025/2026 (Secretary verified)"
                  aria-invalid={Boolean(formErrors.sourceReference)}
                  className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {formErrors.sourceReference && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {formErrors.sourceReference}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="stat-period" className="block text-xs font-bold mb-1">
                    Reporting Period (optional)
                  </label>
                  <input
                    id="stat-period"
                    type="text"
                    value={formState.reportingPeriod}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, reportingPeriod: e.target.value }))
                    }
                    placeholder="e.g. 2025–2026"
                    className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label htmlFor="stat-icon" className="block text-xs font-bold mb-1">
                    Icon
                  </label>
                  <select
                    id="stat-icon"
                    value={formState.iconName}
                    onChange={(e) => setFormState((s) => ({ ...s, iconName: e.target.value }))}
                    className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {ICON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.isVerified}
                    onChange={(e) => setFormState((s) => ({ ...s, isVerified: e.target.checked }))}
                    className="h-4 w-4 rounded border-zinc-300 text-blue-900 focus:ring-blue-600"
                  />
                  <span>Club-verified</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.isActive}
                    onChange={(e) => setFormState((s) => ({ ...s, isActive: e.target.checked }))}
                    className="h-4 w-4 rounded border-zinc-300 text-blue-900 focus:ring-blue-600"
                  />
                  <span>Active on homepage</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={closeFormModal}
                  disabled={isSaving}
                  className="px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-sm font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  data-testid="save-statistic-button"
                  className="px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-950 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {isSaving ? 'Saving...' : editingStat ? 'Save Changes' : 'Add Statistic'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-stat-title"
          aria-describedby="delete-stat-desc"
          data-testid="delete-statistic-dialog"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl p-6">
            <h3
              id="delete-stat-title"
              className="text-lg font-extrabold text-zinc-900 dark:text-white"
            >
              Remove Impact Statistic?
            </h3>
            <p id="delete-stat-desc" className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              Are you sure you want to permanently remove{' '}
              <strong className="text-zinc-900 dark:text-white">{deleteTarget.label}</strong> (
              {deleteTarget.metricValue.toLocaleString('en-US')}) from the homepage? This action
              cannot be undone.
            </p>
            {deleteError && (
              <p
                role="alert"
                className="mt-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {deleteError}
              </p>
            )}
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!isDeleting) {
                    setDeleteTarget(null);
                    setDeleteError(null);
                  }
                }}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-sm font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                data-testid="confirm-delete-statistic-button"
                className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-sm font-semibold disabled:opacity-60"
              >
                {isDeleting ? 'Removing...' : 'Confirm Remove'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
