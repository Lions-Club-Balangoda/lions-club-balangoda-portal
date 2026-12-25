'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { UserRole } from '../../../types/rbac';
import type { Project, ContentStatus } from '../../../types/project';
import { AdminSidebar } from '../../../components/admin/AdminSidebar';
import { AdminHeader } from '../../../components/admin/AdminHeader';
import { PlusIcon } from '../../../components/admin/AdminIcons';

interface AuthSessionUser {
  userId: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
}

type SortOption = 'date-desc' | 'date-asc' | 'title-asc' | 'title-desc';

const STATUS_BADGE: Record<ContentStatus, string> = {
  PUBLISHED: 'bg-emerald-100 text-emerald-800',
  DRAFT: 'bg-amber-100 text-amber-800',
  ARCHIVED: 'bg-slate-100 text-slate-700',
};

export default function AdminProjectsListPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<AuthSessionUser | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoadingProjects, setIsLoadingProjects] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ContentStatus>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('date-desc');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    let isMounted = true;
    async function checkAuth() {
      try {
        const res = await fetch('/api/auth/me');
        if (!res.ok) {
          router.push('/admin/login?redirect=/admin/projects');
          return;
        }
        const data = await res.json();
        if (data.success && data.user) {
          if (isMounted) setCurrentUser(data.user);
        } else {
          router.push('/admin/login?redirect=/admin/projects');
        }
      } catch {
        router.push('/admin/login?redirect=/admin/projects');
      } finally {
        if (isMounted) setIsLoadingAuth(false);
      }
    }
    void checkAuth();
    return () => {
      isMounted = false;
    };
  }, [router]);

  const fetchProjects = async () => {
    setIsLoadingProjects(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/admin/projects');
      if (!res.ok) {
        throw new Error('Failed to load projects');
      }
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setProjects(data.data);
      }
    } catch {
      setLoadError('Could not load project records. Please check server connection.');
    } finally {
      setIsLoadingProjects(false);
    }
  };

  useEffect(() => {
    if (!currentUser) return;
    let ignore = false;

    async function loadInitialProjects() {
      try {
        const res = await fetch('/api/admin/projects');
        if (!res.ok) {
          throw new Error('Failed to load projects');
        }
        const data = await res.json();
        if (!ignore && data.success && Array.isArray(data.data)) {
          setProjects(data.data);
        }
      } catch {
        if (!ignore) {
          setLoadError('Could not load project records. Please check server connection.');
        }
      } finally {
        if (!ignore) {
          setIsLoadingProjects(false);
        }
      }
    }

    void loadInitialProjects();
    return () => {
      ignore = true;
    };
  }, [currentUser]);

  const filteredAndSorted = useMemo(() => {
    const filtered = projects.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.location && p.location.toLowerCase().includes(q))
        );
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'title-asc') return a.title.localeCompare(b.title);
      if (sortBy === 'title-desc') return b.title.localeCompare(a.title);
      const dateA = new Date(a.eventDate || a.createdAt || 0).getTime();
      const dateB = new Date(b.eventDate || b.createdAt || 0).getTime();
      return sortBy === 'date-asc' ? dateA - dateB : dateB - dateA;
    });
  }, [projects, statusFilter, searchQuery, sortBy]);

  const handleTogglePublish = async (project: Project) => {
    const nextStatus: ContentStatus = project.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    setBusyId(project.id);
    try {
      const res = await fetch(`/api/admin/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to update project status.', 'error');
        return;
      }
      showToast(
        nextStatus === 'PUBLISHED'
          ? `"${project.title}" is now published.`
          : `"${project.title}" has been unpublished.`
      );
      await fetchProjects();
    } catch {
      showToast('Network error while updating project status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const res = await fetch(`/api/admin/projects/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setDeleteError(data.error || 'Failed to delete project.');
        return;
      }
      const deletedTitle = deleteTarget.title;
      setDeleteTarget(null);
      showToast(`Project "${deletedTitle}" permanently deleted.`);
      await fetchProjects();
    } catch {
      setDeleteError('Network error while deleting project.');
    } finally {
      setIsDeleting(false);
    }
  };

  if (isLoadingAuth || !currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-sm font-medium text-slate-600">Verifying officer session...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <AdminSidebar
        role={currentUser.role}
        currentPath="/admin/projects"
        isMobileOpen={isMobileNavOpen}
        onCloseMobile={() => setIsMobileNavOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <AdminHeader
          user={currentUser}
          pageTitle="Projects"
          onToggleMobile={() => setIsMobileNavOpen(true)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {toast && (
            <div
              role="status"
              className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium shadow-sm border ${
                toast.type === 'success'
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                  : 'bg-red-50 text-red-900 border-red-200'
              }`}
            >
              {toast.text}
            </div>
          )}

          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Community Projects</h1>
              <p className="text-sm text-slate-600 mt-1">
                List, publish, unpublish, edit, and delete club service projects.
              </p>
            </div>
            <Link
              href="/admin/projects/create"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 transition"
            >
              <PlusIcon className="w-4 h-4" />
              New Project
            </Link>
          </div>

          {/* Search, Filter & Sort */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-6 flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, category, or location..."
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-900 focus:outline-none"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ContentStatus)}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white focus:border-blue-900 focus:outline-none"
              aria-label="Filter by status"
            >
              <option value="ALL">All Statuses</option>
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Archived</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white focus:border-blue-900 focus:outline-none"
              aria-label="Sort projects"
            >
              <option value="date-desc">Newest First</option>
              <option value="date-asc">Oldest First</option>
              <option value="title-asc">Title (A–Z)</option>
              <option value="title-desc">Title (Z–A)</option>
            </select>
          </div>

          {loadError && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800 mb-6">
              {loadError}
            </div>
          )}

          {isLoadingProjects ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Loading projects...
            </div>
          ) : filteredAndSorted.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              No projects found matching your filters.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Project</th>
                      <th className="px-4 py-3 font-semibold">Category</th>
                      <th className="px-4 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAndSorted.map((project) => (
                      <tr key={project.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{project.title}</div>
                          {project.location && (
                            <div className="text-xs text-slate-500">{project.location}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{project.category}</td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {project.eventDate}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              STATUS_BADGE[project.status] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {project.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            disabled={busyId === project.id}
                            onClick={() => handleTogglePublish(project)}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition"
                          >
                            {project.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
                          </button>
                          <Link
                            href={`/admin/projects/${project.id}/edit`}
                            className="inline-block rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                          >
                            Edit
                          </Link>
                          {currentUser.role === 'ADMIN' && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(project);
                              }}
                              className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 transition"
                            >
                              Delete
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Explicit Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Confirm Project Deletion</h2>
            <p className="mt-2 text-sm text-slate-600">
              Are you sure you want to permanently delete{' '}
              <span className="font-semibold text-slate-900">&quot;{deleteTarget.title}&quot;</span>
              ? This will also remove its project gallery links and impact metrics. This action
              cannot be undone.
            </p>
            {deleteError && (
              <div className="mt-3 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800">
                {deleteError}
              </div>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Delete Project'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
