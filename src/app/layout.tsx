import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Gym',
  description: 'Osobni dnevnik sigurnog i kontroliranog treninga.',
  applicationName: 'Gym',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Gym',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#000000',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="hr" className="dark">
      <body className="min-h-dvh bg-black text-white antialiased selection:bg-emerald-500/30">
        <div className="mx-auto min-h-dvh max-w-md bg-black shadow-2xl shadow-black/90">
          {children}
        </div>
      </body>
    </html>
  );
}
