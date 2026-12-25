'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

function sanitizeAdminRedirect(rawRedirect: string | null): string {
  if (!rawRedirect) return '/admin';
  const trimmed = rawRedirect.trim();
  // Allow only relative internal /admin paths (reject protocol-relative //, backslashes, or external URLs)
  if (
    !trimmed.startsWith('/admin') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    trimmed.includes('://')
  ) {
    return '/admin';
  }
  return trimmed;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectPath = sanitizeAdminRedirect(searchParams.get('redirect'));

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    // Client-side validation (WF-AUTH-01)
    if (!email.trim() || !password) {
      setErrorMessage('Please enter both your email address and password.');
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        setErrorMessage(data.message || 'Invalid email or password. Please verify and try again.');
        setPassword('');
        setIsLoading(false);
        return;
      }

      // Successful authentication: navigate to admin dashboard
      router.push(redirectPath);
      router.refresh();
    } catch {
      setErrorMessage('An unexpected connection error occurred. Please try again.');
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md bg-[#fffdfa] p-8 sm:p-10 border border-[#e2d8cb] border-t-4 border-t-[#5a1822]">
      <div className="text-center mb-8">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center border border-[#b08a4e] bg-[#5a1822] text-[#f8f4ee] font-serif text-2xl font-semibold">
          L
        </div>
        <h1 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-[#3e0f16]">
          Officer Portal Sign In
        </h1>
        <p className="mt-1.5 text-xs uppercase tracking-[0.14em] text-[#5c5052]">
          Lions Club of Balangoda CMS
        </p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mb-6 rounded-lg bg-red-50 p-4 border border-red-200 text-sm text-red-700 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300"
        >
          <div className="flex items-center gap-2">
            <span className="font-semibold">Sign in failed:</span>
            <span>{errorMessage}</span>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label
            htmlFor="email"
            className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1"
          >
            Officer Email Address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={isLoading}
            placeholder="officer@balangodalions.org"
            className="w-full rounded-lg border border-zinc-300 px-4 py-2.5 text-zinc-900 placeholder-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:bg-zinc-800 dark:border-zinc-700 dark:text-white disabled:opacity-50"
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1"
          >
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={isLoading}
            placeholder="••••••••••••"
            className="w-full rounded-lg border border-zinc-300 px-4 py-2.5 text-zinc-900 placeholder-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:bg-zinc-800 dark:border-zinc-700 dark:text-white disabled:opacity-50"
          />
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full bg-[#5a1822] px-4 py-3 text-xs font-bold uppercase tracking-[0.14em] text-[#f8f4ee] transition-colors hover:bg-[#73212d] focus:outline-none focus:ring-2 focus:ring-[#b08a4e] focus:ring-offset-2 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {isLoading ? (
            <>
              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              <span>Verifying Credentials...</span>
            </>
          ) : (
            <span>Sign In to CMS</span>
          )}
        </button>
      </form>

      <div className="mt-8 pt-6 border-t border-[#e2d8cb] flex flex-col gap-2 text-center text-xs text-[#5c5052]">
        <Link
          href="/admin/forgot-password"
          className="font-semibold text-[#5a1822] hover:text-[#3e0f16] underline underline-offset-4 decoration-[#b08a4e]"
        >
          Forgot your password?
        </Link>
        <Link
          href="/"
          className="font-medium text-[#5c5052] hover:text-[#3e0f16]"
        >
          &larr; Return to Public Website
        </Link>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <div className="min-h-[80vh] flex items-center justify-center bg-[#f8f4ee] px-4 py-14">
      <Suspense
        fallback={<div className="h-96 w-full max-w-md animate-pulse bg-[#fffdfa] border border-[#e2d8cb]" />}
      >
        <LoginForm />
      </Suspense>
    </div>
  );
}
