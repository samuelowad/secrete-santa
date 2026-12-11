import type { Metadata, Viewport } from 'next';
import './globals.css';
import { UpdateGuard } from '@/components/UpdateGuard';

export const metadata: Metadata = {
  title: 'Secret Santa',
  description: 'Someone’s shopping for you. You won’t know who until the party.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Secret Santa', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icon.svg', apple: '/apple-touch-icon.png' },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: '#123F2C', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,700;1,9..144,600&family=Poppins:wght@400;500;600;800&family=Pacifico&display=swap"
        />
      </head>
      <body>
        {children}
        <UpdateGuard version={process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? 'dev'} />
      </body>
    </html>
  );
}
