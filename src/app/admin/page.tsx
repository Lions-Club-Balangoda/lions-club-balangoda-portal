'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { UserRole } from '../../types/rbac';
import { ROLE_DEFINITIONS } from '../../types/rbac';
import { getPermittedAdminNavItems } from '../../data/admin-navigation';
import { AdminShell } from '../../components/admin/AdminShell';
import {
  AdminNavIcon,
  PlusIcon,
  ProjectsIcon,
  NewsIcon,
  SubmissionsIcon,
  MediaIcon,
  UsersIcon,
  ExternalLinkIcon,
} from '../../components/admin/AdminIcons';

interface AuthSessionUser {
  userId: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
}

interface DashboardMetrics {
  activeProjects: number;
  draftProjects: number;
  publishedNews: number;
  pinnedAnnouncements: number;
  pendingVolunteers: number;
  unresolvedInquiries: number;
}

interface ActivityItem {
  id: string;
  type: 'VOLUNTEER' | 'INQUIRY';
  title: string;
  subtitle: string;
  date: string;
  status: string;
  href: string;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<AuthSessionUser | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);

  const [metrics, setMetrics] = useState<DashboardMetrics>({
    activeProjects: 0,
    draftProjects: 0,
    publishedNews: 0,
    pinnedAnnouncements: 0,
    pendingVolunteers: 0,
    unresolvedInquiries: 0,
  });
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [metricsTrigger, setMetricsTrigger] = useState(0);

  useEffect(() => {
    let isMounted = true;

    async function checkAuth() {
      try {
        const res = await fetch('/api/auth/me');
        if (!isMounted) return;
        if (!res.ok) {
          router.push('/admin/login?redirect=/admin');
          return;
        }
        const data = await res.json();
        if (!isMounted) return;
        if (data.success && data.user) {
          setCurrentUser(data.user);
        } else {
          router.push('/admin/login?redirect=/admin');
        }
      } catch {
        if (isMounted) router.push('/admin/login?redirect=/admin');
      } finally {
        if (isMounted) setIsLoadingAuth(false);
      }
    }

    checkAuth();
    return () => {
      isMounted = false;
    };
  }, [router]);

  const refreshMetrics = useCallback(() => {
    setMetricsLoading(true);
    setMetricsError(null);
    setMetricsTrigger((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    let ignore = false;

    async function loadMetrics() {
      try {
        const requests: Array<Promise<Response>> = [
          fetch('/api/admin/projects'),
          fetch('/api/admin/news'),
          fetch('/api/admin/submissions/volunteers'),
        ];
        if (currentUser?.role === 'ADMIN') {
          requests.push(fetch('/api/admin/submissions/inquiries'));
        }

        const results = await Promise.allSettled(requests);
        if (ignore) return;

        let activeProjects = 0;
        let draftProjects = 0;
        let publishedNews = 0;
        let pinnedAnnouncements = 0;
        let pendingVolunteers = 0;
        let unresolvedInquiries = 0;
        const recent: ActivityItem[] = [];

        const [projRes, newsRes, volRes, inqRes] = results;

        if (projRes?.status === 'fulfilled' && projRes.value.ok) {
          const pData = await projRes.value.json();
          if (Array.isArray(pData.data)) {
            activeProjects = pData.data.filter(
              (p: { status?: string }) => p.status === 'PUBLISHED'
            ).length;
            draftProjects = pData.data.filter(
              (p: { status?: string }) => p.status === 'DRAFT'
            ).length;
          }
        }

        if (newsRes?.status === 'fulfilled' && newsRes.value.ok) {
          const nData = await newsRes.value.json();
          if (Array.isArray(nData.data)) {
            publishedNews = nData.data.filter(
              (n: { status?: string }) => n.status === 'PUBLISHED'
            ).length;
            pinnedAnnouncements = nData.data.filter((n: { isPinned?: boolean }) =>
              Boolean(n.isPinned)
            ).length;
          }
        }

        if (volRes?.status === 'fulfilled' && volRes.value.ok) {
          const vData = await volRes.value.json();
          if (Array.isArray(vData.data)) {
            pendingVolunteers = vData.data.filter(
              (v: { status?: string }) => v.status === 'PENDING'
            ).length;
            for (const v of vData.data.slice(0, 3)) {
              recent.push({
                id: `vol-${v.id}`,
                type: 'VOLUNTEER',
                title: v.fullName || 'Volunteer Applicant',
                subtitle: v.interestArea || v.email || 'Volunteer registration',
                date: v.submittedAt ? new Date(v.submittedAt).toLocaleDateString() : 'Recent',
                status: v.status || 'PENDING',
                href: '/admin/submissions',
              });
            }
          }
        }

        if (inqRes?.status === 'fulfilled' && inqRes.value.ok) {
          const iData = await inqRes.value.json();
          if (Array.isArray(iData.data)) {
            unresolvedInquiries = iData.data.filter(
              (i: { status?: string }) => i.status === 'NEW' || i.status === 'IN_REVIEW'
            ).length;
            for (const i of iData.data.slice(0, 3)) {
              recent.push({
                id: `inq-${i.id}`,
                type: 'INQUIRY',
                title: i.fullName || i.name || 'Community Inquiry',
                subtitle: i.subject || i.inquiryType || i.email || 'General inquiry',
                date:
                  i.submittedAt || i.createdAt
                    ? new Date(i.submittedAt || i.createdAt).toLocaleDateString()
                    : 'Recent',
                status: i.status || 'NEW',
                href: '/admin/submissions?tab=inquiries',
              });
            }
          }
        }

        if (!ignore) {
          setMetrics({
            activeProjects,
            draftProjects,
            publishedNews,
            pinnedAnnouncements,
            pendingVolunteers,
            unresolvedInquiries,
          });
          setActivities(recent.slice(0, 5));
        }
      } catch {
        if (!ignore) {
          setMetricsError('Could not load live metrics. Please try again.');
        }
      } finally {
        if (!ignore) setMetricsLoading(false);
      }
    }

    void loadMetrics();
    return () => {
      ignore = true;
    };
  }, [currentUser, metricsTrigger]);

  const handleSignOut = async () => {
    try {
      const res = await fetch('/api/admin/auth/logout', { method: 'POST' });
      if (!res.ok) return;
      router.push('/');
      router.refresh();
    } catch {
      // Do not redirect on failed server-side logout
    }
  };

  if (isLoadingAuth) {
    return (
      <div
        data-testid="admin-auth-loading"
        className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120]"
      >
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-[#7A0000] border-t-[#F5B800]" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
            Verifying officer session...
          </p>
        </div>
      </div>
    );
  }

  const role = currentUser?.role || 'EDITOR';
  const roleInfo = ROLE_DEFINITIONS[role];
  const permittedNavItems = getPermittedAdminNavItems(role);

  return (
    <AdminShell
      user={currentUser}
      currentPath="/admin"
      pageTitle="Admin Dashboard"
      pageSubtitle="Operational overview of Lions Club of Balangoda content and submissions"
      onSignOut={handleSignOut}
      headerActions={
        <button
          type="button"
          onClick={refreshMetrics}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
        >
          Refresh Counts
        </button>
      }
    >
      <div className="space-y-8">
        {/* Welcome Banner */}
        <section
          data-testid="admin-welcome-banner"
          className="rounded-2xl bg-gradient-to-r from-[#4A0000] via-[#7A0000] to-[#3A0000] p-6 sm:p-8 text-white shadow-md"
        >
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#F5B800] mb-3">
              <span>Lions Club of Balangoda</span>
              <span>•</span>
              <span>Term 2026/2027</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome back, {currentUser?.fullName || 'Officer'}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-white/85 leading-relaxed">
              Signed in as <strong className="text-[#F5B800]">{roleInfo.label}</strong>. Use the
              tabs above or shortcuts below to manage club content, media, and submissions.
            </p>
          </div>
        </section>

        {metricsError && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 px-4 py-3 text-xs font-medium text-amber-900 dark:text-amber-300 flex items-center justify-between">
            <span>{metricsError}</span>
            <button
              type="button"
              onClick={refreshMetrics}
              className="font-bold underline hover:no-underline ml-2"
            >
              Retry
            </button>
          </div>
        )}

        {/* 4 Live Metric Cards */}
        <section aria-labelledby="metrics-heading" className="space-y-3">
          <h3
            id="metrics-heading"
            className="text-xs font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400"
          >
            Live Overview
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Link
              href="/admin/projects"
              data-testid="metric-card-projects"
              className="group rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/50 p-5 hover:border-[#7A0000] dark:hover:border-[#F5B800] transition-all flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Active Projects
                </span>
                <span className="rounded-xl bg-[#7A0000]/10 dark:bg-[#F5B800]/15 p-2 text-[#7A0000] dark:text-[#F5B800]">
                  <ProjectsIcon className="w-5 h-5" />
                </span>
              </div>
              <div className="mt-4">
                <span className="text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {metricsLoading ? '—' : metrics.activeProjects}
                </span>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {metrics.draftProjects} draft{metrics.draftProjects === 1 ? '' : 's'}
                </p>
              </div>
            </Link>

            <Link
              href="/admin/news"
              data-testid="metric-card-news"
              className="group rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/50 p-5 hover:border-[#7A0000] dark:hover:border-[#F5B800] transition-all flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Published News
                </span>
                <span className="rounded-xl bg-[#F5B800]/20 p-2 text-[#9A6F00] dark:text-[#F5B800]">
                  <NewsIcon className="w-5 h-5" />
                </span>
              </div>
              <div className="mt-4">
                <span className="text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {metricsLoading ? '—' : metrics.publishedNews}
                </span>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {metrics.pinnedAnnouncements} pinned
                </p>
              </div>
            </Link>

            <Link
              href="/admin/submissions"
              data-testid="metric-card-volunteers"
              className="group rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/50 p-5 hover:border-[#7A0000] dark:hover:border-[#F5B800] transition-all flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Pending Volunteers
                </span>
                <span className="rounded-xl bg-[#7A0000]/10 dark:bg-[#F5B800]/15 p-2 text-[#7A0000] dark:text-[#F5B800]">
                  <SubmissionsIcon className="w-5 h-5" />
                </span>
              </div>
              <div className="mt-4">
                <span className="text-3xl font-extrabold tabular-nums text-[#7A0000] dark:text-[#F5B800]">
                  {metricsLoading ? '—' : metrics.pendingVolunteers}
                </span>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Awaiting officer review
                </p>
              </div>
            </Link>

            <Link
              href="/admin/submissions?tab=inquiries"
              data-testid="metric-card-inquiries"
              className="group rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/50 p-5 hover:border-[#7A0000] dark:hover:border-[#F5B800] transition-all flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Open Inquiries
                </span>
                <span className="rounded-xl bg-slate-200/80 dark:bg-slate-700 p-2 text-slate-700 dark:text-slate-200">
                  <ExternalLinkIcon className="w-5 h-5" />
                </span>
              </div>
              <div className="mt-4">
                <span className="text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {metricsLoading ? '—' : metrics.unresolvedInquiries}
                </span>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Community &amp; sponsor messages
                </p>
              </div>
            </Link>
          </div>
        </section>

        {/* Quick Actions */}
        <section aria-labelledby="shortcuts-heading" className="space-y-3">
          <h3
            id="shortcuts-heading"
            className="text-xs font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400"
          >
            Quick Actions
          </h3>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/admin/projects/create"
              data-testid="quick-action-new-project"
              className="inline-flex items-center gap-2 rounded-xl bg-[#7A0000] hover:bg-[#5C0000] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors"
            >
              <PlusIcon className="w-4 h-4 text-[#F5B800]" />
              <span>New Project</span>
            </Link>

            <Link
              href="/admin/news/create"
              data-testid="quick-action-new-announcement"
              className="inline-flex items-center gap-2 rounded-xl bg-[#F5B800] hover:bg-[#E0A800] px-4 py-2.5 text-sm font-extrabold text-[#4A0000] shadow-sm transition-colors"
            >
              <PlusIcon className="w-4 h-4" />
              <span>New Announcement</span>
            </Link>

            <Link
              href="/admin/submissions"
              data-testid="quick-action-review-submissions"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
            >
              <SubmissionsIcon className="w-4 h-4" />
              <span>Review Submissions</span>
            </Link>

            <Link
              href="/admin/media"
              data-testid="quick-action-upload-media"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
            >
              <MediaIcon className="w-4 h-4" />
              <span>Upload Media</span>
            </Link>

            {role === 'ADMIN' && (
              <>
                <Link
                  href="/admin/impact-statistics"
                  data-testid="quick-action-impact-statistics"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <span>Edit Impact Statistics</span>
                </Link>
                <Link
                  href="/admin/users"
                  data-testid="quick-action-manage-users"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#141414] dark:bg-slate-700 hover:bg-black dark:hover:bg-slate-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
                >
                  <UsersIcon className="w-4 h-4 text-[#F5B800]" />
                  <span>Manage Users</span>
                </Link>
              </>
            )}
          </div>
        </section>

        {/* Permitted Modules Grid */}
        <section aria-labelledby="modules-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h3
              id="modules-heading"
              className="text-xs font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400"
            >
              Management Modules ({permittedNavItems.length})
            </h3>
            <span className="text-xs text-slate-400 dark:text-slate-500">
              Role: {roleInfo.label}
            </span>
          </div>

          <div
            data-testid="permitted-modules-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            {permittedNavItems
              .filter((item) => item.id !== 'dashboard')
              .map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  data-testid={`module-card-${item.id}`}
                  className="group rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/50 p-5 hover:border-[#7A0000] dark:hover:border-[#F5B800] hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 text-[#7A0000] dark:text-[#F5B800] group-hover:bg-[#7A0000] group-hover:text-white dark:group-hover:bg-[#F5B800] dark:group-hover:text-[#4A0000] transition-colors">
                        <AdminNavIcon icon={item.icon} className="w-5 h-5" />
                      </span>
                      {item.requiredRole === 'ADMIN' && (
                        <span className="rounded-full bg-[#F5B800] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#4A0000]">
                          Admin Only
                        </span>
                      )}
                    </div>
                    <h4 className="text-base font-extrabold text-slate-900 dark:text-white group-hover:text-[#7A0000] dark:group-hover:text-[#F5B800] transition-colors">
                      {item.label}
                    </h4>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between text-xs font-bold text-[#7A0000] dark:text-[#F5B800]">
                    <span>Open {item.label}</span>
                    <span aria-hidden="true">→</span>
                  </div>
                </Link>
              ))}
          </div>
        </section>

        {/* Live Recent Submissions */}
        <section aria-labelledby="activity-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h3
              id="activity-heading"
              className="text-xs font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400"
            >
              Recent Submissions
            </h3>
            <Link
              href="/admin/submissions"
              className="text-xs font-bold text-[#7A0000] dark:text-[#F5B800] hover:underline"
            >
              View all →
            </Link>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            {activities.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {metricsLoading ? 'Loading recent submissions...' : 'No recent submissions yet.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-700">
                {activities.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{item.subtitle}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        {item.date}
                      </span>
                      <span className="rounded-full bg-[#7A0000]/10 dark:bg-[#F5B800]/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#7A0000] dark:text-[#F5B800]">
                        {item.status}
                      </span>
                      <Link
                        href={item.href}
                        className="text-xs font-bold text-[#7A0000] dark:text-[#F5B800] hover:underline"
                      >
                        Open
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </AdminShell>
  );
}
