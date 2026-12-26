'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AdminShell, type AdminUserSummary } from '../../../components/admin/AdminShell';
import { useAdminToast } from '../../../components/admin/AdminToast';

interface VolunteerRow {
  id: string;
  fullName?: string;
  full_name?: string;
  email?: string;
  phone?: string;
  interestArea?: string;
  interest_area?: string;
  availability?: string;
  status?: string;
  submittedAt?: string;
  submitted_at?: string;
}

interface InquiryRow {
  id: string;
  fullName?: string;
  name?: string;
  email?: string;
  inquiryType?: string;
  inquiry_type?: string;
  subject?: string;
  message?: string;
  status?: string;
  submittedAt?: string;
  createdAt?: string;
  created_at?: string;
}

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
  const [search, setSearch] = useState('');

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

  useEffect(() => {
    if (!user) return;
    let ignore = false;

    const reqs: Array<Promise<void>> = [
      fetch('/api/admin/submissions/volunteers')
        .then(async (r) => {
          if (!r.ok) return;
          const d = await r.json();
          if (!ignore && Array.isArray(d.data)) setVolunteers(d.data);
        })
        .catch(() => {
          if (!ignore) showToast('Failed to load volunteer applications.', 'error');
        }),
    ];

    if (user.role === 'ADMIN') {
      reqs.push(
        fetch('/api/admin/submissions/inquiries')
          .then(async (r) => {
            if (!r.ok) return;
            const d = await r.json();
            if (!ignore && Array.isArray(d.data)) setInquiries(d.data);
          })
          .catch(() => {
            if (!ignore) showToast('Failed to load inquiries.', 'error');
          })
      );
    }

    Promise.allSettled(reqs).finally(() => {
      if (!ignore) setLoading(false);
    });

    return () => {
      ignore = true;
    };
  }, [user, showToast]);

  if (loadingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120]">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-[#7A0000] border-t-[#F5B800]" />
      </div>
    );
  }

  const q = search.trim().toLowerCase();
  const filteredVolunteers = volunteers.filter((v) => {
    if (!q) return true;
    return [v.fullName, v.full_name, v.email, v.interestArea, v.interest_area, v.status]
      .filter(Boolean)
      .some((val) => String(val).toLowerCase().includes(q));
  });

  const filteredInquiries = inquiries.filter((i) => {
    if (!q) return true;
    return [i.fullName, i.name, i.email, i.subject, i.inquiryType, i.inquiry_type, i.status]
      .filter(Boolean)
      .some((val) => String(val).toLowerCase().includes(q));
  });

  const exportUrl =
    tab === 'volunteers'
      ? '/api/admin/submissions/volunteers/export'
      : '/api/admin/submissions/inquiries/export';

  return (
    <AdminShell
      user={user}
      currentPath="/admin/submissions"
      pageTitle="Submissions & Inquiries"
      pageSubtitle="Review volunteer registrations and community messages"
      headerActions={
        (tab === 'volunteers' || user?.role === 'ADMIN') && (
          <a
            href={exportUrl}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
          >
            Export CSV
          </a>
        )
      }
    >
      <div className="space-y-5">
        {/* Filter + Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 gap-1 self-start">
            <button
              type="button"
              onClick={() => setTab('volunteers')}
              className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                tab === 'volunteers'
                  ? 'bg-[#7A0000] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Volunteers ({volunteers.length})
            </button>
            {user?.role === 'ADMIN' && (
              <button
                type="button"
                onClick={() => setTab('inquiries')}
                className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                  tab === 'inquiries'
                    ? 'bg-[#7A0000] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Inquiries ({inquiries.length})
              </button>
            )}
          </div>

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${tab}...`}
            aria-label={`Search ${tab}`}
            className="w-full sm:w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:border-[#7A0000] focus:outline-none focus:ring-2 focus:ring-[#7A0000]/20"
          />
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
          {loading ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Loading submissions...
            </div>
          ) : tab === 'volunteers' ? (
            filteredVolunteers.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No volunteer applications found.
              </div>
            ) : (
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700 text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/70">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Applicant
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Contact
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Interest
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Submitted
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700 bg-white dark:bg-[#0F172A]">
                  {filteredVolunteers.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                        {v.fullName || v.full_name || '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        <div>{v.email || '—'}</div>
                        {v.phone && <div className="text-xs text-slate-400">{v.phone}</div>}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {v.interestArea || v.interest_area || 'General'}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-full bg-[#7A0000]/10 dark:bg-[#F5B800]/15 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#7A0000] dark:text-[#F5B800]">
                          {v.status || 'PENDING'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                        {v.submittedAt || v.submitted_at
                          ? new Date(v.submittedAt || v.submitted_at || '').toLocaleDateString()
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : filteredInquiries.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No community inquiries found.
            </div>
          ) : (
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700 text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/70">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Sender
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Subject / Type
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Date
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700 bg-white dark:bg-[#0F172A]">
                {filteredInquiries.map((i) => (
                  <tr key={i.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {i.fullName || i.name || '—'}
                      </div>
                      <div className="text-xs text-slate-400">{i.email || '—'}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      <div className="font-semibold">{i.subject || 'General Inquiry'}</div>
                      <div className="text-xs text-slate-400">
                        {i.inquiryType || i.inquiry_type || 'GENERAL'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-[#F5B800]/20 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#9A6F00] dark:text-[#F5B800]">
                        {i.status || 'NEW'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {i.submittedAt || i.createdAt || i.created_at
                        ? new Date(
                            i.submittedAt || i.createdAt || i.created_at || ''
                          ).toLocaleDateString()
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AdminShell>
  );
}

export default function AdminSubmissionsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120]">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-[#7A0000] border-t-[#F5B800]" />
        </div>
      }
    >
      <SubmissionsContent />
    </Suspense>
  );
}
