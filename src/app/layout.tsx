import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { Newsreader, Source_Sans_3 } from 'next/font/google';
import './globals.css';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { DEFAULT_OG_DESCRIPTION, getSiteUrl, SITE_NAME } from '../lib/seo.ts';

const displayFont = Newsreader({
  variable: '--font-display',
  subsets: ['latin'],
  display: 'swap',
  weight: ['400', '500', '600', '700'],
});

const bodyFont = Source_Sans_3({
  variable: '--font-body',
  subsets: ['latin'],
  display: 'swap',
  weight: ['400', '500', '600', '700'],
});

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: `${SITE_NAME} | District 306 Sri Lanka`,
  description: DEFAULT_OG_DESCRIPTION,
  openGraph: {
    type: 'website',
    locale: 'en_LK',
    siteName: SITE_NAME,
    title: `${SITE_NAME} | District 306 Sri Lanka`,
    description: DEFAULT_OG_DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: `${SITE_NAME} | District 306 Sri Lanka`,
    description: DEFAULT_OG_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${displayFont.variable} ${bodyFont.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-[#f8f4ee] text-[#1f1a1b] antialiased font-sans">
        <Suspense fallback={<div className="h-[72px] w-full bg-[#3e0f16]" />}>
          <Navbar />
        </Suspense>
        <main className="flex-1 flex flex-col">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
