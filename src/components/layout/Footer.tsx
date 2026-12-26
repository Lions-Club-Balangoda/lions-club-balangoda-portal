'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { NAV_ITEMS, CLUB_CONTACT_INFO } from '../../data/navigation';
import { SITE_CONTENT_DEFAULTS, type SiteContentMap } from '../../lib/site-content-defaults';

export function Footer({ initialContent }: { initialContent?: SiteContentMap }) {
  const currentYear = 2026;
  const [content, setContent] = useState<SiteContentMap>(
    initialContent ? { ...SITE_CONTENT_DEFAULTS, ...initialContent } : SITE_CONTENT_DEFAULTS
  );

  useEffect(() => {
    if (initialContent) return;
    let ignore = false;
    fetch('/api/content')
      .then(async (r) => {
        if (!r.ok) return;
        const d = await r.json();
        if (!ignore && d.success && d.data) {
          setContent({ ...SITE_CONTENT_DEFAULTS, ...d.data });
        }
      })
      .catch(() => {
        // Keep default footer copy on transient failure
      });
    return () => {
      ignore = true;
    };
  }, [initialContent]);

  const clubName = content.club_name || CLUB_CONTACT_INFO.clubName;
  const district = content.club_district || CLUB_CONTACT_INFO.district;
  const motto = content.club_motto || CLUB_CONTACT_INFO.motto;
  const email = content.contact_email || CLUB_CONTACT_INFO.email;
  const phone = content.contact_phone || '';
  const address = content.contact_address || CLUB_CONTACT_INFO.address;
  const city = content.contact_city || CLUB_CONTACT_INFO.city;
  const country = content.contact_country || CLUB_CONTACT_INFO.country;
  const description = content.footer_description;
  const affiliation = content.footer_affiliation || 'Lions Clubs International • District 306';

  const socialLinks = [
    { label: 'Facebook', url: content.social_facebook },
    { label: 'Instagram', url: content.social_instagram },
    { label: 'YouTube', url: content.social_youtube },
    { label: 'LinkedIn', url: content.social_linkedin },
    { label: 'WhatsApp', url: content.social_whatsapp },
  ].filter((item) => Boolean(item.url && item.url.trim()));

  return (
    <footer
      role="contentinfo"
      className="w-full bg-white text-slate-700 border-t border-slate-200 dark:bg-[#0B1120] dark:text-slate-300 dark:border-slate-800 transition-colors"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 lg:py-14">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Column 1: Brand Identity */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#7A0000] ring-2 ring-[#F5B800] font-extrabold text-sm text-[#F5B800]"
                aria-hidden="true"
              >
                LC
              </span>
              <div>
                <h2 className="text-sm font-extrabold text-[#7A0000] dark:text-white tracking-tight">
                  {clubName}
                </h2>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#9A6F00] dark:text-[#F5B800]">
                  {district}
                </p>
              </div>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {description}
            </p>
            <div className="inline-flex items-center rounded-full bg-[#7A0000]/8 px-3.5 py-1 text-xs font-bold text-[#7A0000] dark:bg-[#F5B800]/15 dark:text-[#F5B800]">
              Motto: &quot;{motto}&quot;
            </div>
            {socialLinks.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {socialLinks.map((social) => (
                  <a
                    key={social.label}
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center rounded-full border border-slate-200 dark:border-slate-700 px-3 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-[#7A0000] hover:text-[#7A0000] dark:hover:border-[#F5B800] dark:hover:text-[#F5B800] transition-colors"
                  >
                    {social.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Column 2: Quick Navigation */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#7A0000] dark:text-[#F5B800] mb-4">
              Navigation
            </h3>
            <ul className="space-y-2.5">
              {NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm font-medium text-slate-600 hover:text-[#7A0000] dark:text-slate-300 dark:hover:text-[#F5B800] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B800] rounded-sm"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Secretariat Contact */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#7A0000] dark:text-[#F5B800] mb-4">
              Secretariat Contact
            </h3>
            <address className="not-italic space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <div className="flex items-start gap-2.5">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F5B800] text-[#4A0000]"
                  aria-hidden="true"
                >
                  <svg
                    className="h-3.5 w-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2.2}
                    stroke="currentColor"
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
                </span>
                <span className="leading-relaxed">
                  {address}
                  <br />
                  {city}, {country}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F5B800] text-[#4A0000]"
                  aria-hidden="true"
                >
                  <svg
                    className="h-3.5 w-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2.2}
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75"
                    />
                  </svg>
                </span>
                <a
                  href={`mailto:${email}`}
                  className="font-semibold text-[#7A0000] hover:underline dark:text-[#F5B800] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B800] rounded-sm"
                  aria-label={`Send email to ${email}`}
                >
                  {email}
                </a>
              </div>

              {phone && (
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F5B800] text-[#4A0000]"
                    aria-hidden="true"
                  >
                    <svg
                      className="h-3.5 w-3.5"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={2.2}
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z"
                      />
                    </svg>
                  </span>
                  <a
                    href={`tel:${phone.replace(/\s+/g, '')}`}
                    className="font-semibold text-slate-700 hover:text-[#7A0000] dark:text-slate-200 dark:hover:text-[#F5B800]"
                  >
                    {phone}
                  </a>
                </div>
              )}
            </address>
          </div>

          {/* Column 4: Get Involved */}
          <div className="space-y-4">
            <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#7A0000] dark:text-[#F5B800] mb-4">
              Service Pillars
            </h3>
            <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F5B800]" aria-hidden="true" />
                Vision &amp; Healthcare
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F5B800]" aria-hidden="true" />
                Youth Education &amp; Literacy
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F5B800]" aria-hidden="true" />
                Environmental Stewardship
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F5B800]" aria-hidden="true" />
                Hunger &amp; Poverty Relief
              </li>
            </ul>
            <div className="pt-2">
              <Link
                href="/volunteer"
                className="inline-flex w-full items-center justify-center rounded-full bg-[#F5B800] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#4A0000] transition-colors hover:bg-[#E0A800] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B800] shadow-sm"
              >
                Join as a Volunteer
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <p>
            © {currentYear} {clubName}. All rights reserved.
          </p>
          <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-4 py-1.5 font-semibold text-slate-700 dark:bg-white dark:text-slate-800">
            <span>{affiliation}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
