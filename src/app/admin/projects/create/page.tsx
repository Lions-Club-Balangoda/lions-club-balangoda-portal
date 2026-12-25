'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { UserRole } from '../../../../types/rbac';
import { AdminSidebar } from '../../../../components/admin/AdminSidebar';
import { AdminHeader } from '../../../../components/admin/AdminHeader';
import { ProjectForm } from '../../../../components/admin/ProjectForm';

interface AuthSessionUser {
  userId: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export default function AdminProjectCreatePage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<AuthSessionUser | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  // 1. Session verification
  useEffect(() => {
    let isMounted = true;
    async function checkAuth() {
      try {
        const res = await fetch('/api/auth/me');
        if (!res.ok) {
          router.push('/admin/login?redirect=/admin/projects/create');
          return;
        }
        const data = await res.json();
        if (data.success && data.user) {
          if (isMounted) setCurrentUser(data.user);
        } else {
          router.push('/admin/login?redirect=/admin/projects/create');
        }
      } catch {
        router.push('/admin/login?redirect=/admin/projects/create');
      } finally {
        if (isMounted) setIsLoadingAuth(false);
      }
    }
    void checkAuth();
    return () => {
      isMounted = false;
    };
  }, [router]);

  const handleSignOut = async () => {
    try {
      const res = await fetch('/api/admin/auth/logout', { method: 'POST' });
      if (!res.ok) return;
      router.push('/');
    } catch {
      // Do not redirect on failed server-side logout
    }
  };

  if (isLoadingAuth) {
    return (
      <div
        data-testid="admin-auth-loading"
        className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-zinc-950"
      >
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-amber-500 border-t-transparent" />
          <p className="text-sm font-semibold text-zinc-600 dark:text-zinc-400">
            Verifying officer session...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex flex-col md:flex-row">
      <AdminSidebar
        role={currentUser?.role}
        currentPath="/admin/projects"
        isMobileOpen={isMobileNavOpen}
        onCloseMobile={() => setIsMobileNavOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <AdminHeader
          user={currentUser}
          pageTitle="Create Project"
          onToggleMobile={() => setIsMobileNavOpen((prev) => !prev)}
          onSignOut={handleSignOut}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-4xl w-full mx-auto">
          {/* Breadcrumb Navigation */}
          <nav aria-label="Breadcrumb" className="mb-4">
            <ol className="flex items-center gap-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              <li>
                <Link href="/admin" className="hover:text-amber-600 transition-colors">
                  Dashboard
                </Link>
              </li>
              <li>/</li>
              <li>
                <Link href="/admin" className="hover:text-amber-600 transition-colors">
                  Projects
                </Link>
              </li>
              <li>/</li>
              <li className="text-zinc-900 dark:text-white font-bold" aria-current="page">
                New Project
              </li>
            </ol>
          </nav>

          {/* Page Heading */}
          <div className="mb-6">
            <h2 className="text-xl sm:text-2xl font-black text-zinc-900 dark:text-white tracking-tight">
              Create New Community Project
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Add a verified community service project to the Lions Club of Balangoda portal
              archive.
            </p>
          </div>

          {/* Form */}
          <ProjectForm mode="create" currentUser={currentUser} onSuccessRedirect="/admin" />
        </main>
      </div>
    </div>
  );
}
