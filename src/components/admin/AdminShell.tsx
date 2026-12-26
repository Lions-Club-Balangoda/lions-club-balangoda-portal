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
          <Link
            href="/admin/content"
            data-testid="admin-nav-content"
            aria-current={isAdminRouteActive(activePath, '/admin/content') ? 'page' : undefined}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B800] ${
              isAdminRouteActive(activePath, '/admin/content')
                ? 'bg-[#7A0000] text-white shadow-lg shadow-red-900/20'
                : 'bg-white dark:bg-[#0F172A] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <svg
              className={`w-4 h-4 ${
                isAdminRouteActive(activePath, '/admin/content')
                  ? 'text-[#F5B800]'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2}
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M10.343 3.94c.09-.542.56-.94 1.11-.94h1.093c.55 0 1.02.398 1.11.94l.149.894c.07.424.384.764.78.93.398.164.855.142 1.205-.108l.737-.527a1.125 1.125 0 011.45.12l.773.774c.39.389.44 1.002.12 1.45l-.527.737c-.25.35-.272.806-.107 1.204.165.397.505.71.93.78l.893.15c.543.09.94.56.94 1.109v1.094c0 .55-.397 1.02-.94 1.11l-.893.149c-.425.07-.765.383-.93.78-.165.398-.143.854.107 1.204l.527.738c.32.447.269 1.06-.12 1.45l-.774.773a1.125 1.125 0 01-1.449.12l-.738-.527c-.35-.25-.806-.272-1.203-.107-.397.165-.71.505-.781.929l-.149.894c-.09.542-.56.94-1.11.94h-1.094c-.55 0-1.019-.398-1.11-.94l-.148-.894c-.071-.424-.384-.764-.781-.93-.398-.164-.854-.142-1.204.108l-.738.527c-.447.32-1.06.269-1.45-.12l-.773-.774a1.125 1.125 0 01-.12-1.45l.527-.737c.25-.35.273-.806.108-1.204-.165-.397-.505-.71-.93-.78l-.894-.15c-.542-.09-.94-.56-.94-1.109v-1.094c0-.55.398-1.02.94-1.11l.894-.149c.424-.07.765-.383.93-.78.165-.398.143-.854-.108-1.204l-.526-.738a1.125 1.125 0 01.12-1.45l.773-.773a1.125 1.125 0 011.45-.12l.737.527c.35.25.807.272 1.204.107.397-.165.71-.505.78-.929l.15-.894z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
            <span>Site Content</span>
          </Link>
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
