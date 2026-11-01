'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { Mail, Lock, Sparkles, Loader2, ShieldCheck } from 'lucide-react';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get('redirect') || '/studio';
  const { login, demoLogin } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await login(email, password);
      if (res.success) {
        router.push(redirect);
      } else {
        setError(res.error || 'Invalid email or password');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await demoLogin();
      if (res.success) {
        router.push(redirect);
      } else {
        setError(res.error || 'Demo login failed');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto my-12 bg-surface-card border border-hairline rounded-lg p-8 text-ink">
      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-ink text-canvas mb-3">
          <ShieldCheck className="w-5 h-5 text-canvas" />
        </div>
        <h1 className="text-[26px] font-normal tracking-display-md text-ink font-display">
          Sign in to Rendrift
        </h1>
        <p className="text-[13px] text-body mt-1">
          Access your distributed transcode DAGs, adaptive video streams, and cloud storage
        </p>
      </div>

      {/* 1-Click Demo Account Quick Action */}
      <div className="mb-6">
        <button
          type="button"
          onClick={handleDemoLogin}
          disabled={isSubmitting}
          className="w-full py-2.5 px-4 rounded-md bg-canvas-soft hover:bg-hairline-soft border border-hairline text-ink font-medium text-[13px] flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          <Sparkles className="w-4 h-4 text-primary" />
          <span>Instant Access: 1-Click Demo Account</span>
        </button>
      </div>

      <div className="relative flex items-center justify-center mb-6">
        <div className="border-t border-hairline w-full" />
        <span className="bg-surface-card px-3 text-[11px] font-mono uppercase tracking-caption text-muted">
          or sign in with credentials
        </span>
        <div className="border-t border-hairline w-full" />
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-md bg-semantic-error/10 border border-semantic-error/20 text-semantic-error text-[12px] flex items-center gap-2">
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-[12px] font-medium text-ink mb-1.5">Email Address</label>
          <div className="relative">
            <Mail className="absolute left-3 top-3 w-4 h-4 text-muted" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="demo@rendrift.io"
              className="w-full bg-surface-card border border-hairline focus:border-ink rounded-md pl-9 pr-3 py-2 text-[13px] text-ink placeholder-muted outline-none transition-colors h-11"
            />
          </div>
        </div>

        <div>
          <label className="block text-[12px] font-medium text-ink mb-1.5">Password</label>
          <div className="relative">
            <Lock className="absolute left-3 top-3 w-4 h-4 text-muted" />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-surface-card border border-hairline focus:border-ink rounded-md pl-9 pr-3 py-2 text-[13px] text-ink placeholder-muted outline-none transition-colors h-11"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full h-10 px-4 rounded-md bg-primary hover:bg-primary-hover active:bg-primary-active text-white font-medium text-[14px] flex items-center justify-center gap-2 transition-colors mt-2 disabled:opacity-50"
        >
          {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Sign In'}
        </button>
      </form>

      <div className="text-center mt-6 text-[13px] text-body">
        Don&apos;t have an account?{' '}
        <Link href={`/register?redirect=${encodeURIComponent(redirect)}`} className="text-primary hover:underline font-medium">
          Create one now
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="text-center py-20 text-[13px] text-muted font-mono">Loading credentials...</div>}>
      <LoginForm />
    </Suspense>
  );
}
