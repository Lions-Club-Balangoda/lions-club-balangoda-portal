'use client';

import React from 'react';
import Link from 'next/link';
import type { UserRole } from '../../types/rbac';
import { ROLE_DEFINITIONS } from '../../types/rbac';
import { MenuIcon, LogoutIcon, ExternalLinkIcon } from './AdminIcons';
import { ThemeToggle } from '../layout/ThemeToggle';

export interface AdminHeaderProps {
  user?: {
    fullName: string;
    role: UserRole;
    email?: string;
  } | null;
  onToggleMobile?: () => void;
  onSignOut?: () => void;
  pageTitle?: string;
}

export function AdminHeader({
  user,
  onToggleMobile,
  onSignOut,
  pageTitle = 'Dashboard Overview',
}: AdminHeaderProps) {
  const roleLabel = user?.role ? ROLE_DEFINITIONS[user.role]?.label || user.role : 'Officer';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-lg px-4 sm:px-6 py-3.5 dark:border-slate-800 dark:bg-[#0F172A]/90 transition-colors">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {onToggleMobile && (
            <button
              type="button"
              onClick={onToggleMobile}
              className="md:hidden p-2 -ml-1 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
              aria-label="Open mobile navigation menu"
            >
              <MenuIcon className="w-6 h-6" />
            </button>
          )}

          <div>
            <h1 className="text-base sm:text-lg font-extrabold text-[#7A0000] dark:text-white leading-tight">
              {pageTitle}
            </h1>
            <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400">
              Lions Club Balangoda • Officer Administration
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#7A0000] dark:hover:text-[#F5B800] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Open public website in new tab"
          >
            <span>Public Site</span>
            <ExternalLinkIcon className="w-3.5 h-3.5" />
          </Link>

          <ThemeToggle />

          {user && (
            <div className="flex items-center gap-2.5 pl-2 sm:border-l sm:border-slate-200 dark:sm:border-slate-700">
              <div
                className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full bg-[#7A0000] font-bold text-xs text-[#F5B800] shadow-xs"
                aria-hidden="true"
              >
                {user.fullName ? user.fullName.charAt(0).toUpperCase() : 'L'}
              </div>
              <div className="flex flex-col text-right sm:text-left">
                <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[130px] sm:max-w-[200px]">
                  {user.fullName || 'Club Officer'}
                </span>
                <div className="flex items-center gap-1 mt-0.5 justify-end sm:justify-start">
                  <span
                    data-testid="user-role-badge"
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold tracking-wide uppercase ${
                      user.role === 'ADMIN'
                        ? 'bg-[#F5B800] text-[#4A0000]'
                        : 'bg-[#7A0000]/10 text-[#7A0000] dark:bg-[#F5B800]/15 dark:text-[#F5B800]'
                    }`}
                  >
                    {roleLabel}
                  </span>
                </div>
              </div>
            </div>
          )}

          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 hover:text-red-800 bg-red-50 hover:bg-red-100 rounded-xl border border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900/40 dark:hover:bg-red-900/40 transition-colors focus:outline-none focus:ring-2 focus:ring-red-500"
              aria-label="Sign out of administrative portal"
            >
              <LogoutIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
