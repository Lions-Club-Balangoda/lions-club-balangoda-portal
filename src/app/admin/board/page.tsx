'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import type { UserRole } from '../../../types/rbac';
import type { BoardTerm, ExecutiveMember, MemberStatus } from '../../../types/board';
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

interface MemberFormState {
  fullName: string;
  designation: string;
  termId: string;
  lionTitle: string;
  bio: string;
  profileImageUrl: string;
  contactEmail: string;
  contactPhone: string;
  displayOrder: string;
  status: MemberStatus;
}

const EMPTY_FORM: MemberFormState = {
  fullName: '',
  designation: '',
  termId: '2025-2026',
  lionTitle: 'Lion',
  bio: '',
  profileImageUrl: '',
  contactEmail: '',
  contactPhone: '',
  displayOrder: '0',
  status: 'ACTIVE',
};

export default function AdminBoardPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<AuthSessionUser | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  const [members, setMembers] = useState<ExecutiveMember[]>([]);
  const [terms, setTerms] = useState<BoardTerm[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedTermFilter, setSelectedTermFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Add/Edit Modal
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<ExecutiveMember | null>(null);
  const [formState, setFormState] = useState<MemberFormState>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [formSubmitError, setFormSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<ExecutiveMember | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Toast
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
          router.push('/admin/login?redirect=/admin/board');
          return;
        }
        const data = await res.json();
        if (data.success && data.user) {
          if (isMounted) setCurrentUser(data.user);
        } else {
          router.push('/admin/login?redirect=/admin/board');
        }
      } catch {
        router.push('/admin/login?redirect=/admin/board');
      } finally {
        if (isMounted) setIsLoadingAuth(false);
      }
    }
    void checkAuth();
    return () => {
      isMounted = false;
    };
  }, [router]);

  const fetchBoardData = async () => {
    setIsLoadingData(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/admin/board');
      if (!res.ok) {
        throw new Error('Failed to load board records');
      }
      const data = await res.json();
      if (data.success) {
        setMembers(Array.isArray(data.data) ? data.data : []);
        setTerms(Array.isArray(data.terms) ? data.terms : []);
      }
    } catch {
      setLoadError('Could not load executive board records. Please try again.');
    } finally {
      setIsLoadingData(false);
    }
  };

  useEffect(() => {
    if (!currentUser) return;
    let ignore = false;

    async function loadInitialBoardData() {
      try {
        const res = await fetch('/api/admin/board');
        if (!res.ok) {
          throw new Error('Failed to load board records');
        }
        const data = await res.json();
        if (!ignore && data.success) {
          setMembers(Array.isArray(data.data) ? data.data : []);
          setTerms(Array.isArray(data.terms) ? data.terms : []);
        }
      } catch {
        if (!ignore) {
          setLoadError('Could not load executive board records. Please try again.');
        }
      } finally {
        if (!ignore) {
          setIsLoadingData(false);
        }
      }
    }

    void loadInitialBoardData();
    return () => {
      ignore = true;
    };
  }, [currentUser]);

  const filteredMembers = useMemo(() => {
    return members.filter((m) => {
      if (selectedTermFilter !== 'ALL' && m.termId !== selectedTermFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          m.fullName.toLowerCase().includes(q) ||
          m.designation.toLowerCase().includes(q) ||
          m.termId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [members, selectedTermFilter, searchQuery]);

  const openAddModal = () => {
    setEditingMember(null);
    const defaultTerm =
      selectedTermFilter !== 'ALL'
        ? selectedTermFilter
        : terms.find((t) => t.isCurrent)?.termId || terms[0]?.termId || '2025-2026';
    setFormState({ ...EMPTY_FORM, termId: defaultTerm });
    setFormErrors({});
    setFormSubmitError(null);
    setPhotoUploadError(null);
    setIsFormModalOpen(true);
  };

  const openEditModal = (member: ExecutiveMember) => {
    setEditingMember(member);
    setFormState({
      fullName: member.fullName,
      designation: member.designation,
      termId: member.termId,
      lionTitle: member.lionTitle || '',
      bio: member.bio || '',
      profileImageUrl: member.profileImageUrl || '',
      contactEmail: member.contactEmail || '',
      contactPhone: member.contactPhone || '',
      displayOrder: String(member.displayOrder ?? 0),
      status: member.status || 'ACTIVE',
    });
    setFormErrors({});
    setFormSubmitError(null);
    setPhotoUploadError(null);
    setIsFormModalOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingPhoto(true);
    setPhotoUploadError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', 'lions-balangoda/board');
      formData.append('altText', formState.fullName || 'Board member photo');

      const res = await fetch('/api/media/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setPhotoUploadError(data.error || 'Photo upload failed.');
      } else {
        setFormState((prev) => ({
          ...prev,
          profileImageUrl: data.secureUrl || data.data?.secureUrl || '',
        }));
      }
    } catch {
      setPhotoUploadError('Network error while uploading photo.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setFormErrors({});
    setFormSubmitError(null);

    const payload = {
      fullName: formState.fullName,
      designation: formState.designation,
      termId: formState.termId,
      lionTitle: formState.lionTitle || null,
      bio: formState.bio || null,
      profileImageUrl: formState.profileImageUrl || null,
      contactEmail: formState.contactEmail || null,
      contactPhone: formState.contactPhone || null,
      displayOrder: Number(formState.displayOrder || 0),
      status: formState.status,
    };

    try {
      const targetId = editingMember?.memberId || editingMember?.id;
      const url = targetId ? `/api/admin/board/${targetId}` : '/api/admin/board';
      const method = targetId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        if (data.errors && typeof data.errors === 'object') {
          setFormErrors(data.errors);
        }
        setFormSubmitError(data.error || 'Failed to save board member.');
        return;
      }

      setIsFormModalOpen(false);
      showToast(editingMember ? 'Board member updated.' : 'Board member added.');
      await fetchBoardData();
    } catch {
      setFormSubmitError('Network error while saving board member.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.memberId || deleteTarget.id;
    if (!targetId) return;

    setIsDeleting(true);
    setDeleteError(null);

    try {
      const res = await fetch(`/api/admin/board/${targetId}`, {
        method: 'DELETE',
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setDeleteError(data.error || 'Failed to delete board member.');
        return;
      }

      setDeleteTarget(null);
      showToast('Board member deleted.');
      await fetchBoardData();
    } catch {
      setDeleteError('Network error while deleting board member.');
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
        currentPath="/admin/board"
        isMobileOpen={isMobileNavOpen}
        onCloseMobile={() => setIsMobileNavOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <AdminHeader
          user={currentUser}
          pageTitle="Executive Board"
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
              <h1 className="text-2xl font-bold text-slate-900">Executive Board Directory</h1>
              <p className="text-sm text-slate-600 mt-1">
                Maintain board member records, designations, display order, and Lionistic terms.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 transition"
            >
              <PlusIcon className="w-4 h-4" />
              Add Board Member
            </button>
          </div>

          {/* Filters */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-6 flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, designation, or term..."
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-900 focus:outline-none"
            />
            <select
              value={selectedTermFilter}
              onChange={(e) => setSelectedTermFilter(e.target.value)}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white focus:border-blue-900 focus:outline-none"
              aria-label="Filter by Lionistic Year"
            >
              <option value="ALL">All Lionistic Years</option>
              {terms.map((t) => (
                <option key={t.termId} value={t.termId}>
                  {t.termLabel} ({t.termId})
                </option>
              ))}
            </select>
          </div>

          {/* Table */}
          {loadError && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800 mb-6">
              {loadError}
            </div>
          )}

          {isLoadingData ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Loading board member records...
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              No board members found matching your filters.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Member</th>
                      <th className="px-4 py-3 font-semibold">Designation</th>
                      <th className="px-4 py-3 font-semibold">Term Year</th>
                      <th className="px-4 py-3 font-semibold">Order</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMembers.map((member) => (
                      <tr key={member.memberId || member.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            {member.profileImageUrl ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={member.profileImageUrl}
                                alt={member.fullName}
                                className="h-9 w-9 rounded-full object-cover border border-slate-200"
                              />
                            ) : (
                              <div className="h-9 w-9 rounded-full bg-blue-100 text-blue-900 flex items-center justify-center text-xs font-bold">
                                {member.fullName.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <div className="font-semibold text-slate-900">
                                {member.lionTitle ? `${member.lionTitle} ` : ''}
                                {member.fullName}
                              </div>
                              {member.contactEmail && (
                                <div className="text-xs text-slate-500">{member.contactEmail}</div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{member.designation}</td>
                        <td className="px-4 py-3 text-slate-700 font-medium">{member.termId}</td>
                        <td className="px-4 py-3 text-slate-600">{member.displayOrder}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              member.status === 'ACTIVE'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {member.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditModal(member)}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                          >
                            Edit
                          </button>
                          {currentUser.role === 'ADMIN' && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(member);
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

      {/* Add / Edit Modal */}
      {isFormModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl my-8">
            <h2 className="text-lg font-bold text-slate-900 mb-4">
              {editingMember ? 'Edit Board Member' : 'Add Board Member'}
            </h2>

            {formSubmitError && (
              <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800">
                {formSubmitError}
              </div>
            )}

            <form onSubmit={handleSaveMember} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Lion Title
                  </label>
                  <input
                    type="text"
                    value={formState.lionTitle}
                    onChange={(e) => setFormState({ ...formState, lionTitle: e.target.value })}
                    placeholder="e.g. Lion, Lion Dr."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  {formErrors.lionTitle && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.lionTitle}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.fullName}
                    onChange={(e) => setFormState({ ...formState, fullName: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  {formErrors.fullName && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.fullName}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Designation *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.designation}
                    onChange={(e) => setFormState({ ...formState, designation: e.target.value })}
                    placeholder="e.g. Club President"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  {formErrors.designation && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.designation}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Term Year (YYYY-YYYY) *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.termId}
                    onChange={(e) => setFormState({ ...formState, termId: e.target.value })}
                    placeholder="2025-2026"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  {formErrors.termId && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.termId}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formState.displayOrder}
                    onChange={(e) => setFormState({ ...formState, displayOrder: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  {formErrors.displayOrder && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.displayOrder}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={formState.status}
                    onChange={(e) =>
                      setFormState({ ...formState, status: e.target.value as MemberStatus })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bio</label>
                <textarea
                  rows={3}
                  value={formState.bio}
                  onChange={(e) => setFormState({ ...formState, bio: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                {formErrors.bio && <p className="mt-1 text-xs text-red-600">{formErrors.bio}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Photo (Upload or URL)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={formState.profileImageUrl}
                    onChange={(e) =>
                      setFormState({ ...formState, profileImageUrl: e.target.value })
                    }
                    placeholder="/uploads/... or https://..."
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <label className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                    {isUploadingPhoto ? 'Uploading...' : 'Upload Photo'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoUpload}
                      className="hidden"
                      disabled={isUploadingPhoto}
                    />
                  </label>
                </div>
                {photoUploadError && (
                  <p className="mt-1 text-xs text-red-600">{photoUploadError}</p>
                )}
                {formErrors.profileImageUrl && (
                  <p className="mt-1 text-xs text-red-600">{formErrors.profileImageUrl}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contact Email (Admin Only)
                  </label>
                  <input
                    type="email"
                    value={formState.contactEmail}
                    onChange={(e) => setFormState({ ...formState, contactEmail: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  {formErrors.contactEmail && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.contactEmail}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    value={formState.contactPhone}
                    onChange={(e) => setFormState({ ...formState, contactPhone: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  {formErrors.contactPhone && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.contactPhone}</p>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-xl bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : editingMember ? 'Save Changes' : 'Add Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Confirm Deletion</h2>
            <p className="mt-2 text-sm text-slate-600">
              Are you sure you want to permanently delete{' '}
              <span className="font-semibold text-slate-900">{deleteTarget.fullName}</span> (
              {deleteTarget.designation}, {deleteTarget.termId})? This action cannot be undone.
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
                {isDeleting ? 'Deleting...' : 'Delete Member'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
