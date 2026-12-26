import React from 'react';

export default function ProjectsLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="min-h-screen bg-slate-50 dark:bg-black py-10 px-4 sm:px-6 lg:px-8"
    >
      <span className="sr-only">Loading community projects...</span>
      <div className="mx-auto max-w-7xl animate-pulse space-y-8">
        <div className="space-y-3">
          <div className="h-8 w-64 rounded-lg bg-slate-200 dark:bg-zinc-800" />
          <div className="h-4 w-96 max-w-full rounded-lg bg-slate-200 dark:bg-zinc-800" />
        </div>
        <div className="h-14 rounded-2xl bg-slate-200 dark:bg-zinc-800" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-80 rounded-2xl bg-slate-200 dark:bg-zinc-800" />
          ))}
        </div>
      </div>
    </div>
  );
}
