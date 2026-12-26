import React from 'react';
import type { Metadata } from 'next';
import { SITE_NAME } from '../../lib/seo.ts';
import { AdminToastProvider } from '../../components/admin/AdminToast';

export const metadata: Metadata = {
  title: `Admin CMS | ${SITE_NAME}`,
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminToastProvider>{children}</AdminToastProvider>;
}
