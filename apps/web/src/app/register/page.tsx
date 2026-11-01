'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { Mail, Lock, User as UserIcon, Sparkles, Loader2, ShieldCheck } from 'lucide-react';

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get('redirect') || '/studio';
  const { register, demoLogin } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await register(email, password, name);
      if (res.success) {
        router.push(redirect);
      } else {
        setError(res.error || 'Registration failed');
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
          Create your Rendrift Account
        </h1>
        <p className="text-[13px] text-body mt-1">
          Join developer cloud transcoding with distributed FFmpeg DAG execution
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
          <span>Skip Form: Use 1-Click Demo Account</span>
        </button>
      </div>

      <div className="relative flex items-center justify-center mb-6">
        <div className="border-t border-hairline w-full" />
        <span className="bg-surface-card px-3 text-[11px] font-mono uppercase tracking-caption text-muted">
          or register with credentials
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
          <label className="block text-[12px] font-medium text-ink mb-1.5">Full Name</label>
          <div className="relative">
            <UserIcon className="absolute left-3 top-3 w-4 h-4 text-muted" />
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Alex Rivers"
              className="w-full bg-surface-card border border-hairline focus:border-ink rounded-md pl-9 pr-3 py-2 text-[13px] text-ink placeholder-muted outline-none transition-colors h-11"
            />
          </div>
        </div>

        <div>
          <label className="block text-[12px] font-medium text-ink mb-1.5">Email Address</label>
          <div className="relative">
            <Mail className="absolute left-3 top-3 w-4 h-4 text-muted" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex@rendrift.io"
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
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="•••••••• (min 6 characters)"
              className="w-full bg-surface-card border border-hairline focus:border-ink rounded-md pl-9 pr-3 py-2 text-[13px] text-ink placeholder-muted outline-none transition-colors h-11"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full h-10 px-4 rounded-md bg-primary hover:bg-primary-hover active:bg-primary-active text-white font-medium text-[14px] flex items-center justify-center gap-2 transition-colors mt-2 disabled:opacity-50"
        >
          {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Create Account'}
        </button>
      </form>

      <div className="text-center mt-6 text-[13px] text-body">
        Already have an account?{' '}
        <Link href={`/login?redirect=${encodeURIComponent(redirect)}`} className="text-primary hover:underline font-medium">
          Sign in
        </Link>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="text-center py-20 text-[13px] text-muted font-mono">Loading form...</div>}>
      <RegisterForm />
    </Suspense>
  );
}
