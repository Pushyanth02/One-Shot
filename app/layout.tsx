import type {Metadata} from 'next';
import {Chakra_Petch, Plus_Jakarta_Sans, JetBrains_Mono} from 'next/font/google';
import './globals.css';

const chakraPetch = Chakra_Petch({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-display',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  variable: '--font-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '600'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'One Shot: Vector Recall',
  description:
    'A tactical 3D sandbox puzzle-shooter where you command a single kinetic bullet—steer it mid-flight, reverse its polarity back to your chamber, reload, and eliminate all targets across sculpted terrain levels.',
  openGraph: {
    title: 'One Shot: Vector Recall',
    description:
      'A tactical 3D sandbox puzzle-shooter where you command a single kinetic bullet—steer it mid-flight, reverse its polarity back to your chamber, reload, and eliminate all targets across sculpted terrain levels.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'One Shot: Vector Recall',
    description:
      'A tactical 3D sandbox puzzle-shooter where you command a single kinetic bullet—steer it mid-flight, reverse its polarity back to your chamber, reload, and eliminate all targets across sculpted terrain levels.',
  },
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html
      lang="en"
      className={`${chakraPetch.variable} ${plusJakarta.variable} ${jetbrainsMono.variable} dark`}
    >
      <body
        suppressHydrationWarning
        className="bg-[#0b0f17] text-[#f1f5f9] antialiased selection:bg-amber-500/30 selection:text-amber-200 overflow-hidden"
        style={{fontFamily: 'var(--font-sans), sans-serif'}}
      >
        {children}
      </body>
    </html>
  );
}
