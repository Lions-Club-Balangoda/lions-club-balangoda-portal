'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import type { UserRole } from '../../types/rbac';
import {
  getPermittedAdminNavItems,
  isAdminRouteActive,
  type AdminNavItem,
} from '../../data/admin-navigation';
import { AdminNavIcon, CloseIcon, ExternalLinkIcon } from './AdminIcons';

export interface AdminSidebarProps {
  role?: UserRole | null;
  currentPath: string;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function AdminSidebar({
  role = 'ADMIN',
  currentPath,
  isMobileOpen = false,
  onCloseMobile,
}: AdminSidebarProps) {
  const navItems: AdminNavItem[] = getPermittedAdminNavItems(role);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isMobileOpen && onCloseMobile) {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between">
      <div>
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <Link
            href="/admin"
            className="flex items-center gap-3 group focus-visible:outline-2 focus-visible:outline-[#F5B800] rounded-lg"
            aria-label="Lions Club Admin Portal"
          >
            <span
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#7A0000] ring-2 ring-[#F5B800] font-extrabold text-sm text-[#F5B800] shadow-xs transition-transform group-hover:scale-105"
              aria-hidden="true"
            >
              LC
            </span>
            <div className="flex flex-col">
              <span className="font-extrabold text-sm tracking-tight text-[#7A0000] dark:text-white">
                Lions Balangoda
              </span>
              <span className="text-[10px] font-bold text-[#9A6F00] dark:text-[#F5B800] uppercase tracking-[0.14em]">
                CMS Portal
              </span>
            </div>
          </Link>

          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="md:hidden p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none"
              aria-label="Close navigation menu"
            >
              <CloseIcon className="w-5 h-5" />
            </button>
          )}
        </div>

        <nav aria-label="Admin Navigation" className="p-3 space-y-1">
          <p className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Management Modules
          </p>
          {navItems.map((item) => {
            const isActive = isAdminRouteActive(currentPath, item.href);
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={onCloseMobile}
                data-testid={`admin-nav-${item.id}`}
                aria-current={isActive ? 'page' : undefined}
                className={`flex items-start gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#7A0000] text-white font-semibold shadow-sm'
                    : 'text-slate-700 hover:text-[#7A0000] hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/70'
                }`}
              >
                <span
                  className={`mt-0.5 flex-shrink-0 ${
                    isActive ? 'text-[#F5B800]' : 'text-slate-400 dark:text-slate-500'
                  }`}
                  aria-hidden="true"
                >
                  <AdminNavIcon icon={item.icon} className="w-5 h-5" />
                </span>
                <div className="flex flex-col flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="truncate">{item.label}</span>
                    {item.requiredRole === 'ADMIN' && (
                      <span
                        className={`ml-2 text-[10px] px-1.5 py-0.5 rounded font-bold ${
                          isActive
                            ? 'bg-[#F5B800] text-[#4A0000]'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Admin
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[11px] truncate mt-0.5 ${
                      isActive ? 'text-white/75' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {item.description}
                  </span>
                </div>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50/70 dark:bg-[#0B1120]/60">
        <Link
          href="/"
          className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-[#7A0000] dark:text-slate-400 dark:hover:text-[#F5B800] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <span>Return to Public Website</span>
          <ExternalLinkIcon className="w-3.5 h-3.5" />
        </Link>
        <div className="px-3 pt-1 text-[11px] text-slate-400 dark:text-slate-500">
          <p className="font-semibold text-slate-600 dark:text-slate-400">Term 2026/2027</p>
          <p>Lions District 306 • Sri Lanka</p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside
        data-testid="admin-desktop-sidebar"
        className="hidden md:flex flex-col w-64 lg:w-72 shrink-0 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A] sticky top-0 h-screen overflow-y-auto"
      >
        {sidebarContent}
      </aside>

      {isMobileOpen && (
        <div
          data-testid="admin-mobile-drawer"
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Admin Navigation Menu"
        >
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative flex flex-col w-4/5 max-w-xs bg-white dark:bg-[#0F172A] h-full shadow-2xl z-10 overflow-y-auto">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
