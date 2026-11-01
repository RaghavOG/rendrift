import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '../context/AuthContext';
import { Navbar } from '../components/Navbar';

export const metadata: Metadata = {
  title: 'Rendrift — Distributed Media Engine',
  description: 'Next-Gen S3/MinIO Streaming Transcoder · Kafka & BullMQ DAG Backbone',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
                navigator.serviceWorker.getRegistrations().then(function(regs) {
                  for (var r of regs) { r.unregister(); }
                });
              }
              if (typeof window !== 'undefined' && 'caches' in window) {
                caches.keys().then(function(names) {
                  for (var name of names) { caches.delete(name); }
                });
              }
            `,
          }}
        />
      </head>
      <body className="bg-canvas text-ink min-h-screen antialiased flex flex-col justify-between selection:bg-primary selection:text-white">
        <AuthProvider>
          <Navbar />
          <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex-1 w-full">
            {children}
          </main>
          <footer className="border-t border-hairline py-8 bg-canvas text-body">
            <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4 font-mono text-[12px]">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-semantic-success inline-block" />
                <span className="text-body">Rendrift Distributed Media Engine · Zero-Buffer Streaming</span>
              </div>
              <div className="text-muted">
                Kafka · BullMQ · PostgreSQL · MinIO S3 · FFmpeg
              </div>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
