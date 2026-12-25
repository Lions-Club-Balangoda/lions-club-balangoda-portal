'use client';

import React, { Suspense, useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import type { UserRole } from '../../../../../types/rbac';
import type { Project } from '../../../../../types/project';
import { AdminSidebar } from '../../../../../components/admin/AdminSidebar';
import { AdminHeader } from '../../../../../components/admin/AdminHeader';
import { ProjectForm } from '../../../../../components/admin/ProjectForm';

interface AuthSessionUser {
  userId: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
}

function AdminProjectEditContent() {
  const router = useRouter();
  const params = useParams();
  const projectId = typeof params?.id === 'string' ? params.id : '';

  const [currentUser, setCurrentUser] = useState<AuthSessionUser | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  // Project data loading states
  const [project, setProject] = useState<Project | null>(null);
  const [isLoadingProject, setIsLoadingProject] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // 1. Session verification
  useEffect(() => {
    let isMounted = true;
    async function checkAuth() {
      try {
        const res = await fetch('/api/auth/me');
        if (!res.ok) {
          router.push(`/admin/login?redirect=/admin/projects/${projectId}/edit`);
          return;
        }
        const data = await res.json();
        if (data.success && data.user) {
          if (isMounted) setCurrentUser(data.user);
        } else {
          router.push(`/admin/login?redirect=/admin/projects/${projectId}/edit`);
        }
      } catch {
        router.push(`/admin/login?redirect=/admin/projects/${projectId}/edit`);
      } finally {
        if (isMounted) setIsLoadingAuth(false);
      }
    }
    void checkAuth();
    return () => {
      isMounted = false;
    };
  }, [router, projectId]);

  // 2. Load existing project details
  useEffect(() => {
    if (!currentUser || !projectId) return;
    let isMounted = true;

    async function fetchProject() {
      setIsLoadingProject(true);
      setLoadError(null);
      try {
        const res = await fetch(`/api/admin/projects/${projectId}`);
        if (!res.ok) {
          if (res.status === 404) {
            throw new Error('Project not found or may have been deleted.');
          }
          throw new Error('Failed to retrieve project record.');
        }
        const data = await res.json();
        if (isMounted && data.success && data.data) {
          setProject(data.data);
        } else {
          throw new Error(data.error || 'Failed to load project details.');
        }
      } catch (err: unknown) {
        if (isMounted) {
          setLoadError(err instanceof Error ? err.message : 'Error loading project.');
        }
      } finally {
        if (isMounted) setIsLoadingProject(false);
      }
    }

    void fetchProject();
    return () => {
      isMounted = false;
    };
  }, [currentUser, projectId]);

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
          pageTitle="Edit Project"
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
                Edit Project
              </li>
            </ol>
          </nav>

          {/* Page Heading */}
          <div className="mb-6">
            <h2 className="text-xl sm:text-2xl font-black text-zinc-900 dark:text-white tracking-tight">
              Edit Project Details
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Update project narrative, publication status, impact metrics, and event parameters.
            </p>
          </div>

          {isLoadingProject ? (
            <div className="p-12 text-center bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-amber-500 border-t-transparent mx-auto mb-3" />
              <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-400">
                Loading project records...
              </p>
            </div>
          ) : loadError ? (
            <div className="p-8 text-center bg-white dark:bg-zinc-900 rounded-2xl border border-red-200 dark:border-red-900 space-y-4">
              <p className="text-sm font-bold text-red-600 dark:text-red-400">{loadError}</p>
              <Link
                href="/admin"
                className="inline-block px-5 py-2 rounded-xl text-xs font-bold text-blue-900 bg-amber-400 hover:bg-amber-300"
              >
                Return to Dashboard
              </Link>
            </div>
          ) : (
            <ProjectForm
              mode="edit"
              projectId={projectId}
              initialData={project}
              currentUser={currentUser}
              onSuccessRedirect="/admin"
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function AdminProjectEditPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-zinc-50 dark:bg-zinc-950" />}>
      <AdminProjectEditContent />
    </Suspense>
  );
}
