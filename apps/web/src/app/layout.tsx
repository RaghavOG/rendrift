import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '../context/AuthContext';
import { Navbar } from '../components/Navbar';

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
      <body className="bg-slate-950 text-slate-100 min-h-screen antialiased selection:bg-cyan-500 selection:text-slate-950 font-sans flex flex-col justify-between">
        <AuthProvider>
          <Navbar />
          <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex-1 w-full">
            {children}
          </main>
          <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500 font-mono">
            Rendrift Cloud SaaS · Distributed Video Transcoding & Adaptive Bitrate Streaming
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
