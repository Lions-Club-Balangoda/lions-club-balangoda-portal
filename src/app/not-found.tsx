import React from 'react';
import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16 bg-slate-50 dark:bg-black">
      <div
        role="status"
        aria-live="polite"
        className="max-w-lg w-full text-center rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 sm:p-10 shadow-sm"
      >
        <p className="text-sm font-bold uppercase tracking-widest text-blue-900 dark:text-blue-400">
          404 — Page Not Found
        </p>
        <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-zinc-50">
          We couldn&apos;t find that page
        </h1>
        <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-zinc-400 leading-relaxed">
          The page you are looking for may have been moved, removed, or the link may be incorrect.
        </p>
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl bg-blue-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition"
          >
            Back to Home
          </Link>
          <Link
            href="/projects"
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl border border-slate-300 dark:border-zinc-700 px-6 py-2.5 text-sm font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition"
          >
            Browse Projects
          </Link>
        </div>
      </div>
    </div>
  );
}
