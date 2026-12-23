import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Safe-Guard Gym Tracker',
  description: 'Osobni dnevnik sigurnog i kontroliranog treninga.',
  applicationName: 'Safe-Guard Gym Tracker',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Safe-Guard',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#09090b',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="hr" className="dark">
      <body className="min-h-dvh bg-zinc-950 text-zinc-50 antialiased selection:bg-emerald-500/30">
        <div className="mx-auto min-h-dvh max-w-md bg-zinc-950 shadow-2xl shadow-black/60">
          {children}
        </div>
      </body>
    </html>
  );
}
