import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AIM — AI Memory',
  description: 'Team AI context & memory management',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
