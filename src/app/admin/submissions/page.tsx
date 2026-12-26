'use client';

import React, { useEffect, useState, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AdminShell, type AdminUserSummary } from '../../../components/admin/AdminShell';
import { useAdminToast } from '../../../components/admin/AdminToast';

interface VolunteerRow {
  applicationId?: string;
  id?: string;
  fullName?: string;
  email?: string;
  phoneNumber?: string;
  areaOfInterest?: string;
  motivationStatement?: string;
  status?: string;
  adminNotes?: string | null;
  submittedAt?: string;
}

interface InquiryRow {
  inquiryId?: string;
  id?: string;
  senderName?: string;
  senderEmail?: string;
  contactNumber?: string | null;
  organizationName?: string | null;
  inquiryType?: string;
  subject?: string;
  messageContent?: string;
  status?: string;
  internalNotes?: string | null;
  submittedAt?: string;
}

const PAGE_SIZE = 10;

const STATUS_BADGE: Record<string, string> = {
  NEW: 'bg-blue-100 text-blue-800',
  IN_PROGRESS: 'bg-amber-100 text-amber-800',
  RESOLVED: 'bg-emerald-100 text-emerald-800',
};

function SubmissionsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useAdminToast();
  const initialTab = searchParams.get('tab') === 'inquiries' ? 'inquiries' : 'volunteers';

  const [user, setUser] = useState<AdminUserSummary | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [tab, setTab] = useState<'volunteers' | 'inquiries'>(initialTab);
  const [volunteers, setVolunteers] = useState<VolunteerRow[]>([]);
  const [inquiries, setInquiries] = useState<InquiryRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & pagination
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  // Detail / Manage modal
  const [selectedVolunteer, setSelectedVolunteer] = useState<VolunteerRow | null>(null);
  const [selectedInquiry, setSelectedInquiry] = useState<InquiryRow | null>(null);
  const [modalStatus, setModalStatus] = useState('NEW');
  const [modalNote, setModalNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'volunteers' | 'inquiries';
    id: string;
    label: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me')
      .then(async (r) => {
        if (!active) return;
        if (!r.ok) {
          router.push('/admin/login?redirect=/admin/submissions');
          return;
        }
        const d = await r.json();
        if (!active) return;
        if (d.success && d.user) setUser(d.user);
        else router.push('/admin/login?redirect=/admin/submissions');
      })
      .catch(() => {
        if (active) router.push('/admin/login?redirect=/admin/submissions');
      })
      .finally(() => {
        if (active) setLoadingAuth(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  const loadData = async (currentUser: AdminUserSummary) => {
    setLoading(true);
    try {
      const volRes = await fetch('/api/admin/submissions/volunteers');
      if (volRes.ok) {
        const d = await volRes.json();
        if (Array.isArray(d.data)) setVolunteers(d.data);
      }

      if (currentUser.role === 'ADMIN') {
        const inqRes = await fetch('/api/admin/submissions/inquiries');
        if (inqRes.ok) {
          const d = await inqRes.json();
          if (Array.isArray(d.data)) setInquiries(d.data);
        }
      }
    } catch {
      showToast('Failed to load submissions.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    let ignore = false;
    (async () => {
      try {
        const volRes = await fetch('/api/admin/submissions/volunteers');
        if (!ignore && volRes.ok) {
          const d = await volRes.json();
          if (Array.isArray(d.data)) setVolunteers(d.data);
        }
        if (user.role === 'ADMIN') {
          const inqRes = await fetch('/api/admin/submissions/inquiries');
          if (!ignore && inqRes.ok) {
            const d = await inqRes.json();
            if (Array.isArray(d.data)) setInquiries(d.data);
          }
        }
      } catch {
        if (!ignore) showToast('Failed to load submissions.', 'error');
      } finally {
        if (!ignore) setLoading(false);
      }
    })();
    return () => {
      ignore = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const matchesDateRange = (isoDate?: string) => {
    if (!isoDate) return true;
    const d = isoDate.slice(0, 10);
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  };

  const filteredVolunteers = useMemo(() => {
    return volunteers
      .filter((v) => {
        if (statusFilter !== 'ALL' && (v.status || 'NEW') !== statusFilter) return false;
        if (!matchesDateRange(v.submittedAt)) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            (v.fullName || '').toLowerCase().includes(q) ||
            (v.email || '').toLowerCase().includes(q) ||
            (v.areaOfInterest || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort(
        (a, b) => new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime()
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volunteers, statusFilter, dateFrom, dateTo, search]);

  const filteredInquiries = useMemo(() => {
    return inquiries
      .filter((i) => {
        if (statusFilter !== 'ALL' && (i.status || 'NEW') !== statusFilter) return false;
        if (!matchesDateRange(i.submittedAt)) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            (i.senderName || '').toLowerCase().includes(q) ||
            (i.senderEmail || '').toLowerCase().includes(q) ||
            (i.subject || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort(
        (a, b) => new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime()
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inquiries, statusFilter, dateFrom, dateTo, search]);

  const activeList = tab === 'volunteers' ? filteredVolunteers : filteredInquiries;
  const totalPages = Math.max(1, Math.ceil(activeList.length / PAGE_SIZE));
  const pagedVolunteers = filteredVolunteers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pagedInquiries = filteredInquiries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openVolunteerModal = (v: VolunteerRow) => {
    setSelectedInquiry(null);
    setSelectedVolunteer(v);
    setModalStatus(v.status || 'NEW');
    setModalNote(v.adminNotes || '');
  };

  const openInquiryModal = (i: InquiryRow) => {
    setSelectedVolunteer(null);
    setSelectedInquiry(i);
    setModalStatus(i.status || 'NEW');
    setModalNote(i.internalNotes || '');
  };

  const handleSaveDetail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setIsSaving(true);

    try {
      if (selectedVolunteer) {
        const id = selectedVolunteer.applicationId || selectedVolunteer.id;
        const res = await fetch(`/api/admin/submissions/volunteers/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: modalStatus, adminNotes: modalNote }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          showToast(data.error || 'Failed to update volunteer submission.', 'error');
          return;
        }
        setSelectedVolunteer(null);
        showToast('Volunteer submission updated.', 'success');
        await loadData(user);
      } else if (selectedInquiry) {
        const id = selectedInquiry.inquiryId || selectedInquiry.id;
        const res = await fetch(`/api/admin/submissions/inquiries/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: modalStatus, internalNotes: modalNote }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          showToast(data.error || 'Failed to update inquiry submission.', 'error');
          return;
        }
        setSelectedInquiry(null);
        showToast('Inquiry submission updated.', 'success');
        await loadData(user);
      }
    } catch {
      showToast('Network error while saving submission.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !user) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/admin/submissions/${deleteTarget.kind}/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to delete submission.', 'error');
        return;
      }
      setDeleteTarget(null);
      showToast('Submission deleted.', 'success');
      await loadData(user);
    } catch {
      showToast('Network error while deleting submission.', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  if (loadingAuth || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-sm font-medium text-slate-600">Verifying officer session...</div>
      </div>
    );
  }

  return (
    <AdminShell user={user}>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900">Submissions &amp; Inquiries</h1>
        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setTab('volunteers')}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                tab === 'volunteers'
                  ? 'bg-white text-blue-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Volunteers ({filteredVolunteers.length})
            </button>
            {user.role === 'ADMIN' && (
              <button
                type="button"
                onClick={() => setTab('inquiries')}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                  tab === 'inquiries'
                    ? 'bg-white text-blue-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Inquiries ({filteredInquiries.length})
              </button>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, email, or topic..."
            className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-900 focus:outline-none"
          />
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by status"
            className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white focus:border-blue-900 focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="NEW">New</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            aria-label="From date"
            className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-900 focus:outline-none"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            aria-label="To date"
            className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-900 focus:outline-none"
          />
        </div>

        {/* List */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            Loading submissions...
          </div>
        ) : activeList.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            No submissions found matching your filters.
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Applicant / Sender</th>
                    <th className="px-4 py-3 font-semibold">
                      {tab === 'volunteers' ? 'Interest Area' : 'Subject'}
                    </th>
                    <th className="px-4 py-3 font-semibold">Submitted</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tab === 'volunteers'
                    ? pagedVolunteers.map((v) => {
                        const id = v.applicationId || v.id || '';
                        const st = v.status || 'NEW';
                        return (
                          <tr key={id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">{v.fullName}</div>
                              <div className="text-xs text-slate-500">{v.email}</div>
                            </td>
                            <td className="px-4 py-3 text-slate-700">{v.areaOfInterest || '—'}</td>
                            <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                              {v.submittedAt ? v.submittedAt.slice(0, 10) : '—'}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  STATUS_BADGE[st] || 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {st}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openVolunteerModal(v)}
                                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                Manage
                              </button>
                              {user.role === 'ADMIN' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteTarget({
                                      kind: 'volunteers',
                                      id,
                                      label: v.fullName || 'this volunteer submission',
                                    })
                                  }
                                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                                >
                                  Delete
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    : pagedInquiries.map((i) => {
                        const id = i.inquiryId || i.id || '';
                        const st = i.status || 'NEW';
                        return (
                          <tr key={id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">{i.senderName}</div>
                              <div className="text-xs text-slate-500">{i.senderEmail}</div>
                            </td>
                            <td className="px-4 py-3 text-slate-700">{i.subject || '—'}</td>
                            <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                              {i.submittedAt ? i.submittedAt.slice(0, 10) : '—'}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  STATUS_BADGE[st] || 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {st}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openInquiryModal(i)}
                                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                Manage
                              </button>
                              {user.role === 'ADMIN' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteTarget({
                                      kind: 'inquiries',
                                      id,
                                      label: i.senderName || 'this inquiry',
                                    })
                                  }
                                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                                >
                                  Delete
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
                <span>
                  Page {page} of {totalPages}
                </span>
                <div className="space-x-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-300 px-3 py-1 font-semibold disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-lg border border-slate-300 px-3 py-1 font-semibold disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Detail / Manage Modal */}
      {(selectedVolunteer || selectedInquiry) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl my-8">
            <h2 className="text-lg font-bold text-slate-900">
              {selectedVolunteer ? 'Volunteer Application' : 'Inquiry Details'}
            </h2>
            <div className="mt-3 space-y-2 text-sm text-slate-700 bg-slate-50 rounded-xl p-4">
              {selectedVolunteer ? (
                <>
                  <p>
                    <strong>Name:</strong> {selectedVolunteer.fullName}
                  </p>
                  <p>
                    <strong>Email:</strong> {selectedVolunteer.email}
                  </p>
                  <p>
                    <strong>Phone:</strong> {selectedVolunteer.phoneNumber || '—'}
                  </p>
                  <p>
                    <strong>Interest:</strong> {selectedVolunteer.areaOfInterest || '—'}
                  </p>
                  <p>
                    <strong>Motivation:</strong> {selectedVolunteer.motivationStatement || '—'}
                  </p>
                </>
              ) : selectedInquiry ? (
                <>
                  <p>
                    <strong>Sender:</strong> {selectedInquiry.senderName}
                  </p>
                  <p>
                    <strong>Email:</strong> {selectedInquiry.senderEmail}
                  </p>
                  <p>
                    <strong>Subject:</strong> {selectedInquiry.subject}
                  </p>
                  <p>
                    <strong>Message:</strong> {selectedInquiry.messageContent}
                  </p>
                </>
              ) : null}
            </div>

            <form onSubmit={handleSaveDetail} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={modalStatus}
                  onChange={(e) => setModalStatus(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="NEW">New</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="RESOLVED">Resolved</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Officer Note
                </label>
                <textarea
                  rows={3}
                  value={modalNote}
                  onChange={(e) => setModalNote(e.target.value)}
                  placeholder="Add follow-up notes..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedVolunteer(null);
                    setSelectedInquiry(null);
                  }}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-xl bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : 'Save Changes'}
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
              Are you sure you want to permanently delete the submission from{' '}
              <span className="font-semibold text-slate-900">{deleteTarget.label}</span>? This
              action cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}

export default function AdminSubmissionsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <div className="text-sm font-medium text-slate-600">Loading submissions...</div>
        </div>
      }
    >
      <SubmissionsContent />
    </Suspense>
  );
}
