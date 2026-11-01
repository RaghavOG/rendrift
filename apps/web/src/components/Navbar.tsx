'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import { AuthModal } from './AuthModal';
import {
  Compass,
  UploadCloud,
  Film,
  Server,
  Sparkles,
  LogOut,
  User as UserIcon,
  ShieldCheck,
  Plus,
} from 'lucide-react';

interface NavbarProps {
  activeVideoTitle?: string;
}

export function Navbar({ activeVideoTitle }: NavbarProps) {
  const pathname = usePathname();
  const { user, isAuthenticated, logout, demoLogin } = useAuth();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  const isExploreActive = pathname === '/' || pathname === '/explore';
  const isStudioActive = pathname.startsWith('/studio');
  const isWatchActive = pathname.startsWith('/watch');
  const isFleetActive = pathname.startsWith('/fleet');

  return (
    <>
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md sticky top-0 z-40 px-6 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          {/* Brand Logo & Tagline */}
          <div className="flex items-center gap-6">
            <Link href="/explore" className="flex items-center gap-3 group">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center font-bold text-white shadow-lg shadow-cyan-500/25 ring-1 ring-white/20 group-hover:scale-105 transition-transform">
                R
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-lg font-bold tracking-tight text-white group-hover:text-cyan-400 transition-colors">
                    Rendrift
                  </span>
                  <span className="text-[10px] uppercase font-mono tracking-wider bg-cyan-950/80 text-cyan-400 border border-cyan-800/60 px-2 py-0.5 rounded-full font-semibold">
                    SaaS Cloud
                  </span>
                </div>
                <p className="text-slate-400 text-[11px] -mt-0.5 hidden sm:block">
                  Adaptive Streaming & Transcode DAG
                </p>
              </div>
            </Link>

            {/* Navigation Tabs */}
            <nav className="hidden md:flex items-center bg-slate-900/80 border border-slate-800 rounded-xl p-1 gap-1">
              <Link
                href="/explore"
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  isExploreActive
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Explore Showcase</span>
              </Link>

              <Link
                href="/studio"
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  isStudioActive
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Studio Ingest</span>
              </Link>

              {isWatchActive && (
                <div
                  className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 shadow-sm"
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>Watching Stream</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                </div>
              )}

              <Link
                href="/fleet"
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  isFleetActive
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <Server className="w-3.5 h-3.5" />
                <span>Cluster Fleet</span>
              </Link>
            </nav>
          </div>

          {/* Right Area: System Status & Auth Actions */}
          <div className="flex items-center gap-3">
            <div className="hidden lg:flex items-center gap-2 bg-emerald-950/40 border border-emerald-800/50 text-emerald-400 text-[11px] font-mono px-2.5 py-1 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>FLEET ONLINE</span>
            </div>

            {isAuthenticated && user ? (
              <div className="flex items-center gap-2.5">
                <Link
                  href="/studio"
                  className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs transition-all shadow-md shadow-cyan-500/20"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Upload</span>
                </Link>

                <div className="flex items-center gap-3 bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-1.5">
                  <img
                    src={
                      user.avatarUrl ||
                      `https://api.dicebear.com/7.x/initials/svg?seed=${user.name}`
                    }
                    alt={user.name}
                    className="w-6 h-6 rounded-full object-cover border border-slate-700"
                  />
                  <div className="hidden sm:block text-left">
                    <div className="text-xs font-semibold text-slate-200 leading-tight">
                      {user.name}
                    </div>
                    <div className="text-[10px] text-cyan-400 font-mono capitalize leading-tight">
                      {user.role}
                    </div>
                  </div>

                  <button
                    onClick={logout}
                    title="Sign Out"
                    className="text-slate-400 hover:text-red-400 p-1 rounded-lg hover:bg-slate-800/80 transition-colors ml-1"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => demoLogin()}
                  className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500/10 to-blue-500/10 hover:from-cyan-500/20 hover:to-blue-500/20 border border-cyan-500/30 text-cyan-300 text-xs font-medium transition-all"
                >
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                  <span>1-Click Demo</span>
                </button>

                <Link
                  href="/login"
                  className="px-3.5 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold shadow-md shadow-cyan-500/20 transition-all inline-block"
                >
                  Sign In
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Navigation Bar */}
        <div className="flex md:hidden items-center justify-around mt-3 pt-2 border-t border-slate-800/60">
          <Link
            href="/explore"
            className={`flex items-center gap-1 py-1 text-xs font-semibold ${
              isExploreActive ? 'text-cyan-400' : 'text-slate-400'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Explore</span>
          </Link>
          <Link
            href="/studio"
            className={`flex items-center gap-1 py-1 text-xs font-semibold ${
              isStudioActive ? 'text-cyan-400' : 'text-slate-400'
            }`}
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>Studio</span>
          </Link>
          <Link
            href="/fleet"
            className={`flex items-center gap-1 py-1 text-xs font-semibold ${
              isFleetActive ? 'text-cyan-400' : 'text-slate-400'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            <span>Fleet</span>
          </Link>
        </div>
      </header>

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        defaultMode={authMode}
      />
    </>
  );
}
