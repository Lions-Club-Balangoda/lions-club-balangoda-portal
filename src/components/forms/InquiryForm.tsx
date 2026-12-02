'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { INQUIRY_TYPES, INQUIRY_TYPE_LABELS } from '../../types/inquiry.ts';
import {
  MAX_CONTACT_NUMBER_LENGTH,
  MAX_MESSAGE_LENGTH,
  MAX_ORGANIZATION_NAME_LENGTH,
  MAX_SENDER_EMAIL_LENGTH,
  MAX_SENDER_NAME_LENGTH,
  MAX_SUBJECT_LENGTH,
} from '../../lib/inquiries-validation.ts';
import { submitInquiryRequest } from '../../lib/inquiries-client.ts';

export function InquiryForm() {
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [inquiryType, setInquiryType] = useState('');
  const [subject, setSubject] = useState('');
  const [messageContent, setMessageContent] = useState('');
  const [website, setWebsite] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [inquiryId, setInquiryId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    // Prevent concurrent double submissions synchronously before state flushes
    if (submittingRef.current || isSubmitting) {
      return;
    }

    setFieldErrors({});
    setGeneralError(null);
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const outcome = await submitInquiryRequest({
        senderName,
        senderEmail,
        contactNumber,
        organizationName,
        inquiryType,
        subject,
        messageContent,
        website,
      });

      if (!outcome.ok) {
        setFieldErrors(outcome.fieldErrors);
        setGeneralError(outcome.generalError);
        return;
      }

      setIsSuccess(true);
      setSuccessMessage(outcome.message);
      setInquiryId(outcome.inquiryId);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setSenderName('');
    setSenderEmail('');
    setContactNumber('');
    setOrganizationName('');
    setInquiryType('');
    setSubject('');
    setMessageContent('');
    setWebsite('');
    setFieldErrors({});
    setGeneralError(null);
    setIsSuccess(false);
    setSuccessMessage(null);
    setInquiryId(null);
  };

  if (isSuccess) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="w-full rounded-3xl bg-white p-6 sm:p-10 shadow-xl border border-zinc-200/80 dark:bg-zinc-900 dark:border-zinc-800 text-center"
      >
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
          <svg
            className="h-9 w-9"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth="2.5"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
        </div>

        <span className="inline-block rounded-full bg-emerald-50 px-3.5 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 mb-3">
          Inquiry Received
        </span>

        <h2 className="text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-white">
          Thank You for Reaching Out
        </h2>

        <p className="mt-3 text-sm sm:text-base text-zinc-600 dark:text-zinc-300 leading-relaxed">
          {successMessage}
        </p>

        {inquiryId && (
          <div className="my-6 inline-flex flex-wrap items-center justify-center gap-2 rounded-xl bg-zinc-50 border border-zinc-200 px-4 py-3 text-xs font-mono text-zinc-700 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-200 max-w-full break-all">
            <span className="text-zinc-500 dark:text-zinc-400">Inquiry Reference ID:</span>
            <span className="font-bold text-blue-900 dark:text-amber-400">{inquiryId}</span>
          </div>
        )}

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleReset}
            className="w-full sm:w-auto rounded-xl border border-zinc-300 px-5 py-3 text-sm font-semibold text-zinc-800 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 transition"
          >
            Submit Another Inquiry
          </button>
          <Link
            href="/projects"
            className="w-full sm:w-auto rounded-xl bg-blue-900 px-5 py-3 text-sm font-semibold text-white shadow-md hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 transition text-center"
          >
            Explore Community Projects
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full rounded-3xl bg-white p-5 sm:p-8 md:p-10 shadow-xl border border-zinc-200/80 dark:bg-zinc-900 dark:border-zinc-800">
      <div className="mb-6">
        <span className="inline-block rounded-full bg-blue-50 px-3.5 py-1 text-xs font-bold text-blue-900 dark:bg-blue-950 dark:text-amber-300 mb-2">
          General &amp; Sponsorship Desk
        </span>
        <h2 className="text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
          Send an Inquiry
        </h2>
        <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Fields marked with <span className="font-semibold text-red-600 dark:text-red-400">*</span>{' '}
          are required. Select <strong>Sponsorship</strong> for corporate or event sponsorship
          proposals.
        </p>
      </div>

      {generalError && (
        <div
          role="alert"
          aria-live="assertive"
          className="mb-6 rounded-xl bg-red-50 p-4 border border-red-200 text-sm text-red-900 dark:bg-red-950/40 dark:border-red-900 dark:text-red-200"
        >
          <p className="font-semibold">Unable to submit inquiry</p>
          <p className="mt-0.5">{generalError}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {/* Honeypot field: hidden from users, keyboard navigation, and assistive technology */}
        <div
          aria-hidden="true"
          className="absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0 pointer-events-none"
        >
          <label htmlFor="website">Website</label>
          <input
            id="website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>

        {/* Full Name */}
        <div>
          <label
            htmlFor="senderName"
            className="block text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5"
          >
            Full Name{' '}
            <span className="text-red-600 dark:text-red-400" aria-hidden="true">
              *
            </span>
            <span className="sr-only"> (required)</span>
          </label>
          <input
            id="senderName"
            name="senderName"
            type="text"
            required
            autoComplete="name"
            maxLength={MAX_SENDER_NAME_LENGTH}
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            disabled={isSubmitting}
            aria-invalid={Boolean(fieldErrors.senderName)}
            aria-describedby={fieldErrors.senderName ? 'senderName-error' : undefined}
            placeholder="e.g. Amaya Perera"
            className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:ring-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-zinc-800 dark:text-white disabled:opacity-50 transition ${
              fieldErrors.senderName
                ? 'border-red-500 focus:border-red-500 focus:ring-red-200 dark:border-red-500'
                : 'border-zinc-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-zinc-700'
            }`}
          />
          {fieldErrors.senderName && (
            <p
              id="senderName-error"
              role="alert"
              className="mt-1.5 text-xs text-red-700 dark:text-red-400 font-medium"
            >
              {fieldErrors.senderName}
            </p>
          )}
        </div>

        {/* Email & Optional Phone */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
          <div>
            <label
              htmlFor="senderEmail"
              className="block text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5"
            >
              Email Address{' '}
              <span className="text-red-600 dark:text-red-400" aria-hidden="true">
                *
              </span>
              <span className="sr-only"> (required)</span>
            </label>
            <input
              id="senderEmail"
              name="senderEmail"
              type="email"
              required
              autoComplete="email"
              maxLength={MAX_SENDER_EMAIL_LENGTH}
              value={senderEmail}
              onChange={(e) => setSenderEmail(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(fieldErrors.senderEmail)}
              aria-describedby={fieldErrors.senderEmail ? 'senderEmail-error' : undefined}
              placeholder="e.g. name@example.com"
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:ring-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-zinc-800 dark:text-white disabled:opacity-50 transition ${
                fieldErrors.senderEmail
                  ? 'border-red-500 focus:border-red-500 focus:ring-red-200 dark:border-red-500'
                  : 'border-zinc-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-zinc-700'
              }`}
            />
            {fieldErrors.senderEmail && (
              <p
                id="senderEmail-error"
                role="alert"
                className="mt-1.5 text-xs text-red-700 dark:text-red-400 font-medium"
              >
                {fieldErrors.senderEmail}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="contactNumber"
              className="block text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5"
            >
              Phone Number{' '}
              <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
                (Optional)
              </span>
            </label>
            <input
              id="contactNumber"
              name="contactNumber"
              type="tel"
              autoComplete="tel"
              maxLength={MAX_CONTACT_NUMBER_LENGTH}
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(fieldErrors.contactNumber)}
              aria-describedby={
                fieldErrors.contactNumber
                  ? 'contactNumber-hint contactNumber-error'
                  : 'contactNumber-hint'
              }
              placeholder="+94 77 123 4567"
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:ring-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-zinc-800 dark:text-white disabled:opacity-50 transition ${
                fieldErrors.contactNumber
                  ? 'border-red-500 focus:border-red-500 focus:ring-red-200 dark:border-red-500'
                  : 'border-zinc-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-zinc-700'
              }`}
            />
            <p id="contactNumber-hint" className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Include country or area code if provided.
            </p>
            {fieldErrors.contactNumber && (
              <p
                id="contactNumber-error"
                role="alert"
                className="mt-1 text-xs text-red-700 dark:text-red-400 font-medium"
              >
                {fieldErrors.contactNumber}
              </p>
            )}
          </div>
        </div>

        {/* Organization Name & Inquiry Type */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
          <div>
            <label
              htmlFor="organizationName"
              className="block text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5"
            >
              Organization Name{' '}
              <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
                (Optional)
              </span>
            </label>
            <input
              id="organizationName"
              name="organizationName"
              type="text"
              autoComplete="organization"
              maxLength={MAX_ORGANIZATION_NAME_LENGTH}
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(fieldErrors.organizationName)}
              aria-describedby={fieldErrors.organizationName ? 'organizationName-error' : undefined}
              placeholder="Company, school, or community group"
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:ring-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-zinc-800 dark:text-white disabled:opacity-50 transition ${
                fieldErrors.organizationName
                  ? 'border-red-500 focus:border-red-500 focus:ring-red-200 dark:border-red-500'
                  : 'border-zinc-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-zinc-700'
              }`}
            />
            {fieldErrors.organizationName && (
              <p
                id="organizationName-error"
                role="alert"
                className="mt-1.5 text-xs text-red-700 dark:text-red-400 font-medium"
              >
                {fieldErrors.organizationName}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="inquiryType"
              className="block text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5"
            >
              Inquiry Type{' '}
              <span className="text-red-600 dark:text-red-400" aria-hidden="true">
                *
              </span>
              <span className="sr-only"> (required)</span>
            </label>
            <select
              id="inquiryType"
              name="inquiryType"
              required
              value={inquiryType}
              onChange={(e) => setInquiryType(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(fieldErrors.inquiryType)}
              aria-describedby={fieldErrors.inquiryType ? 'inquiryType-error' : undefined}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-zinc-900 bg-white focus:outline-none focus:ring-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-zinc-800 dark:text-white disabled:opacity-50 transition ${
                fieldErrors.inquiryType
                  ? 'border-red-500 focus:border-red-500 focus:ring-red-200 dark:border-red-500'
                  : 'border-zinc-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-zinc-700'
              }`}
            >
              <option value="">Select inquiry type...</option>
              {INQUIRY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {INQUIRY_TYPE_LABELS[type]}
                </option>
              ))}
            </select>
            {fieldErrors.inquiryType && (
              <p
                id="inquiryType-error"
                role="alert"
                className="mt-1.5 text-xs text-red-700 dark:text-red-400 font-medium"
              >
                {fieldErrors.inquiryType}
              </p>
            )}
          </div>
        </div>

        {/* Subject (Optional) */}
        <div>
          <label
            htmlFor="subject"
            className="block text-sm font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5"
          >
            Subject{' '}
            <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">(Optional)</span>
          </label>
          <input
            id="subject"
            name="subject"
            type="text"
            maxLength={MAX_SUBJECT_LENGTH}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            disabled={isSubmitting}
            aria-invalid={Boolean(fieldErrors.subject)}
            aria-describedby={fieldErrors.subject ? 'subject-hint subject-error' : 'subject-hint'}
            placeholder="Brief topic for your inquiry"
            className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:ring-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-zinc-800 dark:text-white disabled:opacity-50 transition ${
              fieldErrors.subject
                ? 'border-red-500 focus:border-red-500 focus:ring-red-200 dark:border-red-500'
                : 'border-zinc-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-zinc-700'
            }`}
          />
          <p id="subject-hint" className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Optional. If left blank, a subject matching your inquiry type is assigned automatically.
          </p>
          {fieldErrors.subject && (
            <p
              id="subject-error"
              role="alert"
              className="mt-1 text-xs text-red-700 dark:text-red-400 font-medium"
            >
              {fieldErrors.subject}
            </p>
          )}
        </div>

        {/* Message */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="messageContent"
              className="block text-sm font-semibold text-zinc-800 dark:text-zinc-200"
            >
              Message{' '}
              <span className="text-red-600 dark:text-red-400" aria-hidden="true">
                *
              </span>
              <span className="sr-only"> (required)</span>
            </label>
            <span id="messageContent-limit" className="text-xs text-zinc-500 dark:text-zinc-400">
              {messageContent.length} / {MAX_MESSAGE_LENGTH.toLocaleString('en-US')} characters
            </span>
          </div>
          <textarea
            id="messageContent"
            name="messageContent"
            rows={5}
            required
            maxLength={MAX_MESSAGE_LENGTH}
            value={messageContent}
            onChange={(e) => setMessageContent(e.target.value)}
            disabled={isSubmitting}
            aria-invalid={Boolean(fieldErrors.messageContent)}
            aria-describedby={
              fieldErrors.messageContent
                ? 'messageContent-limit messageContent-error'
                : 'messageContent-limit'
            }
            placeholder="Share your question, sponsorship proposal, or partnership inquiry..."
            className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:ring-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-zinc-800 dark:text-white disabled:opacity-50 transition ${
              fieldErrors.messageContent
                ? 'border-red-500 focus:border-red-500 focus:ring-red-200 dark:border-red-500'
                : 'border-zinc-300 focus:border-blue-600 focus:ring-blue-600/20 dark:border-zinc-700'
            }`}
          />
          {fieldErrors.messageContent && (
            <p
              id="messageContent-error"
              role="alert"
              className="mt-1.5 text-xs text-red-700 dark:text-red-400 font-medium"
            >
              {fieldErrors.messageContent}
            </p>
          )}
        </div>

        {/* Truthful Privacy Assurance */}
        <p className="rounded-xl bg-zinc-50 border border-zinc-200/80 px-4 py-3 text-xs text-zinc-600 dark:bg-zinc-800/60 dark:border-zinc-700 dark:text-zinc-300 leading-relaxed">
          <strong>Privacy Assurance:</strong> Your inquiry details are stored securely and are
          visible only to authorized Lions Club of Balangoda administrators for club correspondence
          and sponsorship review.
        </p>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
          className="w-full rounded-xl bg-blue-900 px-6 py-3.5 text-sm sm:text-base font-bold text-white shadow-lg transition hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {isSubmitting ? (
            <>
              <span
                aria-hidden="true"
                className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
              />
              <span>Submitting Inquiry...</span>
            </>
          ) : (
            <span>Submit Inquiry</span>
          )}
        </button>
      </form>
    </div>
  );
}
