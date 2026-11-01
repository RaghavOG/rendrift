import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '../context/AuthContext';

export const metadata: Metadata = {
  title: 'Rendrift — Next-Gen Distributed Video Transcoder & Streaming Cloud',
  description: 'Multi-tenant video transcoding DAG with HLS adaptive bitrate streaming',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-slate-950 text-slate-100 min-h-screen antialiased selection:bg-cyan-500 selection:text-slate-950 font-sans">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
