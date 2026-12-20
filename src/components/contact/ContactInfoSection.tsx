import React from 'react';
import { resolveContactViewModel } from '../../lib/about-contact.ts';
import type { VerifiedContactInput } from '../../types/about-contact.ts';
import { VERIFIED_CLUB_CONTACT_INFO } from '../../data/club-about-contact.ts';

interface ContactInfoSectionProps {
  contact?: VerifiedContactInput;
}

export function ContactInfoSection({
  contact = VERIFIED_CLUB_CONTACT_INFO,
}: ContactInfoSectionProps) {
  const model = resolveContactViewModel(contact);
  const hasAnyContactDetail =
    model.hasAddress ||
    model.hasEmail ||
    model.hasPhone ||
    model.hasOfficeHours ||
    model.hasCoordinates;

  return (
    <section
      aria-labelledby="secretariat-heading"
      className="rounded-3xl bg-blue-950 text-zinc-100 p-6 sm:p-8 shadow-xl border border-blue-900/60 dark:bg-zinc-900 dark:border-zinc-800 w-full min-w-0"
    >
      {model.motto && (
        <span className="inline-block rounded-full bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300 border border-amber-500/30 mb-3">
          Motto: &ldquo;{model.motto}&rdquo;
        </span>
      )}

      <h2
        id="secretariat-heading"
        className="text-xl sm:text-2xl font-extrabold text-white tracking-tight"
      >
        {model.clubName ?? 'Club Secretariat'}
      </h2>

      {model.district && <p className="mt-1.5 text-sm text-zinc-300">{model.district}</p>}

      {hasAnyContactDetail ? (
        <address className="not-italic mt-6 space-y-5 text-sm text-zinc-200">
          {model.hasAddress && (
            <div className="flex items-start gap-3">
              <svg
                className="h-5 w-5 text-amber-400 shrink-0 mt-0.5"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z"
                />
              </svg>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                  Secretariat Address
                </p>
                <p className="mt-0.5 leading-relaxed">
                  {model.address && (
                    <>
                      {model.address}
                      <br />
                    </>
                  )}
                  {[model.city, model.country].filter(Boolean).join(', ')}
                </p>
                {model.hasCoordinates && model.mapsHref && (
                  <a
                    href={model.mapsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-block text-xs font-semibold text-amber-300 hover:text-amber-200 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 rounded-sm"
                  >
                    View location on map
                  </a>
                )}
              </div>
            </div>
          )}

          {model.hasEmail && model.mailtoHref && model.email && (
            <div className="flex items-start gap-3">
              <svg
                className="h-5 w-5 text-amber-400 shrink-0 mt-0.5"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75"
                />
              </svg>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                  Official Email
                </p>
                <a
                  href={model.mailtoHref}
                  aria-label={`Email ${model.clubName ?? 'club'} at ${model.email}`}
                  className="mt-0.5 inline-block text-amber-300 hover:text-amber-200 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 rounded-sm break-all"
                >
                  {model.email}
                </a>
              </div>
            </div>
          )}

          {model.hasPhone && model.telHref && model.phone && (
            <div className="flex items-start gap-3">
              <svg
                className="h-5 w-5 text-amber-400 shrink-0 mt-0.5"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z"
                />
              </svg>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                  Official Telephone
                </p>
                <a
                  href={model.telHref}
                  aria-label={`Call ${model.clubName ?? 'club'} on ${model.phone}`}
                  className="mt-0.5 inline-block text-amber-300 hover:text-amber-200 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 rounded-sm"
                >
                  {model.phone}
                </a>
              </div>
            </div>
          )}

          {model.hasOfficeHours && model.officeHours && (
            <div className="flex items-start gap-3">
              <svg
                className="h-5 w-5 text-amber-400 shrink-0 mt-0.5"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                  Office Hours
                </p>
                <p className="mt-0.5 leading-relaxed">{model.officeHours}</p>
              </div>
            </div>
          )}
        </address>
      ) : (
        <p className="mt-6 rounded-xl bg-white/5 border border-white/10 p-4 text-sm text-zinc-200 leading-relaxed">
          Verified secretariat contact details are currently being updated. Please check back soon.
        </p>
      )}
    </section>
  );
}
