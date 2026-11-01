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
      <header className="border-b border-hairline bg-canvas sticky top-0 z-40 px-6 h-16 flex items-center">
        <div className="max-w-7xl mx-auto w-full flex items-center justify-between">
          {/* Brand Logo & Tagline */}
          <div className="flex items-center gap-8">
            <Link href="/explore" className="flex items-center gap-3 group">
              <div className="w-8 h-8 rounded-md bg-ink flex items-center justify-center font-bold text-canvas text-sm shadow-none">
                R
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[17px] font-semibold tracking-tight text-ink">
                  Rendrift
                </span>
                <span className="text-[10px] uppercase font-mono tracking-wider bg-surface-strong text-ink px-2 py-0.5 rounded-pill font-semibold">
                  Cloud
                </span>
              </div>
            </Link>

            {/* Navigation Tabs */}
            <nav className="hidden md:flex items-center gap-1">
              <Link
                href="/explore"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[14px] font-medium transition-colors ${
                  isExploreActive
                    ? 'bg-surface-card text-ink border border-hairline-strong'
                    : 'text-muted hover:text-ink hover:bg-hairline-soft'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Showcase</span>
              </Link>

              <Link
                href="/studio"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[14px] font-medium transition-colors ${
                  isStudioActive
                    ? 'bg-surface-card text-ink border border-hairline-strong'
                    : 'text-muted hover:text-ink hover:bg-hairline-soft'
                }`}
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Studio Ingest</span>
              </Link>

              {isWatchActive && (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[14px] font-medium bg-surface-card text-ink border border-hairline-strong">
                  <Film className="w-3.5 h-3.5 text-primary" />
                  <span>Stream</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                </div>
              )}

              <Link
                href="/fleet"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[14px] font-medium transition-colors ${
                  isFleetActive
                    ? 'bg-surface-card text-ink border border-hairline-strong'
                    : 'text-muted hover:text-ink hover:bg-hairline-soft'
                }`}
              >
                <Server className="w-3.5 h-3.5" />
                <span>Fleet Nodes</span>
              </Link>
            </nav>
          </div>

          {/* Right Area: System Status & Auth Actions */}
          <div className="flex items-center gap-3">
            <div className="hidden lg:flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.88px] text-body bg-canvas-soft border border-hairline px-2.5 py-1 rounded-pill">
              <span className="w-1.5 h-1.5 rounded-full bg-semantic-success" />
              <span>Fleet Online</span>
            </div>

            {isAuthenticated && user ? (
              <div className="flex items-center gap-3">
                <Link
                  href="/studio"
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-primary hover:bg-primary-hover text-white text-[13px] font-medium transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Ingest</span>
                </Link>

                <div className="flex items-center gap-2.5 bg-surface-card border border-hairline rounded-md px-2.5 py-1.5">
                  <img
                    src={
                      user.avatarUrl ||
                      `https://api.dicebear.com/7.x/initials/svg?seed=${user.name}`
                    }
                    alt={user.name}
                    className="w-5 h-5 rounded-full object-cover border border-hairline"
                  />
                  <div className="hidden sm:block text-left">
                    <span className="text-[13px] font-medium text-ink block leading-tight">
                      {user.name}
                    </span>
                  </div>

                  <button
                    onClick={logout}
                    title="Sign Out"
                    className="text-muted hover:text-semantic-error p-1 rounded-xs transition-colors ml-1"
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
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-surface-card hover:bg-hairline-soft border border-hairline text-ink text-[13px] font-medium transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  <span>1-Click Demo</span>
                </button>

                <Link
                  href="/login"
                  className="inline-flex items-center px-4 py-2 rounded-md bg-primary hover:bg-primary-hover text-white text-[13px] font-medium transition-colors"
                >
                  Sign In
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Navigation Bar */}
      <div className="flex md:hidden items-center justify-around bg-canvas border-b border-hairline px-4 py-2">
        <Link
          href="/explore"
          className={`flex items-center gap-1 py-1 text-[13px] font-medium ${
            isExploreActive ? 'text-primary' : 'text-muted'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          <span>Showcase</span>
        </Link>
        <Link
          href="/studio"
          className={`flex items-center gap-1 py-1 text-[13px] font-medium ${
            isStudioActive ? 'text-primary' : 'text-muted'
          }`}
        >
          <UploadCloud className="w-3.5 h-3.5" />
          <span>Studio</span>
        </Link>
        <Link
          href="/fleet"
          className={`flex items-center gap-1 py-1 text-[13px] font-medium ${
            isFleetActive ? 'text-primary' : 'text-muted'
          }`}
        >
          <Server className="w-3.5 h-3.5" />
          <span>Fleet</span>
        </Link>
      </div>

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        defaultMode={authMode}
      />
    </>
  );
}
