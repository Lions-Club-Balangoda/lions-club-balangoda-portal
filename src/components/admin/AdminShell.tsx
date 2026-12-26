'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { UserRole } from '../../types/rbac';
import { ROLE_DEFINITIONS } from '../../types/rbac';
import { getPermittedAdminNavItems, isAdminRouteActive } from '../../data/admin-navigation';
import { AdminNavIcon, ExternalLinkIcon, LogoutIcon } from './AdminIcons';
import { ThemeToggle } from '../layout/ThemeToggle';

export interface AdminUserSummary {
  userId?: string;
  username?: string;
  email?: string;
  fullName: string;
  role: UserRole;
}

export interface AdminShellProps {
  user?: AdminUserSummary | null;
  pageTitle?: string;
  pageSubtitle?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
  currentPath?: string;
  onSignOut?: () => void;
}

export function AdminShell({
  user,
  pageTitle = 'Admin Dashboard',
  pageSubtitle,
  headerActions,
  children,
  currentPath,
  onSignOut,
}: AdminShellProps) {
  const pathname = usePathname() || '/admin';
  const router = useRouter();
  const activePath = currentPath || pathname;
  const role: UserRole = user?.role || 'EDITOR';
  const roleLabel = ROLE_DEFINITIONS[role]?.label || role;
  const navItems = getPermittedAdminNavItems(role);

  const [counts, setCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!user) return;
    let ignore = false;

    async function loadCounts() {
      const next: Record<string, number> = {};
      const fetches: Array<Promise<void>> = [
        fetch('/api/admin/projects')
          .then(async (r) => {
            if (!r.ok) return;
            const d = await r.json();
            if (Array.isArray(d.data)) next.projects = d.data.length;
          })
          .catch(() => {}),
        fetch('/api/admin/news')
          .then(async (r) => {
            if (!r.ok) return;
            const d = await r.json();
            if (Array.isArray(d.data)) next.news = d.data.length;
          })
          .catch(() => {}),
        fetch('/api/admin/board')
          .then(async (r) => {
            if (!r.ok) return;
            const d = await r.json();
            if (Array.isArray(d.data)) next.board = d.data.length;
          })
          .catch(() => {}),
        fetch('/api/admin/submissions/volunteers')
          .then(async (r) => {
            if (!r.ok) return;
            const d = await r.json();
            if (Array.isArray(d.data)) {
              next.submissions = (next.submissions || 0) + d.data.length;
            }
          })
          .catch(() => {}),
      ];

      if (role === 'ADMIN') {
        fetches.push(
          fetch('/api/admin/submissions/inquiries')
            .then(async (r) => {
              if (!r.ok) return;
              const d = await r.json();
              if (Array.isArray(d.data)) {
                next.submissions = (next.submissions || 0) + d.data.length;
              }
            })
            .catch(() => {}),
          fetch('/api/admin/users')
            .then(async (r) => {
              if (!r.ok) return;
              const d = await r.json();
              if (Array.isArray(d.data)) next.users = d.data.length;
            })
            .catch(() => {})
        );
      }

      await Promise.allSettled(fetches);
      if (!ignore) {
        setCounts(next);
      }
    }

    void loadCounts();
    return () => {
      ignore = true;
    };
  }, [user, role]);

  const handleSignOut = async () => {
    if (onSignOut) {
      onSignOut();
      return;
    }
    try {
      const res = await fetch('/api/admin/auth/logout', { method: 'POST' });
      if (!res.ok) return;
      router.push('/');
      router.refresh();
    } catch {
      // Ignore failed logout
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Frosted Top Header (Sabra Leos pattern) */}
      <header className="sticky top-0 z-30 bg-white/85 dark:bg-[#0F172A]/85 backdrop-blur-lg border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#7A0000] ring-2 ring-[#F5B800] font-extrabold text-sm text-[#F5B800] shadow-xs hover:opacity-90 transition-opacity"
              aria-label="Return to Lions Club of Balangoda public website"
              title="Back to public website"
            >
              LC
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold text-[#7A0000] dark:text-white tracking-tight truncate">
                  {pageTitle}
                </h1>
                {user && (
                  <span
                    data-testid="user-role-badge"
                    className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                      role === 'ADMIN'
                        ? 'bg-[#F5B800] text-[#4A0000]'
                        : 'bg-[#7A0000]/10 text-[#7A0000] dark:bg-[#F5B800]/15 dark:text-[#F5B800]'
                    }`}
                  >
                    {roleLabel}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {user?.email || 'Lions Club of Balangoda • Admin CMS'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <span>Public Site</span>
              <ExternalLinkIcon className="w-3.5 h-3.5" />
            </Link>

            <ThemeToggle />

            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 border border-transparent hover:border-red-200 dark:hover:border-red-900/40 transition-colors"
              aria-label="Sign out of administrative portal"
            >
              <LogoutIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6" id="admin-main">
        {/* Horizontal Pill-Tab Bar (Sabra Leos pattern mapped to Next.js multi-route URLs) */}
        <nav
          aria-label="Admin Navigation"
          className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1"
        >
          {navItems.map((item) => {
            const isActive = isAdminRouteActive(activePath, item.href);
            const count = counts[item.id];
            return (
              <Link
                key={item.id}
                href={item.href}
                data-testid={`admin-nav-${item.id}`}
                aria-current={isActive ? 'page' : undefined}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B800] ${
                  isActive
                    ? 'bg-[#7A0000] text-white shadow-lg shadow-red-900/20'
                    : 'bg-white dark:bg-[#0F172A] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <span
                  className={isActive ? 'text-[#F5B800]' : 'text-slate-400 dark:text-slate-500'}
                  aria-hidden="true"
                >
                  <AdminNavIcon icon={item.icon} className="w-4 h-4" />
                </span>
                <span>{item.label}</span>
                {typeof count === 'number' && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-xs font-bold tabular-nums ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Rounded Workspace Card (Sabra Leos pattern) */}
        <div className="bg-white dark:bg-[#0F172A] rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
          {(pageSubtitle || headerActions) && (
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap justify-between items-center gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {pageTitle}
                </h2>
                {pageSubtitle && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {pageSubtitle}
                  </p>
                )}
              </div>
              {headerActions && <div className="flex items-center gap-2">{headerActions}</div>}
            </div>
          )}
          <div className="p-5 sm:p-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
