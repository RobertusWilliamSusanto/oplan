/* eslint-disable @next/next/no-page-custom-font */
import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { isDemoMode } from '@/lib/app-mode';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'OPlan | Cognitive Calm. Engineered.',
  description: 'Ultra-lightweight local-first personal productivity app.',
};

export const viewport: Viewport = {
  themeColor: '#0F1115',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
        />
      </head>
      <body className={`${inter.className} bg-[#0F1115] text-[#e2e2e8] antialiased`} suppressHydrationWarning>
        {children}
        {!isDemoMode() && (
          <script
            dangerouslySetInnerHTML={{
              __html: `
                if ('serviceWorker' in navigator) {
                  window.addEventListener('load', function() {
                    navigator.serviceWorker.register('/sw.js');
                  });
                }
              `,
            }}
          />
        )}
      </body>
    </html>
  );
}