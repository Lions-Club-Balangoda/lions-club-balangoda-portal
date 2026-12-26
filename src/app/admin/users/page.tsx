'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AdminShell, type AdminUserSummary } from '../../../components/admin/AdminShell';
import { useAdminToast } from '../../../components/admin/AdminToast';

interface OfficerAccount {
  userId: string;
  username: string;
  email: string;
  fullName: string;
  role: 'ADMIN' | 'EDITOR';
  isActive: boolean;
  lastLoginAt: string | null;
}

export default function AdminUsersPage() {
  const router = useRouter();
  const { showToast } = useAdminToast();

  const [user, setUser] = useState<AdminUserSummary | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [accounts, setAccounts] = useState<OfficerAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    username: '',
    email: '',
    role: 'EDITOR' as 'ADMIN' | 'EDITOR',
  });

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me')
      .then(async (r) => {
        if (!active) return;
        if (!r.ok) {
          router.push('/admin/login?redirect=/admin/users');
          return;
        }
        const d = await r.json();
        if (!active) return;
        if (d.success && d.user) setUser(d.user);
        else router.push('/admin/login?redirect=/admin/users');
      })
      .catch(() => {
        if (active) router.push('/admin/login?redirect=/admin/users');
      })
      .finally(() => {
        if (active) setLoadingAuth(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!user || user.role !== 'ADMIN') return;
    let ignore = false;
    fetch('/api/admin/users')
      .then(async (r) => {
        if (!r.ok) return;
        const d = await r.json();
        if (!ignore && Array.isArray(d.data)) setAccounts(d.data);
      })
      .catch(() => {
        if (!ignore) showToast('Failed to load officer accounts.', 'error');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [user, showToast]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.message || 'Could not create officer account.', 'error');
        return;
      }
      if (data.data) {
        setAccounts((prev) => [data.data, ...prev]);
      }
      setForm({ fullName: '', username: '', email: '', role: 'EDITOR' });
      setShowModal(false);
      showToast(data.message || 'Officer account created.', 'success');
    } catch {
      showToast('Connection error while creating account.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120]">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-[#7A0000] border-t-[#F5B800]" />
      </div>
    );
  }

  return (
    <AdminShell
      user={user}
      currentPath="/admin/users"
      pageTitle="User Accounts"
      pageSubtitle="Manage club officer accounts and role assignments (Admin only)"
      headerActions={
        user?.role === 'ADMIN' && (
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="rounded-xl bg-[#7A0000] hover:bg-[#5C0000] px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-sm transition-colors"
          >
            + Add Officer
          </button>
        )
      }
    >
      {user?.role !== 'ADMIN' ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-8 text-center">
          <h3 className="text-lg font-extrabold text-amber-900 dark:text-amber-300">
            Administrator Access Required
          </h3>
          <p className="mt-2 text-sm text-amber-800 dark:text-amber-200">
            Only officers with the ADMIN role can view or manage user accounts.
          </p>
        </div>
      ) : loading ? (
        <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          Loading officer accounts...
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
          <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700 text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/70">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Officer
                </th>
                <th className="px-4 py-3 text-left text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Username
                </th>
                <th className="px-4 py-3 text-left text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Role
                </th>
                <th className="px-4 py-3 text-left text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Last Login
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700 bg-white dark:bg-[#0F172A]">
              {accounts.map((acc) => (
                <tr key={acc.userId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-900 dark:text-white">{acc.fullName}</div>
                    <div className="text-xs text-slate-400">{acc.email}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{acc.username}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                        acc.role === 'ADMIN'
                          ? 'bg-[#F5B800] text-[#4A0000]'
                          : 'bg-[#7A0000]/10 text-[#7A0000] dark:bg-[#F5B800]/15 dark:text-[#F5B800]'
                      }`}
                    >
                      {acc.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex rounded-full bg-emerald-100 dark:bg-emerald-950/50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                      {acc.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                    {acc.lastLoginAt ? new Date(acc.lastLoginAt).toLocaleDateString() : 'Never'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-officer-title"
        >
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-xs"
            onClick={() => setShowModal(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] p-6 shadow-2xl">
            <h3
              id="add-officer-title"
              className="text-lg font-extrabold text-slate-900 dark:text-white mb-4"
            >
              Add Officer Account
            </h3>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#7A0000] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Username
                </label>
                <input
                  required
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#7A0000] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#7A0000] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Role
                </label>
                <select
                  value={form.role}
                  onChange={(e) =>
                    setForm({ ...form, role: e.target.value as 'ADMIN' | 'EDITOR' })
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#7A0000] focus:outline-none"
                >
                  <option value="EDITOR">Editor</option>
                  <option value="ADMIN">Administrator</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#7A0000] hover:bg-[#5C0000] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                >
                  {submitting ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
