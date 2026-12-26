import React from 'react';
import Link from 'next/link';

export default function NewsNotFound() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-16 bg-slate-50 dark:bg-black">
      <div
        role="status"
        aria-live="polite"
        className="max-w-lg w-full text-center rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 shadow-sm"
      >
        <p className="text-xs font-bold uppercase tracking-widest text-blue-900 dark:text-blue-400">
          404 — Article Not Found
        </p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900 dark:text-zinc-50">
          News article not found
        </h1>
        <p className="mt-3 text-sm text-slate-600 dark:text-zinc-400">
          This announcement or news article may have been removed or is not yet published.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/news"
            className="w-full sm:w-auto rounded-xl bg-blue-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition"
          >
            Back to News
          </Link>
          <Link
            href="/"
            className="w-full sm:w-auto rounded-xl border border-slate-300 dark:border-zinc-700 px-5 py-2.5 text-sm font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition"
          >
            Go Home
          </Link>
        </div>
      </div>
    </div>
  );
}
