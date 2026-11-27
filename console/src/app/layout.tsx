import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ConsoleSessionProvider } from '../components/ConsoleSessionProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'PIXELMINT CONSOLE — Studio Administration',
  description: 'Private operational administration workspace for PixelMint Studio MVS.',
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

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ConsoleSessionProvider>{children}</ConsoleSessionProvider>
      </body>
    </html>
  );
}
