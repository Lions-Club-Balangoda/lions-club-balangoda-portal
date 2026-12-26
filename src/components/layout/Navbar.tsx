'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NAV_ITEMS, isActiveRoute } from '../../data/navigation';
import { ThemeToggle } from './ThemeToggle';

export function Navbar() {
  const pathname = usePathname() || '/';
  const [isOpen, setIsOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);

  // Close mobile drawer when route changes
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setIsOpen(false);
  }

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 36);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const overHero = pathname === '/' && !isScrolled && !isOpen;

  return (
    <header
      className={`sticky top-0 z-50 w-full transition-all duration-200 ${
        overHero
          ? 'bg-[#380000]/45 backdrop-blur-sm border-b border-white/10'
          : 'bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm dark:bg-[#0B1120]/95 dark:border-slate-800'
      }`}
    >
      <nav
        aria-label="Main Navigation"
        className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8 h-16 sm:h-20"
      >
        {/* Brand / Emblem */}
        <Link
          href="/"
          className="flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B800] transition-opacity hover:opacity-90"
          aria-label="Lions Club of Balangoda - Home"
        >
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#7A0000] ring-2 ring-[#F5B800] font-extrabold text-sm tracking-wider text-[#F5B800] shadow-sm"
            aria-hidden="true"
          >
            LC
          </span>
          <div className="flex flex-col leading-tight">
            <span
              className={`font-extrabold text-sm sm:text-base tracking-tight transition-colors ${
                overHero ? 'text-white' : 'text-[#7A0000] dark:text-white'
              }`}
            >
              Lions Club of Balangoda
            </span>
            <span
              className={`text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.14em] transition-colors ${
                overHero ? 'text-[#F5B800]' : 'text-[#9A6F00] dark:text-[#F5B800]'
              }`}
            >
              District 306 • Sri Lanka
            </span>
          </div>
        </Link>

        {/* Desktop Navigation + Theme Toggle */}
        <div className="hidden md:flex md:items-center md:gap-0.5 lg:gap-1.5">
          {NAV_ITEMS.map((item) => {
            const active = isActiveRoute(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`relative px-2 lg:px-3 py-2 text-xs lg:text-sm font-semibold rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B800] ${
                  overHero
                    ? active
                      ? 'text-[#F5B800]'
                      : 'text-white/90 hover:text-white'
                    : active
                      ? 'text-[#7A0000] dark:text-[#F5B800]'
                      : 'text-slate-700 hover:text-[#7A0000] dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    className="absolute inset-x-2 lg:inset-x-3 bottom-0.5 h-0.5 rounded-full bg-[#F5B800]"
                    aria-hidden="true"
                  />
                )}
              </Link>
            );
          })}

          <span
            className={`mx-1.5 lg:mx-2 h-5 w-px ${overHero ? 'bg-white/25' : 'bg-slate-200 dark:bg-slate-700'}`}
            aria-hidden="true"
          />

          <ThemeToggle overHero={overHero} />
        </div>

        {/* Mobile Controls */}
        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle overHero={overHero} />
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-expanded={isOpen}
            aria-controls="mobile-navigation-menu"
            aria-label={isOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className={`inline-flex items-center justify-center rounded-lg p-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B800] ${
              overHero
                ? 'text-white hover:bg-white/15'
                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <span className="sr-only">Toggle navigation</span>
            {isOpen ? (
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                />
              </svg>
            )}
          </button>
        </div>
      </nav>

      {/* Mobile Navigation Drawer */}
      <div
        id="mobile-navigation-menu"
        className={`md:hidden border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B1120] transition-all duration-200 ease-in-out ${
          isOpen ? 'block px-4 pt-3 pb-6 space-y-1 shadow-lg' : 'hidden'
        }`}
      >
        <div className="flex flex-col space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = isActiveRoute(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                onClick={() => setIsOpen(false)}
                className={`flex items-center justify-between px-3.5 py-2.5 text-base font-semibold rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B800] ${
                  active
                    ? 'text-[#7A0000] bg-[#7A0000]/8 border-l-4 border-[#F5B800] dark:text-[#F5B800] dark:bg-slate-800/80 pl-3'
                    : 'text-slate-700 hover:text-[#7A0000] hover:bg-slate-100 dark:text-slate-200 dark:hover:text-white dark:hover:bg-slate-800'
                }`}
              >
                <span>{item.label}</span>
                {active && (
                  <span className="h-2 w-2 rounded-full bg-[#F5B800]" aria-hidden="true" />
                )}
              </Link>
            );
          })}
        </div>
        <div className="pt-4 mt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 px-3.5">
          Lions Clubs International District 306
        </div>
      </div>
    </header>
  );
}
