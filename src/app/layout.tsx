import type { Metadata, Viewport } from 'next';
import { Barlow_Condensed, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const barlowCondensed = Barlow_Condensed({
  subsets: ['latin', 'latin-ext'],
  weight: ['700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin', 'latin-ext'],
  weight: ['500', '700'],
  variable: '--font-mono',
  display: 'swap',
});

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
    <html
      lang="hr"
      className={`${barlowCondensed.variable} ${plusJakartaSans.variable} ${jetBrainsMono.variable} dark`}
    >
      <body className="min-h-dvh bg-black font-sans text-white antialiased selection:bg-[#D4FF00]/30 selection:text-[#D4FF00]">
        <div className="mx-auto min-h-dvh max-w-md bg-black shadow-2xl shadow-black/90">
          {children}
        </div>
      </body>
    </html>
  );
}
