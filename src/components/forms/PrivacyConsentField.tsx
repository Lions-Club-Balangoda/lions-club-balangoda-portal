'use client';

import React from 'react';
import {
  getPrivacyNoticeContent,
  PRIVACY_NOTICE_VERSION,
  PRIVACY_NOTICE_APPROVED,
  type PrivacyFormContext,
} from '../../lib/privacy.ts';

export interface PrivacyConsentFieldProps {
  /** Unique prefix so multiple forms on a page never collide on HTML ids */
  idPrefix: string;
  /** Form context controls tailored collection/retention explanation */
  context: PrivacyFormContext;
  /** Current checkbox state */
  checked: boolean;
  /** Callback when checkbox toggles */
  onChange: (checked: boolean) => void;
  /** Disable input during submission */
  disabled?: boolean;
  /** Field-level validation error message */
  error?: string;
}

/**
 * Reusable Privacy Notice & Required Consent Checkbox for public forms (LBW-64).
 * Designed for drop-in use on both /volunteer (LBW-51) and /contact InquiryForm (LBW-52).
 */
export function PrivacyConsentField({
  idPrefix,
  context,
  checked,
  onChange,
  disabled = false,
  error,
}: PrivacyConsentFieldProps) {
  const notice = getPrivacyNoticeContent(context);
  const checkboxId = `${idPrefix}-privacy-consent`;
  const noticeId = `${idPrefix}-privacy-notice`;
  const errorId = `${idPrefix}-privacy-consent-error`;

  return (
    <div
      id={noticeId}
      className="rounded-2xl border border-zinc-200 bg-zinc-50/80 p-4 sm:p-5 dark:border-zinc-700 dark:bg-zinc-800/50 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <svg
            className="h-4 w-4 text-blue-900 dark:text-amber-400 shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth="2"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
            />
          </svg>
          <span>{notice.heading}</span>
        </h3>
        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
          {PRIVACY_NOTICE_APPROVED
            ? `Version ${PRIVACY_NOTICE_VERSION}`
            : `Draft ${PRIVACY_NOTICE_VERSION} • Pending club confirmation`}
        </span>
      </div>

      <dl className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
        <div>
          <dt className="inline font-semibold text-zinc-800 dark:text-zinc-100">
            What we collect:{' '}
          </dt>
          <dd className="inline">{notice.whatWeCollect}</dd>
        </div>
        <div>
          <dt className="inline font-semibold text-zinc-800 dark:text-zinc-100">Why: </dt>
          <dd className="inline">{notice.whyWeCollect}</dd>
        </div>
        <div>
          <dt className="inline font-semibold text-zinc-800 dark:text-zinc-100">
            Who can see it:{' '}
          </dt>
          <dd className="inline">{notice.whoCanSeeIt}</dd>
        </div>
        <div>
          <dt className="inline font-semibold text-zinc-800 dark:text-zinc-100">
            Retention &amp; removal:{' '}
          </dt>
          <dd className="inline">{notice.retentionAndRemoval}</dd>
        </div>
      </dl>

      <div className="pt-2 border-t border-zinc-200 dark:border-zinc-700">
        <label
          htmlFor={checkboxId}
          className="flex items-start gap-3 cursor-pointer select-none text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 leading-snug"
        >
          <input
            id={checkboxId}
            name="privacyConsent"
            type="checkbox"
            required
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            disabled={disabled}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${noticeId} ${errorId}` : noticeId}
            className={`mt-0.5 h-4 w-4 rounded border shrink-0 accent-blue-900 focus:outline-none focus:ring-2 disabled:opacity-50 ${
              error
                ? 'border-red-500 focus:ring-red-300'
                : 'border-zinc-400 focus:ring-blue-600/30 dark:border-zinc-500'
            }`}
          />
          <span>
            {notice.checkboxLabel} <span className="text-red-500 font-bold">*</span>
          </span>
        </label>

        {error && (
          <p
            id={errorId}
            role="alert"
            className="mt-1.5 ml-7 text-xs text-red-600 dark:text-red-400 font-medium"
          >
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
