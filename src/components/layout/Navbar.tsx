'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NAV_ITEMS, isActiveRoute } from '../../data/navigation';

export function Navbar() {
  const pathname = usePathname() || '/';
  const [isOpen, setIsOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);

  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setIsOpen(false);
  }

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  return (
    <header className="sticky top-0 z-50 w-full bg-[#fffdfa]/95 backdrop-blur-sm border-b border-[#e2d8cb]">
      <div className="h-[3px] w-full bg-[#5a1822]" aria-hidden="true" />

      <nav
        aria-label="Main Navigation"
        className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8 h-[68px] sm:h-[76px]"
      >
        <Link
          href="/"
          className="flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#b08a4e] transition-opacity hover:opacity-85"
          aria-label="Lions Club of Balangoda - Home"
        >
          <span
            className="flex h-10 w-10 items-center justify-center border border-[#b08a4e] bg-[#5a1822] text-[#f8f4ee] font-serif text-xl font-semibold tracking-tight"
            aria-hidden="true"
          >
            L
          </span>
          <div className="flex flex-col leading-none">
            <span className="font-serif text-base sm:text-[18px] font-semibold tracking-[-0.01em] text-[#3e0f16]">
              Lions Club of Balangoda
            </span>
            <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#5c5052]">
              District 306 &middot; Sri Lanka
            </span>
          </div>
        </Link>

        <div className="hidden md:flex md:items-center md:gap-5 lg:gap-7">
          {NAV_ITEMS.map((item) => {
            const active = isActiveRoute(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`relative py-2 text-[13px] font-semibold uppercase tracking-[0.09em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#b08a4e] ${
                  active ? 'text-[#5a1822]' : 'text-[#5c5052] hover:text-[#3e0f16]'
                }`}
              >
                {item.label}
                <span
                  className={`absolute inset-x-0 bottom-0 h-[2px] bg-[#b08a4e] transition-transform duration-200 origin-left ${
                    active ? 'scale-x-100' : 'scale-x-0'
                  }`}
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </div>

        <div className="flex md:hidden">
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-expanded={isOpen}
            aria-controls="mobile-navigation-menu"
            aria-label={isOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex items-center justify-center border border-[#e2d8cb] p-2 text-[#3e0f16] hover:bg-[#f2e8e9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b08a4e] transition-colors"
          >
            <span className="sr-only">Toggle navigation</span>
            {isOpen ? (
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
              </svg>
            )}
          </button>
        </div>
      </nav>

      <div
        id="mobile-navigation-menu"
        className={`md:hidden border-t border-[#e2d8cb] bg-[#fffdfa] ${
          isOpen ? 'block px-4 pt-3 pb-6' : 'hidden'
        }`}
      >
        <div className="flex flex-col divide-y divide-[#e2d8cb]/70">
          {NAV_ITEMS.map((item) => {
            const active = isActiveRoute(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                onClick={() => setIsOpen(false)}
                className={`flex items-center justify-between py-3 text-sm font-semibold uppercase tracking-[0.09em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b08a4e] ${
                  active ? 'text-[#5a1822]' : 'text-[#5c5052] hover:text-[#3e0f16]'
                }`}
              >
                <span>{item.label}</span>
                {active && <span className="h-1.5 w-1.5 bg-[#b08a4e]" aria-hidden="true" />}
              </Link>
            );
          })}
        </div>
        <p className="mt-4 pt-3 border-t border-[#e2d8cb] text-[11px] uppercase tracking-[0.14em] text-[#5c5052]">
          Lions Clubs International &middot; District 306
        </p>
      </div>
    </header>
  );
}
